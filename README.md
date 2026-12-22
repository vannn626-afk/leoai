# LEOVAN AI

Minimal multi-model AI chat UI built with React, Vite, Framer Motion and a Vercel serverless API proxy.

## Local development

This project includes a Vercel serverless function at `api/chat.js`. Use Vercel CLI locally so `/api/chat` is available:

```bash
npm install
npm install -g vercel
vercel dev
```

Create `.env.local` in the project root:

```env
BANSOS_API_KEY=your_real_key
BANSOS_BASE_URL=https://bansos.gratis/v1
```

Do not commit `.env.local`.

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. In Vercel, choose **Add New → Project**, then import that repository.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. In **Project Settings → Environment Variables**, add:
   - `BANSOS_API_KEY` = your API key
   - `BANSOS_BASE_URL` = `https://bansos.gratis/v1`
5. Deploy, then redeploy after changing environment variables.

The browser calls `/api/chat`; the API key stays on the server.

## API compatibility

The server currently expects an OpenAI-compatible endpoint:
`POST {BANSOS_BASE_URL}/chat/completions`, with a `choices[0].message.content` response.
Confirm this route and response schema with the provider's official documentation. If their API uses a different route or payload, update `api/chat.js` accordingly.

## Notes

- Conversation history is stored in the current browser's local storage. It is not synced between devices.
- The model IDs are taken from the list supplied by the project owner and have not been validated against live provider access.
- Add authentication, rate limiting, and abuse protection before making the app public.

## Lampiran dan unduhan

Lampirkan file teks/kode atau ZIP (maks. 200 ribu karakter). File buatan AI bisa diunduh satuan atau sebagai ZIP.

## Plugin ZIP

Isi ZIP: folder berisi `SKILL.md` (frontmatter `name`, `description`), atau `plugin.json` dengan `{"name","type":"api","value":"https://...{input}"}`. Ketik `/nama-skill` di chat. Contoh: `contoh-plugin/animasi-stik`.
