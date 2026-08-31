# Revenue Autopilot

**Recover lost revenue. Automatically.**

An AI employee for merchants: a **Digital Revenue Twin** plus an autonomous agent that runs

**DETECT → PREDICT → SIMULATE → DECIDE → ACT → MEASURE → LEARN**

This repository is the **Layer 1 foundation** — typed modules, provider abstraction, Prisma schema, app routes, and design system. Recovery engines are not implemented yet.

## Stack

- Next.js 15 (App Router) · React 19 · TypeScript (strict)
- Tailwind CSS 4 · shadcn/ui primitives
- PostgreSQL · Prisma
- Recharts (charts land in later layers)
- PaymentProvider: **mock** now, **Razorpay** later — UI never calls Razorpay

## Run

```bash
cp .env.example .env
docker compose up -d          # local Postgres
npm install
npx prisma migrate dev
npx prisma db seed
npm run db:verify
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Without Postgres the app still starts; database access is not used in Layer 1.

## Environment (server-only)

| Variable | Purpose |
| --- | --- |
| `PAYMENT_PROVIDER_MODE` | `mock` (default) or `razorpay` |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Live provider. Never `NEXT_PUBLIC_`. |
| `OPENAI_API_KEY` | Agent planner. Never `NEXT_PUBLIC_`. |
| `DATABASE_URL` | PostgreSQL connection string |

## Scripts

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```
