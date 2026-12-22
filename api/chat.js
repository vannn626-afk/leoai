const BASE_URL = (process.env.BANSOS_BASE_URL || "https://bansos.gratis/v1").replace(/\/+$/, "");

const SYSTEM = "Jawab dalam bahasa pengguna. Jika membuat atau memperbaiki file untuk diunduh, tulis tiap file lengkap dalam blok kode dengan empat backtick dan info: bahasa file=path/nama.ext. Aplikasi akan menyediakan tombol unduh dan ZIP. Hanya file teks.";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const apiKey = process.env.BANSOS_API_KEY;
  if (!apiKey) return res.status(500).json({ error: "API key belum dipasang di environment server." });

  try {
    const { messages, model, temperature = 0.7 } = req.body || {};
    if (!model || !Array.isArray(messages) || !messages.length) {
      return res.status(400).json({ error: "Model dan messages wajib diisi." });
    }
    const upstream = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: messages[0].role === "system" ? [{ role: "system", content: `${SYSTEM}\n\n${messages[0].content}` }, ...messages.slice(1)] : [{ role: "system", content: SYSTEM }, ...messages], temperature, stream: false })
    });
    const raw = await upstream.text();
    let data;
    try { data = JSON.parse(raw); } catch { data = { error: raw || "Respons API tidak valid." }; }
    if (!upstream.ok) {
      const message = data?.error?.message || data?.message || `Provider error (${upstream.status})`;
      return res.status(upstream.status).json({ error: message });
    }
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return res.status(502).json({ error: "Format respons provider tidak dikenali.", details: data });
    const msg = data.choices[0].message;
    return res.status(200).json({ content, reasoning: msg.reasoning_content || msg.reasoning || null, usage: data.usage || null, model: data.model || model });
  } catch (error) {
    return res.status(500).json({ error: error?.message || "Gagal menghubungi provider." });
  }
}