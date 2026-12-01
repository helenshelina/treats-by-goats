This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Local development

Requirements: Node.js 22+, Docker or Podman (for the local database).

```bash
npm ci
npm run db:start        # local Supabase: Postgres + REST API, schema from supabase/migrations, data from supabase/seed.sql
cp .env.example .env.local
npm run db:status       # copy API_URL, ANON_KEY and SERVICE_ROLE_KEY into .env.local
npm run dev
```

- `npm run db:reset` recreates the database from migrations and seed (all local changes are lost).
- Local data is fictional. Tests never use the production database.
- Telegram and Nova Poshta variables can stay empty for the web shop.

## Telegram bot for owner

The project includes a standalone Telegram bot process in `bot/index.ts`.

### Required env variables

Add these values to `.env.local` and your production environment (for example, in Vercel project settings):

```env
TELEGRAM_BOT_TOKEN=...
TELEGRAM_OWNER_CHAT_ID=...
DEFAULT_PARCEL_WEIGHT=1.5
CRON_SECRET=...
```

Optional for bot deployment outside the Next.js server container:

```env
APP_BASE_URL=https://your-site.example.com
```

`APP_BASE_URL` is used by the bot when it calls `/api/novaposhta/ttn` to generate TTN.

### Run bot locally

```bash
npm run bot
```

The bot is a separate process and should run independently of `npm run dev`.

### Production options

- Run the bot as a worker on Railway or Render (recommended for polling mode).
- Or switch to webhook mode with scheduled triggers (for example, Vercel Cron + webhook endpoint).

### Vercel Cron daily digest

Daily reminders are available via `GET /api/cron/daily-digest` and configured in `vercel.json`.

- Two cron entries are set at `06:00 UTC` and `07:00 UTC`.
- The endpoint sends digest only when local time in `Europe/Kiev` is exactly `09:00`.
- This handles DST automatically without manual schedule changes.

Security:

- Set `CRON_SECRET` in Vercel.
- Vercel sends `Authorization: Bearer <CRON_SECRET>` to cron route automatically.
- The endpoint rejects unauthorized requests.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
