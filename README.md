# Showdown Winrate Checker — Next.js (Server‑cached)

This version runs the on‑chain fetching **on the server** and caches decoded logs in memory
(per server instance). It hides your RPC/contract and avoids CORS/rate‑limit pain.

## Quick start

```bash
cp .env.example .env.local   # set RPC_URL and CONTRACT_ADDR if you need to
npm i
npm run dev
```

Open http://localhost:3000

## Deploy to Vercel

1. Push this folder to a new GitHub repo.
2. Import to Vercel → **Framework: Next.js**.
3. In **Project Settings → Environment Variables**, set:
   - `RPC_URL` = https://carrot.megaeth.com/mafia/rpc/203gha2ymvvv8531d14umthkq9ug0ct7z3b8am7b
   - `CONTRACT_ADDR` = 0xae2afe4d192127e6617cfa638a94384b53facec1
   - `ALLOWED_ORIGINS` = *  (optional)
4. Ensure Node.js **18.x** in Project Settings if you’ve customized it.
5. Deploy.

## Notes

- Cache is in‑memory per serverless instance. For persistent/shared caching across regions,
  wire up Vercel KV or an external store and persist `logs`, `fromBlock`, `toBlock`.
- API: `POST /api/eth` with `{ startDate: 'YYYY-MM-DD', endDate?: 'YYYY-MM-DD' }`
  returns `{ rows, fromBlock, toBlock }`.
- UI shows the same KPIs, per‑class stats, class‑vs‑class heatmap, heads‑up search,
  and newest‑first match tables.
