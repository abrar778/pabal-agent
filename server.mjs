// Standalone server (local test + Fly.io fallback). Same core as the Vercel functions.
import { createServer } from "node:http";
import { handleExecute, healthJson } from "./lib/agent.js";

const port = Number(process.env.PORT || 3000);
const server = createServer(async (req, res) => {
  const send = (status, json) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(json));
  };
  if (req.method === "GET" && req.url === "/health") return send(200, healthJson());
  if (req.method === "GET" && req.url === "/") {
    return send(200, { ok: true, agent: "Gumarang", endpoints: ["/health", "/execute"] });
  }
  if (req.method === "POST" && req.url === "/execute") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const out = await handleExecute({ headers: req.headers, rawBody: Buffer.concat(chunks) });
    return send(out.status, out.json);
  }
  return send(404, { ok: false, reason: "not_found" });
});

server.listen(port, () => console.log(`Gumarang agent listening on :${port}`));
