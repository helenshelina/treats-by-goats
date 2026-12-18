# Feature Map

Snapshot of what the product does today, built from the code (Nov 30, 2026).
This is the input for the risk analysis and `docs/test-plan.md`.

Stack: Next.js 16 (App Router, `proxy.ts` instead of middleware) on Vercel ·
Supabase Postgres 17 with RLS · Telegram bot via webhook route · Nova Poshta API.

## 1. Public web shop (customer)

| Route | What it does | Data |
| --- | --- | --- |
| `/` | Same as `/catalog` (re-export) | — |
| `/catalog` | Product grid, filters (milk type, cheese type, in stock) | `catalog` via anon key (RLS: public read) |
| `/catalog/[id]` | Product details, add to cart | `catalog` via anon key |
| `/cart` + `CartDrawer` | Cart in client state (`CartContext`) | browser only |
| `/checkout` | Order form: name, phone, Viber, "call me", delivery (Nova Poshta branch **or** address), comment, "offer novelties" | posts to `/api/orders` |
| `/order/[id]` | Order confirmation page | — |
| `/kontakty`, `/yak-zamovyty` | Static info pages | — |
| `/calc` | Public price calculator (weight × price), no writes | `catalog` via anon key |

## 2. Admin (owner)

Protected by `proxy.ts` (matcher `/admin/:path*`) with a single shared password
(`ADMIN_PASSWORD`) → HMAC cookie `admin_session`, 30 days.

| Route | What it does |
| --- | --- |
| `/admin/login` | Password form → `POST /api/admin/login` |
| `/admin` | Dashboard |
| `/admin/orders`, `/admin/orders/[id]` | Orders list / details, TTN button, nakladna download |
| `/admin/orders/new` | Create an order for a client (weights + prices known upfront) |
| `/admin/clients`, `/admin/clients/[id]` | Clients list / details |

## 3. API routes

| Route | Method | Auth today | Purpose |
| --- | --- | --- | --- |
| `/api/orders` | POST | none (public) | Create order from checkout; find-or-create client by phone; notify owner in Telegram |
| `/api/novaposhta/cities` | GET | none | Proxy to Nova Poshta city search |
| `/api/novaposhta/warehouses` | GET | none | Proxy to Nova Poshta branch search |
| `/api/novaposhta/ttn` | POST | **none** | Creates a real Nova Poshta shipment (TTN) with the farm as sender |
| `/api/client-profile?chat_id=` | GET | **none** | Returns client name, phone, NP address by Telegram chat id |
| `/api/admin/login` / `logout` | POST | — | Set / clear admin cookie |
| `/api/admin/orders` | POST | **none** (see [#7](../../../issues/7)) | Create order from admin |
| `/api/admin/orders/[id]/ttn` | POST | **none** | Generate TTN for an order |
| `/api/admin/orders/[id]/nakladna` | GET | **none** | Generate nakladna PDF, reserves the next document number |
| `/api/admin/clients/lookup?phone=` | GET | **none** | Client data + NP address by phone |
| `/api/cron/daily-digest` | GET | `Authorization: Bearer CRON_SECRET` | Daily owner digest at 09:00 Kyiv: every order that is not shipped, completed or cancelled; nothing is sent when there are none |
| `/api/cron/subscriber-reminders` | GET | Bearer `CRON_SECRET` | Weekly reminders to the owner about subscribers due for a message (10:00 Kyiv) |
| `/api/cron/test` | GET | Bearer `CRON_SECRET` | Manual digest run (no hour check) |
| `/api/health` | GET | — | Health check: one database query, `200` or `503` (called by `health.yml`) |
| `/api/telegram/setup` | GET | Bearer `CRON_SECRET` | Registers webhook + bot command menus |
| `/api/telegram/webhook` | POST | `x-telegram-bot-api-secret-token` **only if** `TELEGRAM_WEBHOOK_SECRET` is set | All bot logic (2.4k lines) |

Vercel Cron (`vercel.json`): `daily-digest` at 06:00 and 07:00 UTC daily, `subscriber-reminders` at 07:00 and 08:00 UTC on Wednesdays. Two runs per job cover summer and winter time; the Kyiv-hour check in the route lets exactly one through.

## 4. Telegram bot (webhook, `app/api/telegram/webhook/route.ts`)

Owner is identified by `chat.id === TELEGRAM_OWNER_CHAT_ID`.

**Client commands:** `/start` (subscribe + onboarding: reminder frequency, address),
`/order`, `/menu` (profile, address, frequency, unsubscribe, contact owner), `/help`.
Free text from a client → relayed to owner (`bot_relay_messages`); owner replies by
Telegram "reply" and the bot relays back.

**Owner commands:** `/orders`, `/shipping`, `/neworder`, `/catalog` (prices, new product),
`/subscribers`, `/calc` (quick sale calculator). Ukrainian aliases exist
(`/замовлення`, `/відправка`, …).

**Order workflow via inline buttons (callbacks):** `open` → `contacted` → weigh-in
(`enter_weight`, `weigh_mode`, `aw`, `ac`) → `confirm_sum_sent` → `paid` →
`generate_ttn` / `generate_nakladna` → `shipped` / `shipped_all` → `completed`;
`cancel` at any point. Subscriber management: `sub_toggle`, `sub_pause`, `sub_snooze`,
`sub_written`. Digest shortcuts: `digest_*`.

**Dialog state** lives in `bot_address_state`, `bot_quickcalc_state`, `orders.bot_*`
columns, plus six **module-level in-memory** `Set`/`Map`s (`onboardingState`,
`contactState`, `ttnPendingField`, `catalogPriceState`, `catalogNewProductState`,
`newOrderState`). On Vercel these live only as long as one warm function instance, so a
multi-step dialog can "forget" where it was after a cold start (bug candidate [#14](../../../issues/14)).

`bot/index.ts` (+ `telegraf`, `npm run bot`) is a legacy **polling** bot, not deployed.
Candidate for removal.

## 5. Data model

| Table | Written by | Notes |
| --- | --- | --- |
| `catalog` | bot `/catalog` | Public read policy |
| `clients` | `/api/orders`, admin, bot | Real PII: names, phones, addresses, Telegram ids |
| `orders` | `/api/orders`, admin, bot | Status workflow, weighed items, totals, TTN, nakladna number |
| `nakladni` | nakladna route | Document number registry (accounting) |
| `bot_relay_messages`, `bot_address_state`, `bot_quickcalc_state` | bot | Dialog state |

RLS is enabled on all tables; only `catalog` has a policy (public `select`).
All server writes use `SUPABASE_SERVICE_ROLE_KEY`, which bypasses RLS.
Migrations folder has only incremental changes — the initial schema (`catalog`,
`clients`, `orders`) is missing → needs `supabase db pull` as a baseline.

## 6. External integrations

| Service | Used for | In tests |
| --- | --- | --- |
| Supabase | DB | Local Supabase CLI + seed |
| Telegram Bot API | Notifications, bot replies | Mock outgoing calls |
| Nova Poshta API | Cities, branches, TTN | Mock (TTN creates real shipments!) |
| Vercel Cron | Digest, reminders | Call routes directly with secret |

## 7. Security findings (all fixed)

Found by code review, **not** exploited against production.

| Issue | Severity | Finding |
| --- | --- | --- |
| [#7](../../../issues/7) | High | `proxy.ts` matcher covers `/admin/:path*` only — **all `/api/admin/*` routes have no auth**. Anyone can look up a client's name/phone/address by phone, create orders, generate TTNs and reserve nakladna numbers. |
| [#8](../../../issues/8) | High | `/api/novaposhta/ttn` is public and creates real Nova Poshta shipments using the farm's API key and sender data. Also logs full request body (PII) to Vercel logs. |
| [#9](../../../issues/9) | High | `TELEGRAM_WEBHOOK_SECRET` is **not set** in Vercel → webhook accepts any POST. A forged update with the owner's chat id gets full owner control (change prices, mark paid/shipped, generate TTN). |
| [#10](../../../issues/10) | Medium | `/api/client-profile?chat_id=` returns client PII by Telegram chat id without auth (IDOR). |
| [#11](../../../issues/11) | Medium | Callback handler doesn't check owner for owner-only actions (`paid:`, `generate_ttn:`, `catalog_setprice:`…); relies on buttons being shown only to owner. |
| [#12](../../../issues/12) | Low | `/api/orders` trusts client-sent `items[].price` and `total` (estimated total in owner notification can be tampered). |
| [#13](../../../issues/13) | Low | Admin login: plain `!==` password compare, no rate limiting / lockout. `CRON_SECRET` passed in query string on two routes (ends up in logs). |

## 8. Out of scope for the workshop

Workshop covers the web shop only (§1, `/api/orders`, Nova Poshta lookups, DB).
Bot, admin and cron stay in the portfolio test suite.
