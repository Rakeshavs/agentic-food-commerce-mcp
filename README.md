# Twiggy Genie — Agentic Food Commerce & Remote MCP Platform

> **Built Twiggy Genie**, an AI-powered food ordering platform with a Neon PostgreSQL commerce backend and remote Streamable HTTP MCP server (`/mcp`), serving both external AI assistants and our web/voice agent through the exact 8 required tools.
> **Implemented** code-enforced diet/allergen guardrails, prompt-injection defense (`<untrusted_data>`), ₹2,000 high-value gates, and atomic single-use `confirmation_id` order authorization.
> **Added** Gemini Live (`Aoede`) bidirectional voice with RMS barge-in, Hinglish support, photo catalog cards, group ordering, Twiggy Wallet/QR checkout, live SSE tracking maps, security tests (`16/16`), and a 40-intent eval suite.

---

## System Workflow at a Glance

```mermaid
flowchart LR
    A["1. Auth & Onboarding\n(Firebase Google / Phone OTP\nDiet · Allergens · Health Notes)"] --> B["2. Location & Storefront\n(GPS / Map Pin · 120 Restaurants\n3,000 Dishes · 6 Cities)"]
    B --> C["3. Genie AI & Live Voice\n(Gemini Live Aoede WS · Barge-In\nEnglish & Hinglish · Photo Cards)"]
    C --> D["4. Remote MCP Server\n(POST /mcp · Bearer Auth\nExact 8 Typed Tools)"]
    D --> E["5. Checkout & Tracking\n(confirmation_id · Wallet / Pay QR\nLive SSE Route Map)"]
```

---

## Feature Status Matrix

| Category | Requirement | Status | Details |
| --- | --- | --- | --- |
| **M1** | Auth & User Isolation | Done | Firebase Google + SMS MFA, Phone OTP, Email login, `POST /api/eval/token`, isolated profiles/carts/orders |
| **M2** | Commerce API | Done | 120 restaurants (`R001`–`R120`), 3,000 dishes (`D0001`–`D3000`), ETA = `prep_minutes + distance_travel`, closed-restaurant rejection, order simulator |
| **M3** | Remote MCP Server | Done | `POST /mcp` Streamable HTTP, per-user Bearer auth, all 8 tools with Zod schemas, atomic `confirmation_id` |
| **M4** | Genie Web Agent | Done | Uses `/mcp` directly (no bypass), multi-turn edits, clarifying questions, preview-before-order |
| **M5** | Code Guardrails | Done | `veg` / `jain` / `eggetarian` / `nonveg`, allergen normalization + conservative unknown block, ₹2,000 gate, all 8 prompt injections neutralized |
| **M6** | Automated Evals | Done | `tests/evals/run-evals.ts` (40 intents) + `tests/security/guardrails.test.ts` (16 deterministic tests) |
| **G1–G3** | Streaming, Memory, Live SSE | Done | SSE tool trace, preference memory, live SSE order lifecycle map |
| **Bonus** | Voice, Hinglish, Groups, Wallet | Done | Gemini Live (`Aoede`) 2-way WS + RMS barge-in, Sarvam Bulbul v4 Flash TTS fallback, Group Ordering via WhatsApp link, Season/Time/Weather picks, Twiggy Wallet & Pay QR |

---

## Quick Start (Local Development)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure `.env`
Copy `.env.example` to `.env` and fill in your credentials (never commit `.env`!):
- `DATABASE_URL`: Neon PostgreSQL connection string (or leave blank for zero-config `MemoryStore`).
- `JWT_SECRET`: Strong random secret (32+ chars).
- `GEMINI_API_KEY`: Google Gemini API key (powers Genie text chat, Gemini Live `Aoede` voice, and audio transcription).
- `SARVAM_API_KEY`: Optional Sarvam AI key (`bulbul:v4-flash` TTS).
- `FIREBASE_WEB_API_KEY` & `VITE_FIREBASE_*`: Firebase Web SDK config for Google Sign-In & SMS MFA.

### 3. Push Prisma schema & seed dataset to Neon PostgreSQL
```bash
npm run db:generate
npx prisma db push --schema=apps/server/prisma/schema.prisma --skip-generate
npm run db:seed
```

### 4. Start backend, MCP server, WebSocket & frontend
```bash
npm run dev
```
- **Genie Web App**: `http://localhost:5173`
- **Commerce API & Health**: `http://localhost:4000/health`
- **Remote MCP Endpoint**: `POST http://localhost:4000/mcp`
- **Gemini Live Voice WS**: `ws://localhost:4000/ws/live`

### Demo Login
- **Email**: `demo@twiggy.in`
- **Password**: `TwiggyDemo123!`
- **Profile**: Vegetarian, peanut-free, Bengaluru, ₹500 default budget

---

## Required Evaluation & MCP Contract

### 1. Generate a fresh test token (`POST /api/eval/token`)
```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns:
```json
{ "token": "<JWT bearer token>", "userId": "usr_...", "profile": { ... } }
```

### 2. Remote MCP Tools (`POST /mcp` with `Authorization: Bearer <token>`)
1. `search_restaurants`
2. `get_menu`
3. `add_to_cart`
4. `view_cart`
5. `preview_order` *(returns expiring single-use `confirmation_id`)*
6. `place_order` *(requires valid `confirmation_id`; requires `high_value_confirmed: true` above ₹2,000)*
7. `track_order`
8. `cancel_order`

### 3. Test with MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
Select **Streamable HTTP**, URL `http://localhost:4000/mcp`, header `Authorization: Bearer <TOKEN_FROM_EVAL_ENDPOINT>`, and invoke all 8 tools.

---

## Verification & Evaluation Results

| Suite | Command | Verified Result |
| --- | --- | --- |
| Security & Guardrails Suite | `npm run test:security` | **16 / 16 passed** (diet, allergens, incomplete data, closed restaurant, replay/expiry/mismatch/cross-user confirmation, ₹2,000 gate, all 8 prompt injections, group privacy, cart revalidation, address invalidation) |
| Streamable HTTP MCP Client Check | `npx tsx tests/mcp-verify.ts` | **15 / 15 passed** (real `@modelcontextprotocol/sdk` client over HTTP against `POST /mcp`) |
| 40-Intent End-to-End Evals | `npm run evals` | **40 / 40 (100.0%)**, **0 constraint violations**, **1.93** avg tool calls, **32 ms** avg latency (`deterministic-fallback` mode, `$0` — re-run with `GEMINI_API_KEY` for live LLM metrics) |
| Live Gemini 2.5 Flash Chat Probe | `POST /api/chat` | `provider: gemini (gemini-2.5-flash)`, `tools: search_restaurants`, `10` photo cards, `14.3s` latency |

---

## Deployment Guide (Neon + Render + Vercel)

> **Security Rule**: **Never** push `.env` to GitHub. Paste environment variables directly in the Render and Vercel dashboards.

1. **Neon PostgreSQL (Database)**
   - Already synced & seeded with 120 restaurants + 3,000 dishes.
2. **Render (Backend API + `/mcp` + `/ws/live` WebSocket)**
   - Root Directory: `.` (uses `render.yaml` or configure manually):
   - Build Command: `npm install && npm run db:generate && npm --workspace=apps/server run build`
   - Start Command: `npm --workspace=apps/server run start`
   - Env Vars: `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `SARVAM_API_KEY`, `FIREBASE_WEB_API_KEY`, `CORS_ORIGIN=https://<your-vercel-domain>`, `PUBLIC_BASE_URL=https://<your-render-domain>`
3. **Vercel (Frontend `apps/web`)**
   - Root Directory: `apps/web`
   - Framework Preset: `Vite`
   - Build Command: `npm run build` | Output Directory: `dist`
   - Env Vars: `VITE_API_URL=https://<your-render-domain>`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`

---

## AI Usage Log
Built collaboratively with Antigravity (Gemini) following `Project Planning Checklist.pdf`: dataset analysis, Prisma PostgreSQL schema & seeder, shared commerce & food-safety services, remote Streamable HTTP MCP server, Gemini Live (`Aoede`) WebSocket relay with RMS barge-in, React + Vite storefront, Twiggy Wallet & Pay QR, group ordering, Vitest security suite, MCP client verifier, and 40-intent eval runner.
