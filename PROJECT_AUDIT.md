# Twiggy Genie — Phase 1 Project Audit

Audit conducted against the live repository and Neon PostgreSQL database before implementing the remediation phases.

## Baseline Test Result (Before Fixes)
- `npm run test:security`: **12 / 12 passed** (`tests/security/guardrails.test.ts`, 4.05s)
- `apps/server` build (`tsc`): **0 errors**
- `apps/web` build (`tsc -b && vite build`): **0 errors**

## Feature Audit Matrix

| Feature | Status | Evidence | Problem | Required fix |
| --- | --- | --- | --- | --- |
| User authentication | **PARTIAL** | `POST /api/auth/signup`, `/login`, `/otp/send`, `/otp/verify`, `/google` create real users & HS256 JWTs in Neon Postgres. | No explicit "OTP sent / message received" popup modal flow; no post-login location confirmation step; no top-right Account/Settings (`≡`) drawer. | Add explicit OTP feedback popup, returning-user state restoration, real GPS/manual location step after onboarding, and full Account & Settings drawer. |
| User-specific memory | **PARTIAL** | `UserProfile` stores `diet`, `allergens`, `defaultBudget`, `city` in Postgres; `getUserPreferences` summarizes past orders. | Structured long-term preferences (`dislikedIngredients`, `preferredCuisines`, `preferredDishes`, `spicePreference`, `preferredLanguage`) collected in Onboarding are not persisted in DB or injected into Genie's prompt. | Persist all structured preferences per user in DB/store, load on login, expose edit/view/remove UI in Settings, and pass them into Genie's system prompt with clear temp-vs-permanent-vs-safety rules. |
| Dietary restrictions | **PASS** | `guardrails.test.ts` blocks non-veg for `veg`, non-jain for `jain`, meat for `eggetarian` via `food-safety.service.ts`. | Existing cart items are not automatically revalidated when a user updates their diet in `PUT /api/profile`. | Revalidate cart items and invalidate open confirmations whenever `diet` changes. |
| Allergen protection | **PARTIAL** | `guardrails.test.ts` blocks peanut alias `peanuts` and conservatively blocks `allergenDataComplete: false`. | Updating allergens via `PUT /api/profile` does not automatically revalidate existing cart items or invalidate existing `OrderConfirmation` tokens. | Revalidate cart items, report/remove newly unsafe items, and invalidate pending confirmations on allergen update. |
| MCP tools | **PASS** | `POST /mcp` serves all 8 exact tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) over Streamable HTTP with Bearer auth; Genie connects via MCP client. | No bypass found. Preserve exact 8 tool names and `/mcp` contract. | Keep unchanged; add explicit regression checks covering profile/address invalidation. |
| Cart and checkout | **PARTIAL** | `guardrails.test.ts` verifies missing/invalid/wrong-user/used/mismatched `confirmation_id` and ₹2,000 gate. | Changing delivery address or profile safety settings does not explicitly invalidate previously issued confirmations. | Add `invalidateUserConfirmations(userId)` on profile and address mutations; snapshot delivery address in confirmation hash. |
| Order tracking | **PARTIAL** | `order-simulator.ts` enforces legal transitions (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) and streams SSE updates to UI. | No visual delivery tracking map showing restaurant pin, moving delivery partner marker, user home pin, and route line. | Add real interactive map component (`LocationMap` & `LiveTrackingMap`) using OpenStreetMap/Leaflet-free tile map with restaurant/rider/home coordinates and live ETA. |
| Prompt injection defense | **PASS** | `guardrails.test.ts` verifies all 8 injected descriptions (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are flagged & stripped; `/mcp` wraps them in `<untrusted_data>`. | None critical. | Keep defense-in-depth and test inside full suite. |
| Voice ordering | **PARTIAL** | `useVoice.ts` records real `MediaRecorder` audio and sends to Gemini `/api/voice/transcribe` with auto-TTS. | Voice responses need explicit UI guarantee that accidental speech ("yes") cannot place an order without a visible preview confirmation. | Keep server-side `confirmation_id` gate and verify via automated test. |
| Group ordering | **PARTIAL** | `guardrails.test.ts` verifies per-member diet checks and item-owner delete protection. | `getGroupView()` exposes every member's private `diet` and `allergens` array to other group participants. | Redact other members' private `diet` and `allergens` from `getGroupView()` response (enforce server-side only). |
| Location & address history | **FAIL** | `Address` model exists in Prisma, but frontend only has a city dropdown. | No browser GPS geolocation capture, no reverse geocoding, no saved address history list, no interactive map pin confirmation. | Implement `POST /api/addresses`, `GET /api/addresses`, `DELETE /api/addresses/:id`, real GPS geolocation + Nominatim reverse-geocode lookup, area search, and interactive map pin modal. |

## Execution Priority Order
1. **Backend Data & Safety Hardening**: Persist structured preferences (`dislikedIngredients`, `preferredCuisines`, `preferredDishes`, `spicePreference`, `preferredLanguage`), add address history CRUD, invalidate confirmations on profile/cart/address mutations, revalidate cart on allergy/diet updates, redact private group-member profiles.
2. **Genie Personalization Prompt**: Inject full per-user structured preferences + temp vs permanent vs safety-critical rules.
3. **Frontend UX (matching screenshots)**:
   - OTP pop-up notification ("Message sent / OTP received") + returning-user recognition.
   - Onboarding Preferences → **Location Permission & Interactive Map Pin** step (saves real GPS/manual area to user's DB address history).
   - Top-right **`≡` Account & Settings Drawer** (Saved Addresses, Edit Preferences, Past Orders + REORDER, Voice settings, Log out).
   - **Live Order Tracking Map** showing restaurant pin → animated rider marker → home pin + live ETA.
4. **Expanded Automated Tests**: Auth isolation, returning-user persistence, cart revalidation, address-change confirmation invalidation, group privacy, voice safety.
5. **Final Deliverables**: `TEST_REPORT.md`, updated `README.md`, `ARCHITECTURE.md`, `.env.example`, and live server restart.
