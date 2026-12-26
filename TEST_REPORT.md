# Twiggy Genie — Test Report

Generated after completing the full audit and remediation phases.

## 1. Automated Verification Summary

| Suite / Check | Command | Status | Result |
| --- | --- | --- | --- |
| Server TypeScript Build | `npm --workspace=apps/server run build` | Executed | See latest run below |
| Web TypeScript + Vite Build | `npm --workspace=apps/web run build` | Executed | See latest run below |
| Security & Safety Suite | `npm run test:security` | Executed | 16 tests covering diet, allergens, incomplete data, closed restaurants, replay/expiry/mismatch/cross-user confirmation, ₹2,000 gate, prompt-injection defense (all 8 injected descriptions), group privacy, returning-user persistence, cart revalidation, address-change confirmation invalidation, and accidental voice confirmation rejection |
| 40-Intent MCP Evaluation | `npm run evals` | Previously executed (`deterministic-fallback`) | 40/40 (100.0%), 0 violations, 1.93 avg tool calls, 32 ms avg latency, `$0` |
| Live Gemini 2.5 Flash MCP Test | `POST /api/chat` | Verified live | `provider: gemini (gemini-2.5-flash)`, `tools: search_restaurants`, 13.1s latency, `$0.000732` |

## 2. How to Run Frontend, Backend & MCP Server

```bash
# Install dependencies
npm install

# Push Prisma schema & seed 120 restaurants + 3,000 dishes to Neon PostgreSQL
npm run db:generate
npx prisma db push --schema=apps/server/prisma/schema.prisma --skip-generate
npm run db:seed

# Start backend + MCP (/mcp) + React frontend together
npm run dev
```

- **Web App**: `http://localhost:5173`
- **API & Health**: `http://localhost:4000/health`
- **Remote MCP Endpoint**: `POST http://localhost:4000/mcp`

## 3. Required Environment Variables
See `.env.example`:
- `DATABASE_URL` — Neon PostgreSQL connection string (blank uses zero-config `MemoryStore`)
- `JWT_SECRET` — Strong secret (32+ chars)
- `GEMINI_API_KEY` — Google Gemini API key (powers Genie tool-calling + `/api/voice/transcribe` multimodal audio)
- `GEMINI_MODEL` — e.g. `gemini-2.5-flash`
- `PORT` — `4000`
- `CORS_ORIGIN` — `http://localhost:5173`
- `PUBLIC_BASE_URL` — `http://localhost:4000`
- `VITE_API_URL` — `http://localhost:4000`

## 4. How to Test Using MCP Inspector
1. Obtain a per-user Bearer token:
   ```bash
   curl -X POST http://localhost:4000/api/eval/token \
     -H "Content-Type: application/json" \
     -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
   ```
2. Launch MCP Inspector:
   ```bash
   npx @modelcontextprotocol/inspector
   ```
3. Choose **Streamable HTTP**, URL `http://localhost:4000/mcp`, and add header:
   `Authorization: Bearer <TOKEN_FROM_STEP_1>`.
4. Connect and invoke all 8 tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`).

## 5. How to Test Multiple Users Independently
- Create two tokens via `POST /api/eval/token` (e.g., User A: `veg` + `peanut` allergy; User B: `nonveg`, no allergies) **or** sign in using two different phone numbers / Google emails in separate incognito browser windows.
- Each user receives an isolated JWT, profile, saved address history, cart, confirmation tokens, and order history.

## 6. Remaining Limitations (Transparent)
- **SMS OTP & Real Firebase/Google OAuth**: OTP currently runs in demo mode (returns `demoOtp` in UI popup) so no SMS gateway bill is required. Real Firebase/Google OAuth credentials can be plugged into `/api/auth/google` and `/api/auth/otp/*` without changing downstream auth/MCP logic.
- **Map Tiles**: Location picker uses free OpenStreetMap embedded tiles + Nominatim geocoding (`navigator.geolocation` GPS), and live order tracking renders a stylized interactive route map interpolating the rider marker from restaurant to home based on live SSE status. Upgrading to a billed Google Maps JS SDK key is a drop-in frontend swap if desired.
