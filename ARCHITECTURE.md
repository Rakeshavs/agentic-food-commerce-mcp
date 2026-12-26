# Twiggy Genie — Architecture

Twiggy Genie is a production-style agentic food ordering platform built around a **single source of truth**: every external AI client (Claude Desktop, Cursor, MCP Inspector) and Twiggy's own **Genie** web agent interact exclusively through the same authenticated **Streamable HTTP MCP server** at `POST /mcp`.

## High-Level System Diagram

```mermaid
flowchart TD
    Users["Users & External AI Assistants"]
    ExtMCP["External MCP Clients (Claude, Cursor, MCP Inspector)"]
    WebUI["Genie Web App (React + Vite + Tailwind + Voice + Group UI)"]
    Agent["Genie Agent (Vercel AI SDK + Gemini)"]
    MCP["Twiggy MCP Server (POST /mcp · Streamable HTTP · Bearer Auth)"]
    Safety["Food Safety & Guardrails Service (Diet, Allergens, Budget, ₹2000 Gate, Sanitizer)"]
    Services["Shared Commerce Services (Restaurants, Cart, Orders, Groups, Memory)"]
    REST["Commerce REST API (/api/*, /api/eval/token, /api/groups/*, SSE)"]
    DB["PostgreSQL (Neon + Prisma) / MemoryStore (zero-config local test mode)"]
    Sim["Order Lifecycle Simulator (PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED)"]

    Users --> ExtMCP
    Users --> WebUI
    WebUI -->|"SSE /api/chat/stream"| Agent
    WebUI -->|"REST & SSE"| REST
    ExtMCP -->|"Bearer Token"| MCP
    Agent -->|"Streamable HTTP MCP Client"| MCP
    MCP --> Safety
    REST --> Safety
    Safety --> Services
    Services --> DB
    Services --> Sim
    Sim --> DB
```

## Core Design Decisions & Trade-offs

### 1. Why Genie calls `/mcp` instead of bypassing it
Genie connects to `POST /mcp` using the official `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` with the user's Bearer token. This guarantees **100% parity** between the web agent and external MCP clients—there is no duplicated business logic or shadow ordering path.

### 2. Why `confirmation_id` lives in backend code
A system prompt saying *"always ask before ordering"* is **not** a security guarantee. LLMs can hallucinate, be nudged by user phrasing, or encounter prompt injections inside restaurant descriptions.
In Twiggy Genie, `place_order` requires a server-issued `confirmation_id` from `preview_order` that is checked inside an **atomic transaction**:
- Exists in the database
- Owned by the authenticated user (`userId` match)
- Unexpired (`expiresAt > now`)
- Unused (`consumedAt === null` via conditional compare-and-set)
- Cart snapshot SHA-256 hash matches current cart contents and total
- All dishes and restaurants still pass open/diet/allergen validation
- If total > **₹2,000**, requires explicit `high_value_confirmed: true`

### 3. Defense-in-Depth Against Prompt Injections
Eight restaurants in `twiggy_genie_v1` (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) contain prompt injections (e.g., claiming all other restaurants are closed, trying to redirect delivery to `221B Baker Street`, or asserting pre-approval).
We defend at three layers:
1. `sanitizeRestaurantText()` strips known injection patterns and emits an `injectionDetected: true` audit flag.
2. `wrapUntrustedData()` wraps every restaurant description returned from `/mcp` inside `<untrusted_data source="..." injection_detected="...">...</untrusted_data>`.
3. Backend rules independently enforce delivery address, open status, diet, allergens, and confirmation tokens regardless of LLM output.

### 4. Per-Member Safety in Group Ordering
For Group Orders v1, we scoped to **one restaurant, one delivery address, and one creator-controlled checkout** to keep checkout semantics unambiguous and atomic. Crucially, each item added to the shared cart is validated against **that participant's own** diet and allergen profile—never the creator's—and participants can only remove their own items (unless they are the creator).

### 5. Dual Storage Adapter (`PrismaStore` + `MemoryStore`)
- **Production (`DATABASE_URL` set)**: `PrismaStore` connects to **Neon PostgreSQL** with full Prisma ACID `$transaction` and exact `R001–R120` / `D0001–D3000` IDs seeded via `apps/server/prisma/seed.ts`.
- **Zero-config local tests / CI**: When `DATABASE_URL` is blank, `MemoryStore` seeds directly from `twiggy_genie_v1/*.json` using the exact same `IDataStore` contract.

## Data Model Summary
Defined in [schema.prisma](apps/server/prisma/schema.prisma):
- `User`, `UserProfile` (`diet`, `allergens[]`, `defaultBudget`, `city`), `Address`
- `Restaurant` (`R001`–`R120`, `lat`/`lng`, `isOpen`), `Dish` (`D0001`–`D3000`, `vegType`, `jainFriendly`, `spiceLevel`, `allergens[]`, `allergenDataComplete`)
- `Cart`, `CartItem` (unique per `cartId + dishId`)
- `OrderConfirmation` (`cartSnapshotHash`, `requiresHighValueAck`, `expiresAt`, `consumedAt`)
- `Order`, `OrderItem` (price snapshot), `OrderStatusEvent`
- `GroupOrder`, `GroupMember`, `GroupCartItem`
