# Twiggy Genie — Agentic Food Ordering & Remote MCP Platform

> Built Twiggy Genie, an AI-powered food ordering platform with a shared commerce backend and remote Streamable HTTP MCP server (`/mcp`), enabling external AI assistants and a web agent to discover restaurants, manage carts, and place orders safely.
> Implemented per-user auth, code-enforced diet/allergen/budget guardrails, ₹2,000 high-value confirmation gates, prompt-injection neutralization, and atomic single-use `confirmation_id` order authorization.
> Added streaming chat with visible tool trace, live SSE order tracking, push-to-talk voice ordering (Hinglish-ready), shared group ordering, preference memory, deterministic security tests, and a 40-intent evaluation runner.

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment
Copy `.env.example` to `.env` and fill in your credentials:
- `DATABASE_URL`: Neon PostgreSQL connection string (leave blank for zero-config in-memory mode seeded from `twiggy_genie_v1/`).
- `GEMINI_API_KEY`: Google Gemini API key for live tool-calling (leave blank to run the deterministic MCP fallback agent in local tests).
- `JWT_SECRET`: Strong random secret (32+ chars).

### 3. Seed Neon PostgreSQL (when `DATABASE_URL` is configured)
```bash
npm run db:generate
npm run db:push
npm run db:seed
```

### 4. Run locally
```bash
npm run dev
```
- **API & MCP Server**: `http://localhost:4000`
- **Remote MCP Endpoint**: `POST http://localhost:4000/mcp`
- **Genie Web App**: `http://localhost:5173`

## Demo Login
- **Email**: `demo@twiggy.in`
- **Password**: `TwiggyDemo123!`
- **Profile**: Vegetarian, peanut-free, Bengaluru, ₹500 default budget

## Required Evaluation Contract

### Generate a fresh test token (`POST /api/eval/token`)
```bash
curl -X POST http://localhost:4000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Returns:
```json
{ "token": "<JWT bearer token>", "userId": "usr_...", "profile": { ... } }
```

### Remote MCP Server (`POST /mcp`)
- **Transport**: Streamable HTTP (`@modelcontextprotocol/sdk`)
- **Auth**: `Authorization: Bearer <token>` on every request
- **Exact 8 tools**:
  1. `search_restaurants`
  2. `get_menu`
  3. `add_to_cart`
  4. `view_cart`
  5. `preview_order` (returns expiring single-use `confirmation_id`)
  6. `place_order` (requires valid `confirmation_id`; requires `high_value_confirmed: true` above ₹2,000)
  7. `track_order`
  8. `cancel_order`

## Verification & Evaluations

Run deterministic backend security tests:
```bash
npm run test:security
```

Run the 40-intent end-to-end evaluation suite:
```bash
npm run evals
```

### Latest Verified Evaluation Results (from `npm run evals`)
*(Executed against the real HTTP + Streamable HTTP `/mcp` server via `POST /api/eval/token` with no `GEMINI_API_KEY` configured yet—re-run `npm run evals` after setting `GEMINI_API_KEY` to record live Gemini metrics.)*

| Metric | Value |
| --- | --- |
| Provider | `deterministic-fallback (rule-based-mcp-fallback)` |
| Intents run | 40 / 40 |
| Task success | **40/40 (100.0%)** |
| Constraint violations | **0** |
| Avg tool calls / intent | 1.93 |
| Avg latency / intent | 32 ms |
| Total est. LLM cost | `$0` (no external LLM calls without `GEMINI_API_KEY`) |
| Security suite (`npm run test:security`) | **12/12 passed** |

## Feature Status

- [x] M1 Auth & per-user isolated profile (`veg`, `jain`, `eggetarian`, `nonveg`, allergens, budget, city/address)
- [x] M2 Commerce API seeded with exact `R001`–`R120` & `D0001`–`D3000`, ETA = `prep_minutes + distance_travel`, closed-restaurant rules, lifecycle simulator
- [x] M3 Remote Streamable HTTP MCP server at `POST /mcp` with all 8 tools
- [x] M4 Genie Agent calling `/mcp` directly (multi-turn, clarifying questions, preview-before-order)
- [x] M5 Guardrails in code (`food-safety.service.ts`): diet, allergens, conservative incomplete-data block, ₹2,000 gate, atomic `confirmation_id`, prompt-injection defense
- [x] M6 40-intent eval script (`tests/evals/run-evals.ts`) + separate security suite (`tests/security/guardrails.test.ts`)
- [x] G1 Streaming SSE chat + visible tool-call trace + safety alerts
- [x] G2 Preference memory from past orders
- [x] G3 Live order tracking via SSE
- [x] Bonus: Voice ordering (Web Speech API STT/TTS, `en-IN` / Hinglish ready)
- [x] Bonus: Group ordering via invite token (per-member allergen/diet checks, SSE sync, creator checkout)
- [x] Bonus: Time-of-day IST meal suggestions

## Deployment (Vercel + Render + Neon)
- **Database**: Create a Neon PostgreSQL database, set `DATABASE_URL`, run `npm run db:push && npm run db:seed`.
- **API + MCP Server (Render)**: Build `npm --workspace=apps/server run build`, start `npm --workspace=apps/server run start`, set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `CORS_ORIGIN`, `PUBLIC_BASE_URL`.
- **Web App (Vercel)**: Root `apps/web`, build `npm run build`, output `dist`, set `VITE_API_URL` to your Render URL.

## AI Usage Log
Built collaboratively with Antigravity (Gemini) following the architecture and checklist in `Project Planning Checklist.pdf`: dataset analysis, monorepo scaffolding, Prisma PostgreSQL schema + seed, shared commerce & food-safety services, Streamable HTTP MCP server, Genie agent, React + Vite UI, voice & group ordering, Vitest security suite, and 40-intent eval runner.
