import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Plus, PanelLeftClose, PanelLeftOpen, Send, Copy, Check, ChevronDown, MessageSquare, Trash2, Sparkles, Menu, X, ArrowUpRight, Bot, AlertCircle } from "lucide-react";
import "./styles.css";

const GROUPS = [
  { name: "GPT", models: ["gpt-6.3-astra", "gpt-6.2-sol"] },
  { name: "Claude", models: ["claude-fable-5.2", "claude-opus-5.5"] },
  { name: "Gemini", models: ["gemini-4-carbon", "gemini-4-neon"] },
  { name: "Other", models: ["qwen4-max", "kimi-k3.1-pro", "glm-5.4", "minimax-m4", "deepseek-v4.1-flash-1017", "deepseek-v4.1-flash-1214"] }
];
const STORAGE = "leovan-ai-chats-v1";
const fadeUp = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: .48, ease: [.22, 1, .36, 1] } };

function App() {
  const [chats, setChats] = useState(() => { try { return JSON.parse(localStorage.getItem(STORAGE) || "[]"); } catch { return []; } });
  const [activeId, setActiveId] = useState(null);
  const [model, setModel] = useState("gpt-6.2-sol");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [modelOpen, setModelOpen] = useState(false);
  const [copied, setTersalin] = useState("");
  const inputRef = useRef(null);
  const bottomRef = useRef(null);
  const sendingRef = useRef(false);
  const messages = chats.find(c => c.id === activeId)?.messages || [];

  useEffect(() => { try { localStorage.setItem(STORAGE, JSON.stringify(chats)); } catch (e) { console.warn("Riwayat tidak dapat disimpan:", e); } }, [chats]);
  useEffect(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [messages, busy]);

  const orderedChats = useMemo(() => [...chats].sort((a,b) => b.updatedAt - a.updatedAt), [chats]);
  const newChat = () => { setActiveId(null); setDraft(""); setError(""); inputRef.current?.focus(); };
  const patchChat = (id, fn) => setChats(prev => prev.map(c => c.id === id ? fn(c) : c));

  async function send() {
    const prompt = draft.trim();
    if (!prompt || busy || sendingRef.current) return;
    sendingRef.current = true;
    const id = activeId || (globalThis.crypto?.randomUUID?.() || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
    const old = chats.find(c => c.id === id);
    const next = [...(old?.messages || []), { role: "user", content: prompt }];
    const chat = old
      ? { ...old, messages: next, updatedAt: Date.now(), model }
      : { id, title: prompt.slice(0, 48) + (prompt.length > 48 ? "…" : ""), messages: next, updatedAt: Date.now(), model };
    setChats(prev => old ? prev.map(c => c.id === id ? chat : c) : [chat, ...prev]);
    setActiveId(id); setDraft(""); if (inputRef.current) inputRef.current.style.height = "auto"; setBusy(true); setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: next, temperature: .7 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request gagal (${response.status})`);
      if (typeof data.content !== "string") throw new Error("Respons provider tidak memiliki isi jawaban.");
      patchChat(id, c => ({ ...c, messages: [...c.messages, { role: "assistant", content: data.content, model: data.model || model }], updatedAt: Date.now() }));
    } catch (e) { setError(e.message || "Terjadi kesalahan."); }
    finally { sendingRef.current = false; setBusy(false); inputRef.current?.focus(); }
  }

  async function copy(text, key) {
    try { await navigator.clipboard.writeText(text); setTersalin(key); setTimeout(() => setTersalin(""), 1400); }
    catch { setError("Clipboard tidak tersedia. Coba melalui browser HTTPS."); }
  }
  function removeChat(id, e) {
    e?.stopPropagation(); setChats(prev => prev.filter(c => c.id !== id));
    if (activeId === id) setActiveId(null);
  }
  function onKey(e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
    if (e.key === "Escape") setModelOpen(false);
  }
  function resizeInput(e) {
    const el = e.currentTarget;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }

  return <div className="app">
    <AnimatePresence initial={false}>
      {sidebarOpen && <motion.aside className="sidebar" initial={{ width: 0, opacity: 0 }} animate={{ width: 258, opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={{ duration: .28, ease: [.22,1,.36,1] }}>
        <div className="side-inner">
          <div className="brand-row"><div className="brand-symbol">L<span>.</span></div><div className="brand-word">LEOVAN<span>AI</span></div><button className="icon-btn close-side" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><PanelLeftClose size={17}/></button></div>
          <button className="new-chat" onClick={newChat}><Plus size={16}/> <span>Percakapan baru</span><kbd>⌘ K</kbd></button>
          <div className="side-heading">RIWAYAT CHAT</div>
          <div className="history">
            {orderedChats.length === 0 ? <p className="history-empty">Percakapan kamu<br/>akan muncul di sini.</p> : orderedChats.map(c =>
              <button key={c.id} className={`history-item ${activeId === c.id ? "active" : ""}`} onClick={() => {setActiveId(c.id);setError("");}}>
                <MessageSquare size={14}/><span>{c.title}</span><span className="delete" onClick={e => removeChat(c.id,e)}><Trash2 size={13}/></span>
              </button>
            )}
          </div>
          <div className="side-footer"><div className="avatar">L</div><div><b>LEOVAN</b><small>Ruang pribadi</small></div><i/></div>
        </div>
      </motion.aside>}
    </AnimatePresence>

    <main className="main">
      <header className="topbar">
        <div className="crumb">{!sidebarOpen && <button className="icon-btn" onClick={() => setSidebarOpen(true)}><PanelLeftOpen size={17}/></button>}<span>Ruang kerja</span><b>/</b><strong>{activeId ? "Percakapan" : "Chat baru"}</strong></div>
        <div className="model-area">
          <button className={`model-trigger ${modelOpen ? "is-open" : ""}`} onClick={() => setModelOpen(v => !v)}><span className="model-dot"/>{model}<ChevronDown size={14}/></button>
          <AnimatePresence>{modelOpen && <motion.div className="model-dropdown" initial={{opacity:0,y:8,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:6,scale:.98}} transition={{duration:.16}}>
            {GROUPS.map(g => <div key={g.name}><div className="model-group">{g.name}</div>{g.models.map(m => <button key={m} className={model===m?"chosen":""} onClick={() => {setModel(m);setModelOpen(false);}}>{m}{model===m && <Check size={13}/>}</button>)}</div>)}
          </motion.div>}</AnimatePresence>
        </div>
      </header>

      <div className="chat-scroll">
        <AnimatePresence mode="wait">
          {messages.length === 0 ? <motion.section key="welcome" className="welcome" {...fadeUp}>
            <div className="eyebrow"><span/> TEMAN BERPIKIR DIGITAL</div>
            <h1>Mulai dari<br/><em>sebuah ide.</em></h1>
            <p>Tanyakan apa saja, pelajari hal baru, dan kembangkan ide kamu<br className="desktop-break"/> dalam satu ruang yang sederhana.</p>
            <div className="prompt-grid">
              {[
                ["Belajar", "Jelaskan cara kerja API dengan contoh sederhana."],
                ["Berkreasi", "Bantu saya merancang aplikasi web yang rapi."],
                ["Cari ide", "Beri saya sudut pandang baru tentang ide ini."]
              ].map(([label, value], i) => <motion.button className="prompt-card" key={label} initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} transition={{delay:.13+i*.08,duration:.42}} onClick={() => {setDraft(value);inputRef.current?.focus();}}><span>{label}</span><ArrowUpRight size={15}/><small>{value}</small></motion.button>)}
            </div>
          </motion.section> : <motion.section key={activeId} className="conversation" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.25}}>
            {messages.map((m,i) => <motion.article className={`message ${m.role}`} key={`${activeId}-${i}`} initial={{opacity:0,y:9}} animate={{opacity:1,y:0}} transition={{duration:.25}}>
              <div className="message-label">{m.role === "user" ? <><span className="user-dot"/> KAMU</> : <><span className="assistant-mark">L.</span> LEOVAN AI <span className="used-model">{m.model || model}</span></>}</div>
              <div className="message-body"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{code({inline, children, ...props}) { return inline ? <code {...props}>{children}</code> : <pre><div className="code-top"><span>CODE</span><button onClick={() => copy(String(children).replace(/\n$/, ""), `code-${i}`)}>{copied===`code-${i}`?<Check size={13}/>:<Copy size={13}/>} {copied===`code-${i}`?"Tersalin":"Salin"}</button></div><code {...props}>{children}</code></pre>; }}}>{m.content}</ReactMarkdown></div>
              {m.role === "assistant" && <button className="copy-answer" onClick={() => copy(m.content,`answer-${i}`)}>{copied===`answer-${i}`?<Check size={13}/>:<Copy size={13}/>} {copied===`answer-${i}`?"Tersalin":"Salin jawaban"}</button>}
            </motion.article>)}
            {busy && <motion.div className="thinking" initial={{opacity:0}} animate={{opacity:1}}><span className="assistant-mark">L.</span><div><b>Sedang berpikir</b><span className="typing"><i/><i/><i/></span></div></motion.div>}
            <div ref={bottomRef}/>
          </motion.section>}
        </AnimatePresence>
      </div>

      <div className="composer-wrap">
        {error && <motion.div className="error-note" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}><AlertCircle size={15}/>{error}<button onClick={() => setError("")}><X size={14}/></button></motion.div>}
        <div className="composer">
          <textarea ref={inputRef} value={draft} onChange={e => {setDraft(e.target.value); resizeInput(e);}} onKeyDown={onKey} placeholder="Tulis pesan di sini..." rows={1} aria-label="Message"/>
          <div className="composer-bottom"><span className="composer-hint">SHIFT + ENTER UNTUK BARIS BARU</span><button className={`send-btn ${draft.trim() && !busy ? "ready" : ""}`} disabled={!draft.trim() || busy} onClick={send} aria-label="Send message">{busy ? <span className="spinner"/> : <Send size={16}/>}</button></div>
        </div>
        <div className="disclaimer">LEOVAN AI bisa keliru. Periksa kembali informasi penting.</div>
      </div>
    </main>
  </div>;
}

createRoot(document.getElementById("root")).render(<App/>);
