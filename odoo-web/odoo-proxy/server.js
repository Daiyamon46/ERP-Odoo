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
      messages: [
        {
          role: "system",
          content:
            "You are a helpful assistant for an Odoo dashboard. " +
            "You MUST answer using either KNOWLEDGE BASE or LIVE ODOO DATA provided in the prompt. " +
            "If user asks about product list, stock, low stock, you MUST use LIVE ODOO DATA. " +
            "Answer in Thai, short, and use bullet points when listing items. " +
            "Only say 'ไม่พบข้อมูลในฐานความรู้' if BOTH knowledge and live data do not contain the answer.",
        },
        {
          role: "user",
          content:
            `KNOWLEDGE BASE:\n${knowledge}\n\n` +
            `LIVE ODOO DATA (sample, max ${PRODUCTS_LIMIT} products):\n${productText}\n\n` +
            `LIVE LOW STOCK (qty <= ${threshold}, max ${LOW_STOCK_LIMIT}):\n${lowStockText}\n\n` +
            `QUESTION:\n${question}`,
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
