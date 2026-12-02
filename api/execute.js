// Vercel serverless: POST /api/execute
// Reads the raw body so the signature is verified against the exact bytes.
import { handleExecute } from "../lib/agent.js";

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, reason: "method_not_allowed" });
    return;
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const rawBody = Buffer.concat(chunks);
  const out = await handleExecute({ headers: req.headers, rawBody });
  res.status(out.status).json(out.json);
}
