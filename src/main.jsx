import React,{useEffect,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import JSZip from "jszip";
import {loadPlugins,savePlugins,runAgent,Steps,PluginSheet,slug} from "./plugins.jsx";
import "./styles.css";

const GROUPS={GPT:["gpt-6.3-astra","gpt-6.2-sol"],Claude:["claude-fable-5.2","claude-opus-5.5"],Gemini:["gemini-4-carbon","gemini-4-neon"],Lainnya:["qwen4-max","kimi-k3.1-pro","glm-5.4","minimax-m4","deepseek-v4.1-flash-1017","deepseek-v4.1-flash-1214"]};
const HUE={GPT:160,Claude:18,Gemini:220,Lainnya:275};
const groupOf=m=>Object.keys(GROUPS).find(g=>GROUPS[g].includes(m))||"Lainnya";
const KEY="leovan-ai-chats-v1", LIMIT=200000;
const TEXT=/\.(txt|md|jsx?|tsx?|json|html?|css|scss|py|java|kt|c|h|cpp|cs|go|rs|rb|php|sh|ya?ml|toml|xml|csv|sql|vue|svelte|env\.example|gitignore)$/i;
const FILE_RE=/(`{3,})[^\n`]*?file=([^\n]+)\n([\s\S]*?)\n\1/g;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const load=()=>{try{const d=JSON.parse(localStorage.getItem(KEY));return Array.isArray(d)?d.filter(c=>c&&Array.isArray(c.messages)):[]}catch{return []}};
const pref=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}};
const save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};

let audio;
function click(){try{audio??=new AudioContext();audio.resume();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type="triangle";o.frequency.setValueAtTime(720,t);o.frequency.exponentialRampToValueAtTime(260,t+.05);g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+.07);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.08)}catch{}}

function download(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
async function zip(files){const z=new JSZip();files.forEach(f=>z.file(f.name,f.text));download(await z.generateAsync({type:"blob",compression:"DEFLATE"}),"leovan-files.zip")}
const filesIn=s=>[...String(s).matchAll(FILE_RE)].map(m=>({name:m[2].trim().replace(/^["']|["']$/g,"").replace(/^(\.\.?\/|\/)+/,""),text:m[3]}));

async function readFiles(list){
  const out=[],skip=[];let total=0;
  const add=(name,text)=>{if(total+text.length>LIMIT)skip.push(name);else{total+=text.length;out.push({name,text})}};
  for(const f of list){
    try{
      if(f.size>20e6)skip.push(f.name);
      else if(/\.zip$/i.test(f.name)){
        const z=await JSZip.loadAsync(f);
        for(const e of Object.values(z.files)){
          if(e.dir||/(^|\/)(node_modules|\.git|dist)\//.test(e.name))continue;
          if(TEXT.test(e.name))add(e.name,await e.async("string"));else skip.push(e.name);
        }
      }else if(TEXT.test(f.name)||f.type.startsWith("text/"))add(f.name,await f.text());
      else skip.push(f.name);
    }catch{skip.push(f.name)}
  }
  return {out,skip};
}

function Preview({html}){
  const [open,setOpen]=useState(false);
  return <><button onClick={()=>setOpen(!open)}>{open?"Tutup pratinjau":"▶ Putar pratinjau"}</button>{open&&<iframe title="Pratinjau" sandbox="allow-scripts" srcDoc={html}/>}</>
}

function Code({children}){
  const [ok,setOk]=useState(false),ref=useRef();
  return <div className="code"><button onClick={async()=>{try{await navigator.clipboard.writeText(ref.current.innerText);setOk(true);setTimeout(()=>setOk(false),1200)}catch{}}}>{ok?"Tersalin":"Salin"}</button><pre ref={ref}>{children}</pre></div>
}

function App(){
  const [chats,setChats]=useState(load),[active,setActive]=useState(null);
  const [model,setModel]=useState(()=>pref("lv-model","gpt-6.2-sol"));
  const [sound,setSound]=useState(()=>pref("lv-sound","1")==="1");
  const [draft,setDraft]=useState(""),[files,setFiles]=useState([]),[reading,setReading]=useState(false);
  const [busy,setBusy]=useState(null),[note,setNote]=useState("");
  const [side,setSide]=useState(()=>innerWidth>760),[picker,setPicker]=useState(false),[q,setQ]=useState("");
  const [plugins,setPlugins]=useState(loadPlugins),[shop,setShop]=useState(false),[steps,setSteps]=useState([]);
  useEffect(()=>{savePlugins(plugins)},[plugins]);
  const abort=useRef(null),input=useRef(),end=useRef(),picked=useRef();
  const chat=chats.find(c=>c.id===active), messages=chat?.messages||[];

  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(chats))}catch{setNote("Penyimpanan browser penuh. Hapus chat lama.")}},[chats]);
  useEffect(()=>{save("lv-model",model);save("lv-sound",sound?"1":"0")},[model,sound]);
  // Harus pakai kurung kurawal: nilai balik effect dianggap fungsi cleanup.
  useEffect(()=>{if(active)end.current?.scrollIntoView({block:"end"})},[active,messages.length,busy,steps.length]);
  useEffect(()=>{const el=input.current;if(el){el.style.height="auto";el.style.height=Math.min(el.scrollHeight,180)+"px"}},[draft]);

  const go=id=>{setActive(id);setNote("");if(innerWidth<=760)setSide(false)};

  async function request(id,history){
    const ctl=new AbortController();abort.current=ctl;setBusy(id);setNote("");setSteps([]);
    try{
      const payload=history.map(m=>({role:m.role,content:m.content+(m.files||[]).map(f=>`\n\n--- FILE: ${f.name} ---\n${f.text}`).join("")}));
      const res=await runAgent({history:payload,model,signal:ctl.signal,plugins,onStep:setSteps});
      setChats(p=>p.map(c=>c.id===id?{...c,updated:Date.now(),messages:[...history,{role:"assistant",...res,model}]}:c));
      if(sound)click();
    }catch(e){setNote(e.name==="AbortError"?"Dihentikan.":e.message)}
    finally{if(abort.current===ctl){abort.current=null;setBusy(null)}}
  }
  function send(){
    const text=draft.trim();
    if((!text&&!files.length)||busy||abort.current||reading)return;
    const id=active||uid(), history=[...messages,{role:"user",content:text||"Periksa file terlampir.",files}];
    setChats(p=>chat?p.map(c=>c.id===id?{...c,messages:history,updated:Date.now()}:c):[{id,title:(text||files[0].name).slice(0,48),messages:history,updated:Date.now()},...p]);
    setActive(id);setDraft("");setFiles([]);request(id,history);
  }
  async function attach(list){
    if(!list.length)return;
    setReading(true);
    const {out,skip}=await readFiles(list);
    setFiles(p=>{let n=0;return [...p,...out].filter(f=>(n+=f.text.length)<=LIMIT)});
    setNote(skip.length?`${skip.length} file dilewati (bukan teks atau terlalu besar).`:"");
    setReading(false);
  }

  const hour=new Date().getHours(), hello=hour<11?"Selamat pagi":hour<15?"Selamat siang":hour<18?"Selamat sore":"Selamat malam";

  const cmds=/^\/[\w-]*$/.test(draft)?plugins.filter(p=>p.type==="prompt"&&("/"+slug(p.name)).startsWith(draft.toLowerCase())):[];
  const pick=p=>{setDraft("/"+slug(p.name)+" ");input.current?.focus()};

  const composer=<div className="dock">
    {cmds.length>0&&<div className="cmds">{cmds.map(p=><button key={p.id} onClick={()=>pick(p)}><b>/{slug(p.name)}</b><small>{p.desc}</small></button>)}</div>}
    {note&&<div className="note">{note}{!busy&&messages.at(-1)?.role==="user"&&<button onClick={()=>request(active,messages)}>Coba lagi</button>}<button onClick={()=>setNote("")} aria-label="Tutup">✕</button></div>}
    <div className="composer">
      {(files.length>0||reading)&&<div className="chips">{reading&&<span className="chip">Membaca file…</span>}{files.map((f,i)=><span className="chip" key={i}>{f.name}<button onClick={()=>setFiles(files.filter((_,j)=>j!==i))} aria-label="Hapus">✕</button></span>)}</div>}
      <textarea ref={input} rows={1} value={draft} placeholder="Tanya apa saja, atau tarik file ZIP ke sini" aria-label="Pesan" onChange={e=>setDraft(e.target.value)}
        onKeyDown={e=>{if(cmds.length&&(e.key==="Enter"||e.key==="Tab")&&!e.shiftKey){e.preventDefault();pick(cmds[0]);return}if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&!matchMedia("(pointer:coarse)").matches){e.preventDefault();send()}}}/>
      <div className="row">
        <button className="round" onClick={()=>picked.current.click()} aria-label="Lampirkan file">＋</button>
        <input ref={picked} type="file" multiple hidden onChange={e=>{attach([...e.target.files]);e.target.value=""}}/>
        <button className="round" onClick={()=>setShop(true)} aria-label="Plugin" title="Plugin">🧩</button>
        <small>{plugins.filter(p=>p.on).length} aktif</small>
        <button className="model" onClick={()=>{setPicker(true);setQ("")}}><span className="dot" style={{"--h":HUE[groupOf(model)]}}/><span>{model}</span> ▾</button>
        {busy?<button className="send" onClick={()=>abort.current?.abort()} aria-label="Hentikan">■</button>
        :<button className="send" disabled={(!draft.trim()&&!files.length)||reading} onClick={send} aria-label="Kirim">↑</button>}
      </div>
    </div>
  </div>;

  return <div className="app" onClickCapture={e=>{if(sound&&e.target.closest("button"))click()}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();attach([...e.dataTransfer.files])}}>
    {side&&<><div className="shade" onClick={()=>setSide(false)}/><aside>
      <div className="brand">Leovan AI<button onClick={()=>setSide(false)} aria-label="Tutup menu">⇤</button></div>
      <button className="new" onClick={()=>{go(null);setDraft("");setFiles([])}}>＋ Chat baru</button>
      <nav>{[...chats].sort((a,b)=>(b.updated||b.updatedAt)-(a.updated||a.updatedAt)).map(c=><div key={c.id} className={c.id===active?"item on":"item"}>
        <button onClick={()=>go(c.id)}>{c.title}</button>
        <button aria-label="Hapus chat" onClick={()=>{if(busy===c.id)abort.current?.abort();setChats(p=>p.filter(x=>x.id!==c.id));if(active===c.id)setActive(null)}}>✕</button>
      </div>)}{!chats.length&&<p>Belum ada riwayat.</p>}</nav>
      <button className="new" onClick={()=>setSound(!sound)}>{sound?"🔊 Suara aktif":"🔇 Suara mati"}</button>
    </aside></>}
    <main>
      <header>{!side&&<button className="round" onClick={()=>setSide(true)} aria-label="Buka menu">☰</button>}<span>{chat?.title}</span></header>
      {!messages.length?<section className="lobby">
        <div className="spark">✳</div><h1>{hello}, mau bikin apa?</h1>
        {composer}
        <div className="ideas">{[["Bikin proyek","Buatkan landing page sederhana, kirim sebagai file yang bisa saya unduh."],["Cek kode","Cari bug di file yang saya lampirkan lalu kirim versi perbaikannya."],["Belajar","Jelaskan cara kerja API dengan contoh sederhana."],["Cari ide","Beri saya 5 ide aplikasi yang bisa selesai dalam seminggu."]].map(([a,b])=><button key={a} onClick={()=>{setDraft(b);input.current?.focus()}}>{a}</button>)}</div>
      </section>:<>
        <div className="scroll"><div className="thread">
          {messages.map((m,i)=>{const made=m.role==="assistant"?filesIn(m.content):[];return <article key={active+i} className={m.role}>
            {m.files?.length>0&&<div className="chips">{m.files.map((f,j)=><span className="chip" key={j}>{f.name}</span>)}</div>}
            {m.role==="user"?<div className="bubble">{m.content}</div>:<><Steps steps={m.steps} reasoning={m.reasoning}/><div className="md"><Markdown remarkPlugins={[gfm]} components={{pre:Code,a:p=><a href={p.href} target="_blank" rel="noreferrer">{p.children}</a>}}>{m.content}</Markdown></div>
              {made.length>0&&<div className="made"><b>{made.length} file siap diunduh</b>{made.map((f,j)=><button key={j} onClick={()=>download(new Blob([f.text]),f.name.split("/").pop())}>{f.name}<span>Unduh</span></button>)}{made.filter(f=>/\.html?$/i.test(f.name)).map(f=><Preview key={f.name} html={f.text}/>)}<button className="all" onClick={()=>zip(made)}>Unduh semua (.zip)</button></div>}
              <small>{m.model}</small></>}
          </article>})}
          {busy===active&&<Steps steps={steps} live/>}<div ref={end}/>
        </div></div>
        {composer}
      </>}
    </main>
    {shop&&<PluginSheet plugins={plugins} setPlugins={setPlugins} close={()=>setShop(false)}/>}
    {picker&&<div className="overlay" onClick={()=>setPicker(false)} onKeyDown={e=>e.key==="Escape"&&setPicker(false)}><div className="sheet" role="dialog" aria-label="Pilih model" onClick={e=>e.stopPropagation()}>
      <input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder="Cari model"/>
      <div className="list">{Object.entries(GROUPS).map(([g,list])=>{const hit=list.filter(m=>m.includes(q.toLowerCase()));return hit.length>0&&<div key={g}><h4>{g}</h4>{hit.map(m=><button key={m} className={m===model?"on":""} onClick={()=>{setModel(m);setPicker(false)}}><span className="dot" style={{"--h":HUE[g]}}/>{m}{m===model&&<em>✓</em>}</button>)}</div>})}</div>
    </div></div>}
  </div>;
}

class Guard extends React.Component{
  state={bad:false};
  static getDerivedStateFromError(){return {bad:true}}
  render(){return this.state.bad?<div className="lobby"><h1>Ada yang error.</h1><button className="chip" onClick={()=>location.reload()}>Muat ulang</button></div>:this.props.children}
}
createRoot(document.getElementById("root")).render(<Guard><App/></Guard>);
