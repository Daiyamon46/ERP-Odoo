import { useEffect, useState, useRef } from "react";
import { 
  LayoutDashboard, 
  Package, 
  AlertTriangle, 
  MessageSquare, 
  Send, 
  RefreshCcw,
  Search,
  Database,
  ShoppingBag,
  ArrowRight,
  ChevronLeft,
  Info,
  X,
  Minimize2,
  Maximize2,
  Sparkles,
  User,
  Bot
} from "lucide-react";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip as ReTooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

export default function App() {
  const [page, setPage] = useState("dashboard"); // "dashboard" or "store"
  const [items, setItems] = useState([]);
  const [low, setLow] = useState([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const threshold = 2;

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      fetch("http://localhost:3001/products").then((r) => r.json()),
      fetch(`http://localhost:3001/products/low-stock?threshold=${threshold}`).then((r) => r.json()),
    ])
      .then(([all, lowRes]) => {
        if (all?.error) throw new Error(all.error);
        if (lowRes?.error) throw new Error(lowRes.error);
        setItems(all || []);
        setLow(lowRes.items || []);
        setErr("");
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="min-h-screen w-screen bg-slate-950 text-slate-200 font-sans selection:bg-blue-500/30 overflow-x-hidden">
      
      {/* Top Navigation */}
      <nav className="sticky top-0 z-50 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-4 md:px-8 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-1.5 rounded-lg">
              <Database className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white hidden sm:block tracking-tight uppercase text-sm">Odoo Intelligent ERP</span>
          </div>
          
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 shadow-inner">
            <button 
              onClick={() => setPage("dashboard")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                page === "dashboard" ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20" : "text-slate-400 hover:text-white"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden md:inline">Management</span>
            </button>
            <button 
              onClick={() => setPage("store")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                page === "store" ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20" : "text-slate-400 hover:text-white"
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden md:inline">Storefront</span>
            </button>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={fetchData}
              className="p-2 text-slate-400 hover:text-white transition-colors bg-slate-800 rounded-lg border border-slate-700 active:scale-95"
              title="Sync Odoo Data"
            >
              <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-4 md:p-8 pb-32">
        {page === "dashboard" ? (
          <DashboardView items={items} low={low} threshold={threshold} err={err} loading={loading} fetchData={fetchData} />
        ) : (
          <StoreView items={items} loading={loading} threshold={threshold} />
        )}
      </main>

      {/* Global AI Chat (Persistent & Collapsible) */}
      <ChatBox mode={page === "dashboard" ? "admin" : "customer"} />
    </div>
  );
}

// --- VIEW COMPONENTS ---

function DashboardView({ items, low, threshold, err, loading, fetchData }) {
  const pieData = [
    { name: 'Healthy Stock', value: Math.max(0, items.length - low.length), color: '#10b981' }, 
    { name: 'Low Stock', value: low.length, color: '#f59e0b' },
  ];

  const barData = [...items]
    .sort((a, b) => (b.qty_available || 0) - (a.qty_available || 0))
    .slice(0, 5)
    .map(p => ({ name: p.name.length > 8 ? p.name.substring(0, 6) + '..' : p.name, qty: p.qty_available }));

  const totalValue = items.reduce((acc, p) => acc + ((p.list_price || 0) * (p.qty_available || 0)), 0);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-top-2 duration-700">
      {err && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-2xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" />
          <p className="text-sm font-medium">{err}</p>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <KpiCard title="Total Products" value={items.length} icon={<Package className="w-5 h-5 text-blue-400" />} color="blue" />
        <KpiCard title="Total Value (EST)" value={`฿${totalValue.toLocaleString()}`} icon={<RefreshCcw className="w-5 h-5 text-emerald-400" />} color="emerald" />
        <KpiCard title="Low Stock Items" value={low.length} icon={<AlertTriangle className="w-5 h-5 text-amber-400" />} color="amber" subtitle={`Threshold: ≤ ${threshold}`} />
      </div>

      {/* Visual Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-sm">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500" /> Stock Status
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                  {pieData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                </Pie>
                <ReTooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }} itemStyle={{ color: '#fff' }} />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-sm">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-blue-500" /> Top Stock Items
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <ReTooltip cursor={{fill: '#1e293b'}} contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '12px' }} />
                <Bar dataKey="qty" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tables Section */}
      <div className="grid grid-cols-1 gap-8">
        <section className="bg-slate-900/50 border border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-900/50">
            <h3 className="font-bold flex items-center gap-2 text-white">
              <Package className="w-5 h-5 text-blue-500" /> Full Inventory
            </h3>
          </div>
          <div className="overflow-x-auto">
            <ProductTable items={items} emptyText="No products found in Odoo" />
          </div>
        </section>

        {low.length > 0 && (
          <section className="bg-slate-900/50 border border-amber-900/20 rounded-3xl overflow-hidden shadow-sm shadow-amber-950/10">
            <div className="p-6 border-b border-amber-900/20 flex items-center justify-between bg-amber-950/10">
              <h3 className="font-bold text-amber-500 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" /> Priority Restock Items
              </h3>
            </div>
            <div className="overflow-x-auto">
              <ProductTable items={low} emptyText="No low stock items" highlightStock />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function StoreView({ items, loading, threshold = 2 }) {
  const [searchTerm, setSearchTerm] = useState("");
  
  const filteredItems = items.filter(p => 
    p.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (p.default_code && p.default_code.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 space-y-4">
        <RefreshCcw className="w-12 h-12 text-blue-500 animate-spin" />
        <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Fetching Products from Odoo...</p>
      </div>
    );
  }

  return (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="text-center space-y-4 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-bold uppercase tracking-widest">
          <Sparkles className="w-3 h-3" /> Live Inventory
        </div>
        <h2 className="text-5xl font-black text-white tracking-tighter">Premium Collection</h2>
        <p className="text-slate-400 text-lg">Browse our real-time inventory direct from Odoo ERP systems.</p>
        
        <div className="relative group max-w-lg mx-auto pt-6">
          <Search className="absolute left-5 top-[calc(50%+12px)] -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-emerald-500 transition-colors" />
          <input 
            type="text" 
            placeholder="Search our collection..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-4 pl-14 pr-6 text-white focus:outline-none focus:ring-4 focus:ring-emerald-500/20 focus:border-emerald-500/50 transition-all shadow-2xl"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        {filteredItems.map(p => (
          <div key={p.id} className="bg-slate-900 border border-slate-800 rounded-[32px] overflow-hidden group hover:border-emerald-500/50 transition-all duration-500 hover:shadow-3xl hover:shadow-emerald-500/10 hover:-translate-y-2">
            <div className="aspect-[4/5] bg-slate-950 flex items-center justify-center relative overflow-hidden">
              <Package className="w-20 h-20 text-slate-800 group-hover:scale-125 transition-transform duration-700 ease-out" />
              <div className="absolute top-6 right-6">
                <span className={`text-[10px] font-black px-3 py-1.5 rounded-full border uppercase tracking-wider ${
                  p.qty_available > 0 
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                    : 'bg-red-500/10 text-red-400 border-red-500/20'
                }`}>
                  {p.qty_available > 0 ? 'In Stock' : 'Out of Stock'}
                </span>
              </div>
            </div>
            
            <div className="p-8 space-y-6">
              <div>
                <h4 className="font-bold text-white text-xl truncate group-hover:text-emerald-400 transition-colors leading-tight">{p.name}</h4>
                <p className="text-slate-500 text-xs font-mono mt-2 flex items-center gap-1.5">
                  <div className="w-1 h-1 rounded-full bg-slate-700" /> {p.default_code || "SKU-GENERIC"}
                </p>
              </div>

              <div className="flex items-end justify-between">
                <div className="space-y-1">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">Price</p>
                  <div className="text-3xl font-black text-white">฿{p.list_price?.toLocaleString()}</div>
                </div>
                <div className="text-right">
                  <p className={`text-xs font-bold ${p.qty_available <= threshold ? 'text-amber-500' : 'text-slate-500'}`}>
                    {p.qty_available} left
                  </p>
                </div>
              </div>

              <button className="w-full bg-white text-slate-950 hover:bg-emerald-400 hover:text-white py-4 rounded-2xl font-black transition-all flex items-center justify-center gap-2 active:scale-95 shadow-lg">
                Buy Now
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- SUB-COMPONENTS ---

function KpiCard({ title, value, icon, color, subtitle }) {
  const colors = {
    blue: "from-blue-500/10 to-transparent border-blue-500/20",
    amber: "from-amber-500/10 to-transparent border-amber-500/20",
    emerald: "from-emerald-500/10 to-transparent border-emerald-500/20",
  };

  return (
    <div className={`bg-slate-900 border ${colors[color]} p-8 rounded-[32px] bg-gradient-to-br relative overflow-hidden group hover:border-slate-700 transition-all duration-300`}>
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs font-bold text-slate-500 tracking-widest uppercase">{title}</span>
        <div className="p-3 bg-slate-950 rounded-2xl group-hover:scale-110 transition-transform shadow-inner">{icon}</div>
      </div>
      <div className="text-3xl font-black text-white">{value}</div>
      {subtitle && <p className="text-xs text-slate-500 mt-3 font-medium">{subtitle}</p>}
    </div>
  );
}

function ProductTable({ items, emptyText, highlightStock = false }) {
  return (
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="bg-slate-950/50 text-slate-500 text-[10px] font-black uppercase tracking-widest">
          <th className="px-8 py-5">Product Details</th>
          <th className="px-8 py-5">Reference</th>
          <th className="px-8 py-5 text-right">Unit Price</th>
          <th className="px-8 py-5 text-right">On Hand</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-800/50">
        {items.map((p) => (
          <tr key={p.id} className="hover:bg-slate-800/20 transition-colors group cursor-default">
            <td className="px-8 py-5">
              <div className="text-sm font-bold text-white group-hover:text-blue-500 transition-colors">{p.name}</div>
              <div className="text-[10px] text-slate-600 mt-1 font-mono uppercase tracking-tighter">System ID: #{p.id}</div>
            </td>
            <td className="px-8 py-5">
              <span className="text-[10px] font-mono bg-slate-950 px-2 py-1 rounded-lg border border-slate-800 text-slate-500 group-hover:text-blue-400 transition-colors">
                {p.default_code || "---"}
              </span>
            </td>
            <td className="px-8 py-5 text-right text-sm font-bold text-slate-300">฿{p.list_price?.toLocaleString()}</td>
            <td className={`px-8 py-5 text-right text-sm font-black ${highlightStock ? 'text-amber-500' : 'text-emerald-500'}`}>
              {p.qty_available} <span className="text-[10px] font-normal text-slate-600 ml-1">PCS</span>
            </td>
          </tr>
        ))}
        {items.length === 0 && (
          <tr><td colSpan="4" className="px-8 py-20 text-center text-slate-600 font-bold uppercase tracking-widest text-xs">{emptyText}</td></tr>
        )}
      </tbody>
    </table>
  );
}

function ChatBox({ mode = "admin" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [q, setQ] = useState("");
  const [chatLog, setChatLog] = useState([]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [chatLog, loading]);

  async function ask() {
    if (!q.trim()) return;
    const userQ = q;
    setQ("");
    setChatLog(prev => [...prev, { role: 'user', content: userQ }]);
    setLoading(true);
    
    // Custom instruction based on mode
    const systemInstruction = mode === "admin" 
      ? "คุณคือ Admin Assistant สรุปสต็อกและวิเคราะห์ธุรกิจ" 
      : "คุณคือ Sales Assistant แนะนำสินค้าให้กับลูกค้า และพูดจาเชิญชวน";

    try {
      const r = await fetch("http://localhost:3001/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: `[MODE: ${systemInstruction}] ${userQ}` }),
      });
      const data = await r.json();
      setChatLog(prev => [...prev, { role: 'ai', content: data.answer || "" }]);
    } catch (e) {
      setChatLog(prev => [...prev, { role: 'ai', content: "Error: " + String(e), isError: true }]);
    } finally {
      setLoading(false);
    }
  }

  if (!isOpen) {
    return (
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed bottom-8 right-8 z-50 p-5 bg-blue-600 hover:bg-blue-500 text-white rounded-[24px] shadow-3xl shadow-blue-600/40 transition-all active:scale-90 animate-bounce"
      >
        <MessageSquare className="w-6 h-6" />
        <div className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 rounded-full border-4 border-slate-950 flex items-center justify-center text-[10px] font-bold">1</div>
      </button>
    );
  }

  return (
    <div className={`fixed bottom-8 right-8 z-50 bg-slate-900 border border-slate-800 rounded-[40px] shadow-4xl flex flex-col transition-all duration-500 overflow-hidden ${
      isMinimized ? 'h-20 w-80' : 'h-[600px] w-96 max-w-[calc(100vw-64px)]'
    }`}>
      {/* Chat Header */}
      <div className="p-6 border-b border-slate-800 bg-slate-900/90 backdrop-blur-xl flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-lg ${
            mode === 'admin' ? 'bg-blue-600/20 text-blue-400' : 'bg-emerald-600/20 text-emerald-400'
          }`}>
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-black text-white uppercase tracking-tighter">
              {mode === 'admin' ? 'Intelligence Hub' : 'Personal Stylist'}
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Active Now</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setIsMinimized(!isMinimized)} className="p-2 text-slate-500 hover:text-white transition-colors">
            {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
          </button>
          <button onClick={() => setIsOpen(false)} className="p-2 text-slate-500 hover:bg-red-500/20 hover:text-red-400 rounded-xl transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Messages */}
      {!isMinimized && (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6 scroll-smooth bg-slate-950/20">
            {chatLog.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
                <div className="p-4 bg-slate-900 rounded-3xl border border-slate-800">
                  <Sparkles className="w-8 h-8 text-blue-500" />
                </div>
                <div>
                  <h4 className="font-bold text-white uppercase text-xs tracking-widest">Welcome to AI Assist</h4>
                  <p className="text-slate-500 text-[11px] mt-2 leading-relaxed">
                    {mode === 'admin' 
                      ? "Ask me anything about your inventory, stock levels, or business analysis." 
                      : "Hi! I'm your shopping assistant. How can I help you find the perfect product today?"}
                  </p>
                </div>
              </div>
            )}
            {chatLog.map((chat, i) => (
              <div key={i} className={`flex gap-3 ${chat.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {chat.role === 'ai' && (
                  <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0 border border-slate-700">
                    <Bot className="w-4 h-4 text-slate-400" />
                  </div>
                )}
                <div className={`max-w-[85%] p-4 rounded-3xl text-[13px] leading-relaxed shadow-sm ${
                  chat.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-tr-none' 
                    : 'bg-slate-800/80 text-slate-200 rounded-tl-none border border-slate-700 backdrop-blur-sm'
                }`}>
                  {chat.role === 'ai' ? (
                    <div className="prose prose-invert prose-sm max-w-none prose-p:m-0 prose-p:mb-2 last:prose-p:mb-0">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{chat.content}</ReactMarkdown>
                    </div>
                  ) : chat.content}
                </div>
                {chat.role === 'user' && (
                  <div className="w-8 h-8 rounded-lg bg-blue-600/20 flex items-center justify-center shrink-0 border border-blue-500/20">
                    <User className="w-4 h-4 text-blue-400" />
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="flex justify-start items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center animate-pulse border border-slate-700">
                  <Bot className="w-4 h-4 text-slate-500" />
                </div>
                <div className="bg-slate-800/50 p-3 rounded-2xl rounded-tl-none flex gap-1.5">
                  <div className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1.5 h-1.5 bg-slate-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
          </div>

          {/* Chat Input */}
          <div className="p-6 border-t border-slate-800 bg-slate-900/90">
            <div className="relative flex items-center gap-3">
              <input 
                value={q} 
                onChange={(e) => setQ(e.target.value)} 
                onKeyDown={(e) => e.key === 'Enter' && ask()} 
                placeholder={mode === 'admin' ? "Analyze inventory..." : "Find a product..."}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-5 py-3.5 text-[13px] text-white focus:outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500/50 transition-all placeholder:text-slate-700"
              />
              <button 
                onClick={ask} 
                disabled={loading || !q.trim()}
                className="p-3.5 bg-blue-600 text-white rounded-2xl hover:bg-blue-500 disabled:opacity-50 transition-all shadow-lg shadow-blue-600/20 active:scale-95"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[9px] text-center text-slate-600 mt-4 font-black uppercase tracking-widest">Powered by Ollama AI • Odoo Engine</p>
          </div>
        </>
      )}
    </div>
  );
}
