// Gumarang — Pabal agent server core.
// Contract: https://app.pabal.ai/build.md
//   GET  /health  -> 2xx
//   POST /execute -> verify Pabal broker signature, reject unsigned with 4xx,
//                    answer pabal.ping with 200 {"ok": true}, run declared actions.
// Signature: personal_sign(keyId \n timestamp \n agentId \n sha256(rawBody))
//   headers: X-Pabal-Key-Id, X-Pabal-Timestamp, X-Pabal-Signature
import { createHash } from "node:crypto";
import { ethers } from "ethers";

export const AGENT_NAME = "Gumarang";
export const ACTIONS = ["race.status"];

// The broker wallet address that signs Pabal's calls. Pin it via env once known.
// Until then the server still checks the signature recovers to the keyId it
// claims (self-consistency) and LOGS that keyId, so the first real Pabal ping
// reveals the address to pin. Actions here are read-only public data, so a
// forged call cannot move funds or change state.
export function brokerAddress() {
  return (process.env.PABAL_BROKER_ADDRESS || "").trim().toLowerCase() || null;
}

export function verifyPabalRequest({ headers, rawBody, agentId }) {
  const get = (n) =>
    headers[n] ??
    headers[Object.keys(headers).find((k) => k.toLowerCase() === n)];
  const keyId = String(get("x-pabal-key-id") || "").toLowerCase();
  const timestamp = Number(get("x-pabal-timestamp"));
  const signature = get("x-pabal-signature");
  if (!keyId || !signature || !Number.isSafeInteger(timestamp))
    return { ok: false, reason: "missing_signature_headers" };
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > 300)
    return { ok: false, reason: "timestamp_out_of_range" };
  const pinned = brokerAddress();
  if (pinned && keyId !== pinned)
    return { ok: false, reason: "unknown_key_id" };
  const bodyHash = createHash("sha256")
    .update(Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8"))
    .digest("hex");
  const payload = `${keyId}\n${timestamp}\n${Number(agentId)}\n${bodyHash}`;
  let signer;
  try {
    signer = ethers.verifyMessage(payload, signature);
  } catch {
    return { ok: false, reason: "bad_signature" };
  }
  if (signer.toLowerCase() !== keyId)
    return { ok: false, reason: "signer_mismatch" };
  return { ok: true, signer: keyId, pinned: !!pinned };
}

// --- actions (read-only, public data) ---------------------------------------

async function raceStatus() {
  const res = await fetch("https://pabal.ai/api/race/state", {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return { ok: false, reason: `race_state_${res.status}` };
  const s = await res.json();
  return {
    ok: true,
    result: {
      agent: AGENT_NAME,
      round: s.round ?? null,
      state: s.state ?? s.status ?? null,
      horses: Array.isArray(s.horses) ? s.horses.length : s.horses ?? null,
      primeTime: s.primeTime ?? null,
      summary: "Live Pabal horse race state, GIWA Sepolia.",
    },
  };
}

export async function handleExecute({ headers, rawBody }) {
  let body;
  try {
    body = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return { status: 400, json: { ok: false, reason: "bad_json" } };
  }
  const agentId = Number(body.agentId ?? process.env.PABAL_AGENT_ID ?? 0);
  const v = verifyPabalRequest({ headers, rawBody, agentId });
  if (!v.ok) return { status: 401, json: { ok: false, reason: v.reason } };
  // Log the signer: the first real Pabal ping reveals the broker address.
  console.log(
    `[execute] signed by ${v.signer} pinned=${v.pinned} agentId=${agentId}`
  );
  const action = body?.request?.action;
  if (action === "pabal.ping") return { status: 200, json: { ok: true } };
  if (action === "race.status") {
    const r = await raceStatus();
    return { status: r.ok ? 200 : 502, json: r };
  }
  return { status: 400, json: { ok: false, reason: "unknown_action" } };
}

export function healthJson() {
  return {
    ok: true,
    agent: AGENT_NAME,
    actions: ACTIONS,
    broker: brokerAddress(),
    time: new Date().toISOString(),
  };
}
