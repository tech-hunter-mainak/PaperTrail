# PaperTrail

PaperTrail tracks official document orders (police certificates, apostilles, and fingerprinting) for an operations team and provides a public status lookup page for customers.

## Live links

- **Frontend:** _To be added after Vercel deployment_
- **Backend API:** _To be added after Vercel deployment_

## Architecture

The repository contains two standalone Next.js (App Router, strict TypeScript) applications managed with `pnpm`:

- `backend/` — Route Handlers API (`port 3001`), pure business rules, Vitest suite, Prisma ORM (`PostgreSQL`), and local Supabase CLI configuration.
- `frontend/` — Tailwind CSS UI (`port 3000`), `server-only` backend API client, HMAC-signed `HttpOnly` passcode session cookie, public customer lookup, and protected team pages.

```text
Browser -> frontend (Next.js server) -> backend API (x-api-key) -> Supabase PostgreSQL (Prisma)
```

## Running and testing locally

**Prerequisites:** Node.js (v22.18+ or v24+), `pnpm`, and Docker (running).

From the repository root, three commands install dependencies, configure `.env` files, start local Supabase, run migrations, seed sample data, start both servers, and run tests:

```bash
pnpm --dir backend run setup    # installs backend & frontend packages, creates missing .env files,
                                # verifies DB URLs are local, starts local Supabase, migrates, and seeds
pnpm --dir backend run dev:all  # starts backend on http://localhost:3001 and frontend on http://localhost:3000
pnpm --dir backend test         # runs the Vitest suite (requires no live database or network)
```

You can also run commands inside each app folder directly:

- **Backend (`cd backend`):** `pnpm dev`, `pnpm test`, `pnpm run typecheck`, `pnpm run lint`, `pnpm run build`
- **Frontend (`cd frontend`):** `pnpm dev`, `pnpm run typecheck`, `pnpm run lint`, `pnpm run build`

Default local team passcode (from `frontend/.env.example`): `change-me-team-passcode`.

`setup` never overwrites existing `.env` files and refuses to migrate or seed any non-local database host.

## Decisions

- **Hold and due date:** A hold does not pause the due date. The customer is still waiting and the specification defines no pause rule.
- **PT-1009 has no hold reason:** Loaded as-is and shown with a `"Reason missing"` warning. New holds always require a non-blank reason. PT-1009 can be released normally back to `DOCS_CHECKED`.
- **PT-1007 and PT-1008 look like duplicates:** Both orders are kept. Orders sharing the same normalised email, service, and `receivedOn` display a `"Possible duplicate"` warning.
- **`neededBy` earlier than due date:** `Late` and `At risk` keep their working-day target definitions. A separate `"Needed before due date"` warning is shown, and `neededBy` is used when computing urgency in Today's 10.
- **Messy emails (PT-1003):** Emails are trimmed and lowercased both when seeding and when looking up customer status.
- **Weekend receipt (PT-1006):** Day 1 is the first working day after receipt, so weekend receipts begin counting on the following Monday.
- **What customers cannot see:** Staff names, order history, hold reasons, late or at-risk flags, `neededBy`, due date, and other orders. Unknown references and wrong emails return the exact same `404` response.
- **Sample history:** No sample history is invented. History starts with stage changes made in the app.
- **Repository structure and tooling:** Strictly two folders (`backend/` and `frontend/`, with `supabase/` and `scripts/` inside them and no root `package.json`), using `pnpm` exclusively.
- **Prisma v7 configuration:** Uses `backend/prisma.config.ts` (`DIRECT_URL`) for migrations and `@prisma/adapter-pg` (`DATABASE_URL`) at runtime.
- **Team session cookie:** Signed with HMAC-SHA256 using `SESSION_SECRET`, set with `HttpOnly`, `SameSite=Lax`, `Secure` in production, and an 8-hour expiry, verified on every team page and every team Server Action.

## Today's 10 (Part 2 explanation)

Today's 10 takes every order that is not `DELIVERED`—including `ON_HOLD` orders, because staff may still need to chase a customer or authority—and assigns each an urgency date: the earlier of its calculated `dueDate` and `neededBy` (or `dueDate` when `neededBy` is empty). It sorts ascending by urgency date, then `dueDate`, then `receivedOn`, then `reference`, and picks the first 10. This surfaces both overdue service targets and urgent customer deadlines in one deterministic queue, with a one-line reason per row.

Where it picks badly: an old late order that staff cannot move today—for example, waiting on a customer reply or an authority—still sits at the top and takes a slot from an at-risk order the team could still save.

What to ask her before building more: which orders can the team actually act on today (for example, do blocked orders need a follow-up date), and is a missed `neededBy` worse than a missed service target?

## Deployment

1. **Create a hosted Supabase project:**
   - Copy the Transaction pooler connection string (port `6543`, with `?pgbouncer=true`) for `DATABASE_URL` and the Direct connection string (port `5432`) for `DIRECT_URL`.
2. **Deploy `backend` on Vercel:**
   - Import the repository into Vercel with **Root Directory** set to `backend` (Package Manager: `pnpm`).
   - `backend`'s `build` script automatically runs `prisma generate && next build`.
   - Set environment variables:
     - `API_KEY` — long random secret shared only with `frontend`
     - `DATABASE_URL` — Supabase pooled connection string
     - `DIRECT_URL` — Supabase direct connection string
     - `APP_TODAY` — `2027-01-11`
3. **Apply migrations and seed the hosted database once (manual step):**
   ```bash
   cd backend
   DIRECT_URL="<hosted-supabase-direct-url>" pnpm run db:migrate
   DATABASE_URL="<hosted-supabase-direct-url>" ALLOW_REMOTE_SEED=true pnpm run db:seed
   ```
4. **Deploy `frontend` on Vercel:**
   - Import the same repository as a second Vercel project with **Root Directory** set to `frontend` (Package Manager: `pnpm`).
   - Set environment variables:
     - `BACKEND_URL` — deployed `backend` base URL (e.g. `https://papertrail-backend.vercel.app`)
     - `API_KEY` — identical value to `backend`'s `API_KEY`
     - `TEAM_PASSCODE` — shared passcode for operations staff
     - `SESSION_SECRET` — long random secret (32+ characters) for signing session cookies
5. **Verify live security:**
   - Request `https://<backend-domain>/api/orders` directly without `x-api-key` and confirm it returns `401`.
   - Open browser DevTools on the deployed `frontend` and confirm `API_KEY` never appears in client bundles or browser network requests.

## Known gaps

- No rate limiting on `/team/login` passcode attempts or `/` customer status lookups.
- Shared team passcode rather than individual staff accounts (`actorName` is typed per change rather than tied to a user identity).
- Working-day calculations count Monday to Friday and ignore public holidays.
- The `/team` order list loads all matching orders without pagination.
- Today's 10 does not yet separate actionable holds from externally blocked holds awaiting a future follow-up date.

## The new tool: how I learned it and one thing that confused me

## How I used AI: what it did, what I checked, and one thing it got wrong or I changed

## What is unfinished, what I would do next, and time spent
