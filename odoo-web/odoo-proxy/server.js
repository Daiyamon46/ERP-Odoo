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
// Helper functions
// -----------------------
function extractBudgetTH(text) {
  const t = String(text || "");
  const m = t.match(/(\d[\d,\.]*)\s*(บาท|฿)?/);
  if (m) {
    const num = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num > 0) return num;
  }
  if (t.includes("หมื่น")) return 10000;
  if (t.includes("แสน")) return 100000;
  return null;
}

// -----------------------
// REST endpoints
// -----------------------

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

app.post("/chat", async (req, res) => {
  try {
    const question = String(req.body?.question || "").trim();
    if (!question) return res.status(400).json({ error: "question is required" });

    const budget = extractBudgetTH(question);

    const uid = await authenticate();
    const products = await odooSearchRead({
      uid,
      model: "product.product",
      domain: [],
      fields: ["name", "qty_available", "list_price"],
      limit: 100,
    });

    // กรองสินค้าตามงบประมาณ (Business Logic ทำใน Node.js)
    let filteredItems = products;
    let budgetStatus = "No specific budget requested.";

    if (budget) {
      filteredItems = products
        .filter((p) => Number(p.list_price) <= budget)
        .sort((a, b) => Number(b.list_price) - Number(a.list_price))
        .slice(0, 10);
      
      budgetStatus = `BUDGET_LIMIT: ${budget} THB. ONLY RECOMMEND ITEMS FROM THE LIST BELOW.`;
    } else {
      filteredItems = products.slice(0, 20); // ส่งแค่ 20 รายการเพื่อลด Noise
    }

    const inventoryData = filteredItems.length > 0
      ? filteredItems.map((p, i) => `${i + 1}. ${p.name} | PRICE: ${p.list_price} | QTY: ${p.qty_available}`).join("\n")
      : "NO_ITEMS_FOUND_IN_THIS_CRITERIA";

    const payload = {
      model: "llama3.2:3b",
      stream: false,
      options: {
        temperature: 0,
        num_predict: 500
      },
      messages: [
        {
          role: "system",
          content:
            "คุณคือผู้ช่วยระบบ Odoo ERP (AI-Expert Mode)\n" +
            "กฎการตอบคำถาม (สำคัญมาก):\n" +
            "1. ห้ามแนะนำสินค้าที่ไม่อยู่ใน [AVAILABLE_INVENTORY] ที่ส่งให้เด็ดขาด\n" +
            "2. ห้ามพูดถึง Nvidia, RTX, DGX หรือสินค้าไอทีทั่วไปหากไม่อยู่ในรายการที่แนบมา\n" +
            "3. หากลูกค้าระบุงบประมาณ ให้เลือกสินค้าจากรายการที่ให้มาเท่านั้น\n" +
            "4. ห้ามบอกว่า 'สินค้า 12,000 ไม่เกินงบ 10,000' เด็ดขาด (ตรรกะต้องแม่นยำ)\n" +
            "5. หากไม่มีสินค้าที่เหมาะสม ให้ตอบสั้นๆ ว่า 'ขออภัยครับ ไม่พบสินค้าในงบประมาณที่ระบุจากข้อมูลคลังสินค้าของเรา'\n" +
            "6. ตอบเป็นภาษาไทย สรุปเป็นตาราง Markdown ให้สวยงาม"
        },
        {
          role: "user",
          content:
            `[CONTEXT_DATA_START]\n` +
            `STATUS: ${budgetStatus}\n` +
            `[AVAILABLE_INVENTORY]:\n${inventoryData}\n` +
            `[CONTEXT_DATA_END]\n\n` +
            `QUESTION: "${question}"`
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
