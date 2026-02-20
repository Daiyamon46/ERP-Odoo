const express = require("express");
const axios = require("axios");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const { ODOO_URL, ODOO_DB, ODOO_USER, ODOO_PASS, PORT = 3001 } = process.env;

// -----------------------
// Odoo JSON-RPC helpers
// -----------------------
async function odooJsonRpc(payload) {
  const res = await axios.post(`${ODOO_URL}/jsonrpc`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  if (res.data.error) throw new Error(JSON.stringify(res.data.error));
  return res.data.result;
}

async function authenticate() {
  const payload = {
    jsonrpc: "2.0",
    method: "call",
    params: {
      service: "common",
      method: "authenticate",
      args: [ODOO_DB, ODOO_USER, ODOO_PASS, {}],
    },
    id: 1,
  };

  const uid = await odooJsonRpc(payload);
  if (!uid) throw new Error("Auth failed: check ODOO_DB/ODOO_USER/ODOO_PASS");
  return uid;
}

async function odooSearchRead({ uid, model, domain, fields, limit = 200 }) {
  const payload = {
    jsonrpc: "2.0",
    method: "call",
    params: {
      service: "object",
      method: "execute_kw",
      args: [
        ODOO_DB,
        uid,
        ODOO_PASS,
        model,
        "search_read",
        [domain],
        { fields, limit },
      ],
    },
    id: Math.floor(Math.random() * 1e9),
  };
  return await odooJsonRpc(payload);
}

// -----------------------
// REST endpoints
// -----------------------

// 1) All products
// GET /products?limit=200
app.get("/products", async (req, res) => {
  try {
    const limit = Number(req.query.limit ?? 200);
    const uid = await authenticate();

    const products = await odooSearchRead({
      uid,
      model: "product.product",
      domain: [],
      fields: ["name", "default_code", "list_price", "qty_available"],
      limit,
    });

    res.json(products);
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// 2) Low stock products
// GET /products/low-stock?threshold=2&limit=200
app.get("/products/low-stock", async (req, res) => {
  try {
    const threshold = Number(req.query.threshold ?? 2);
    const limit = Number(req.query.limit ?? 200);

    const uid = await authenticate();

    const items = await odooSearchRead({
      uid,
      model: "product.product",
      domain: [["qty_available", "<=", threshold]],
      fields: ["name", "default_code", "list_price", "qty_available"],
      limit,
    });

    res.json({ threshold, items });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// 3) AI Chat (Ollama) with knowledge + live data from Odoo
// POST /chat  { "question": "มีสินค้าอะไรบ้าง" }
app.post("/chat", async (req, res) => {
  try {
    const question = String(req.body?.question || "").trim();
    if (!question) return res.status(400).json({ error: "question is required" });

    // Read knowledge.md (อยู่ที่ D:\NU\odoo-web\knowledge.md)
    const knowledgePath = path.join(__dirname, "..", "knowledge.md");
    let knowledge = "";
    try {
      knowledge = fs.readFileSync(knowledgePath, "utf-8");
    } catch {
      knowledge = "(no knowledge.md found)";
    }

    // Fetch live data from Odoo (limit เพื่อไม่ให้ prompt ยาวเกิน)
    const uid = await authenticate();

    const PRODUCTS_LIMIT = 50;
    const LOW_STOCK_LIMIT = 50;
    const threshold = 2;

    const products = await odooSearchRead({
      uid,
      model: "product.product",
      domain: [],
      fields: ["name", "qty_available", "list_price"],
      limit: PRODUCTS_LIMIT,
    });

    const lowStock = await odooSearchRead({
      uid,
      model: "product.product",
      domain: [["qty_available", "<=", threshold]],
      fields: ["name", "qty_available", "list_price"],
      limit: LOW_STOCK_LIMIT,
    });

    const productText =
      products.length > 0
        ? products.map((p, i) => `${i + 1}. ${p.name} | qty=${p.qty_available} | price=${p.list_price}`).join("\n")
        : "(no products)";

    const lowStockText =
      lowStock.length > 0
        ? lowStock.map((p, i) => `${i + 1}. ${p.name} | qty=${p.qty_available} | price=${p.list_price}`).join("\n")
        : "(no low stock items)";

    // Call Ollama API (ต้องมี Ollama รันอยู่)
    const payload = {
      model: "llama3.2:3b",
      stream: false,
      options: {
        temperature: 0.3, // ให้คำตอบมีความแม่นยำสูง
      },
      messages: [
        {
          role: "system",
          content:
            "คุณคือ 'Odoo Intelligent Sales & Inventory Expert'\n" +
            "ทำหน้าที่วิเคราะห์ข้อมูลจาก LIVE ODOO DATA และตอบคำถามอย่างแม่นยำ\n\n" +
            "กฎเหล็กในการทำงาน:\n" +
            "1. ตรรกะด้านงบประมาณ (Budget Logic): หากลูกค้าระบุงบประมาณ (เช่น 'มีงบ 10,000') คุณต้องตรวจสอบฟิลด์ 'price' ของสินค้าทุกชิ้นอย่างละเอียด ห้ามแนะนำสินค้าที่ราคา (list_price) เกินงบที่ระบุไว้เด็ดขาด!\n" +
            "2. ห้ามมั่วข้อมูล (No Hallucination): ห้ามคิดราคาผ่อนชำระ, ห้ามแถมบริการที่ไม่มีจริง, และห้ามเปลี่ยนราคาสินค้าเอง ข้อมูลต้องตรงตาม LIVE DATA 100%\n" +
            "3. การวิเคราะห์สินค้า: หากงบประมาณจำกัด ให้เลือกสินค้าที่ใกล้เคียงงบที่สุดหรือคุ้มค่าที่สุดมา 3-5 รายการ\n" +
            "4. รูปแบบการตอบ: ตอบเป็นภาษาไทยที่สุภาพ ใช้ตาราง Markdown เมื่อแสดงรายการสินค้าหลายชิ้น และสรุปเหตุผลที่เลือกสินค้านั้นๆ มาให้ลูกค้า\n" +
            "5. หากไม่มีสินค้าในงบ: ให้แจ้งสุภาพว่า 'ขณะนี้ยังไม่มีสินค้าที่อยู่ในงบประมาณที่คุณต้องการ' และอาจแนะนำสินค้าที่ราคาใกล้เคียงที่สุด (พร้อมระบุราคาจริงที่เกินงบ) เป็นทางเลือกเดียวเท่านั้น",
        },
        {
          role: "user",
          content:
            `--- KNOWLEDGE BASE ---\n${knowledge}\n\n` +
            `--- LIVE ODOO PRODUCT DATA ---\n${productText}\n\n` +
            `--- LOW STOCK ITEMS ---\n${lowStockText}\n\n` +
            `USER QUESTION: ${question}`,
        },
      ],
    };

    const r = await axios.post("http://localhost:11434/api/chat", payload, {
      headers: { "Content-Type": "application/json" },
      timeout: 120000,
    });

    const answer = r.data?.message?.content ?? "";
    res.json({ answer });
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.listen(PORT, () => console.log(`Proxy running: http://localhost:${PORT}`));
