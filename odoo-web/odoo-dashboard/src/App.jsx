import { useEffect, useState } from "react";

export default function App() {
  const [items, setItems] = useState([]);
  const [low, setLow] = useState([]);
  const [err, setErr] = useState("");
  const threshold = 2;

  useEffect(() => {
    Promise.all([
      fetch("http://localhost:3001/products").then((r) => r.json()),
      fetch(`http://localhost:3001/products/low-stock?threshold=${threshold}`).then((r) => r.json()),
    ])
      .then(([all, lowRes]) => {
        if (all?.error) throw new Error(all.error);
        if (lowRes?.error) throw new Error(lowRes.error);
        setItems(all);
        setLow(lowRes.items || []);
      })
      .catch((e) => setErr(String(e)));
  }, []);

  const cardStyle = {
    border: "1px solid #ddd",
    borderRadius: 12,
    padding: 12,
    minWidth: 180,
  };

  return (
    <div style={{ padding: 16, fontFamily: "system-ui, sans-serif" }}>
      <h2 style={{ marginBottom: 4 }}>Odoo Dashboard</h2>
      <div style={{ opacity: 0.7, marginBottom: 16 }}>
        Data source: Odoo → Proxy (Node) → React | AI: Ollama → Proxy → React
      </div>

      {err && <p style={{ color: "red" }}>{err}</p>}

      {/* KPI Cards */}
      <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={cardStyle}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Total products</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{items.length}</div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Low stock (≤ {threshold})</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>{low.length}</div>
        </div>
      </div>

      <h3 style={{ marginBottom: 8 }}>Products</h3>
      <Table items={items} emptyText="No products" />

      <h3 style={{ marginTop: 24, marginBottom: 8 }}>Low stock</h3>
      <Table items={low} emptyText="No low stock items" />

      {/* AI Chat */}
      <ChatBox />
    </div>
  );
}

function Table({ items, emptyText }) {
  return (
    <table width="100%" border="1" cellPadding="8" style={{ borderCollapse: "collapse" }}>
      <thead>
        <tr>
          <th align="left">ID</th>
          <th align="left">Name</th>
          <th align="left">SKU</th>
          <th align="left">Price</th>
          <th align="left">Qty</th>
        </tr>
      </thead>
      <tbody>
        {items.map((p) => (
          <tr key={p.id}>
            <td>{p.id}</td>
            <td>{p.name}</td>
            <td>{p.default_code || "-"}</td>
            <td>{p.list_price}</td>
            <td>{p.qty_available}</td>
          </tr>
        ))}
        {items.length === 0 && (
          <tr>
            <td colSpan="5">{emptyText}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function ChatBox() {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function ask() {
    setErr("");
    setAnswer("");
    setLoading(true);
    try {
      const r = await fetch("http://localhost:3001/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await r.json();
      if (data?.error) throw new Error(data.error);
      setAnswer(data.answer || "");
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: 28 }}>
      <h3 style={{ marginBottom: 8 }}>AI Chat (Ollama + knowledge.md)</h3>

      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="พิมพ์คำถาม เช่น Low stock คืออะไร?"
          style={{
            flex: 1,
            minWidth: 260,
            padding: 10,
            borderRadius: 8,
            border: "1px solid #444",
            background: "transparent",
            color: "inherit",
          }}
        />
        <button
          onClick={ask}
          disabled={loading || !q.trim()}
          style={{ padding: "10px 14px", borderRadius: 8, cursor: "pointer" }}
        >
          {loading ? "..." : "Ask"}
        </button>
      </div>

      {err && <p style={{ color: "red", marginTop: 10 }}>{err}</p>}

      {answer && (
        <div
          style={{
            marginTop: 12,
            padding: 12,
            border: "1px solid #444",
            borderRadius: 12,
            whiteSpace: "pre-wrap",
          }}
        >
          {answer}
        </div>
      )}
    </div>
  );
}
