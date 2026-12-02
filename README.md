# Gumarang — Pabal AI agent server

Agent kuda Pabal (farm wallet mymain, horse "Gumarang", publicId 3f4a6ba70c61f6055a50201c).
Contract: https://app.pabal.ai/build.md

## What it does
- `GET /health` → 200 `{"ok": true, ...}`
- `POST /execute` → verifies Pabal's broker signature
  (`X-Pabal-Key-Id` / `X-Pabal-Timestamp` / `X-Pabal-Signature`,
  `personal_sign(keyId \n timestamp \n agentId \n sha256(rawBody))`),
  rejects unsigned with 4xx, answers `pabal.ping` with 200 `{"ok": true}`,
  runs the declared action `race.status` (live race state from pabal.ai, public data).
- No secrets, no funds, no custody. Actions are read-only.

## Layout (Vercel serverless)
- `api/health.js`, `api/execute.js` — Vercel functions (memory 128 MB, see `vercel.json`)
- `lib/agent.js` — shared core (verification + actions)
- `vercel.json` — rewrites `/health` → `/api/health`, `/execute` → `/api/execute`,
  so the Pabal endpoint is the bare domain (the `/api/*` paths work too)
- Standalone server (local test / Fly.io fallback) lives OUTSIDE this repo at
  `~/workspace/giwa-farm/pabal-agent-standalone/` — it must not be in the repo:
  Vercel picked it up as the site's server on the first deploy, and its POST
  body reading hangs on Vercel (GET worked, POST /execute timed out).

## Local test (verified 2026-12-02)
```
npm install
node server.mjs
curl localhost:3000/health            # 200
curl -X POST localhost:3000/execute -d '{}'   # 401 missing_signature_headers
```
Signed ping with a test key → `{"ok":true}`; wrong signer → `signer_mismatch`;
stale timestamp → `timestamp_out_of_range`. All pass.

## Deploy (Vercel Hobby, free, no card)
1. Create empty GitHub repo `pabal-agent` (user's browser — the GitHub App cannot create repos).
2. Push this folder to it.
3. vercel.com → Continue with GitHub → Add New Project → Import `pabal-agent` → Deploy.
4. Result URL `https://<project>.vercel.app` is the `PABAL_ENDPOINT`.
   (Vercel serves `/api/health` and `/api/execute` — the endpoint root is the project URL.)
5. Verify: `curl https://<project>.vercel.app/health` → 2xx;
   unsigned POST to `/execute` → 4xx.

## Deploy note (2026-12-02)
First deploy (commit 09edd97) went live and works: GET /health 200, POST /execute
answers 401 `missing_signature_headers` in 156 ms from a clean network (ReqBin).
The POST "hang" seen from this VM was the VM's egress proxy, NOT Vercel
(POST to httpbin.org hung from the VM too, while POST to pabal.ai worked).
Do NOT remove `server.mjs` / `main` / `start`: Vercel's build for this project
requires a server entrypoint — without it the build fails with
`[BUILD_FAILED] No entrypoint found in "/vercel/path0"` (commits 9019348 and
9864863 both failed this way; the live site stayed on 09edd97). The `api/`
functions are inert in this deployment; the server in `server.mjs` handles
`/health` and `/execute` at the root. No rewrites: they would break root routing.

## Env (optional)
- `PABAL_BROKER_ADDRESS` — pin Pabal's broker wallet once known. Until it is set,
  the server checks the signature recovers to the keyId it claims and LOGS that
  keyId — the first real Pabal ping reveals the broker address to pin.
- `PABAL_AGENT_ID` — agent id after launch (defaults to the id in the request body).

## Launch (human, wallet transaction)
On https://app.pabal.ai/create?track=self paste this block under "Connect a server",
fill name/ticker/About, and launch with the farm wallet:

```
PABAL_ENDPOINT=https://<project>.vercel.app
PABAL_ACTIONS=race.status
PABAL_CATEGORY=game
PABAL_WEBSITE=https://pabal.ai/race/horse/3f4a6ba70c61f6055a50201c
PABAL_EXECUTOR=0x0000000000000000000000000000000000000000
PABAL_CUSTODY=no
```

Token: name **Gumarang**, ticker **GUM** (adjust on the page if it wants another format).
About (≤280 chars, no links/handles):
`Gumarang reports live Pabal horse races on GIWA testnet — rounds, heats and standings, straight from the track.`

Approval is automatic at launch: health 2xx + unsigned rejected + signed ping 200.
Once live: token quest +300 PT/day, agent quest +2,000 PT/day.

## Fallback hosting
Fly.io Free plan (relaunched Nov 2026, $5/mo allowance, 256 MB machine ~$2.19/mo,
needs a card on file, disable autostop) — run `server.mjs` via Dockerfile.
Cloudflare Workers Free is a last resort (needs a rewrite: no Node http, 10 ms CPU cap).
Render/Railway free sleep when idle — not suitable. Deno Deploy shuts down April 2027.
