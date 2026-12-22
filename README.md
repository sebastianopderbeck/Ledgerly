# Ledgerly

Ledgerly is a personal finance app for tracking everyday expenses in Argentina. Its core input is the credit card statement PDF (Visa Signature and ICBC): it extracts the transactions, categorizes them with editable rules, and turns them into charts and statistics. Around that it tracks payslips, a UVA mortgage, a car savings plan, subscriptions, services, net worth and investments, using exchange-rate and inflation data to show figures in pesos, in dollars and in real terms. Documents can be uploaded by hand or imported automatically from iCloud Mail and Gmail.

Stack: Vite + React 18 + MUI on the client, Express + MongoDB (Mongoose) on the server, deployed on Vercel with MongoDB Atlas. The UI is in Spanish; Spanish labels and identifiers below are quoted verbatim with an English explanation.

![Ledgerly dashboard with sample data](docs/screenshot.png)

## Features

- **Card statements**: imports Visa Signature and ICBC statement PDFs (including ICBC's e-resumen layout). Extracts date, merchant, amount, currency (ARS and USD) and installments, skips transactions that were already imported, warns when the parsed purchases do not add up to the statement totals («La reconciliación no cuadra»), and categorizes each transaction with rules.
- **Movimientos** (transactions): searchable, filterable list with manual category edits and deletion. **Reglas** (rules) holds the category rules, which can be edited and re-applied to everything, plus an inbox of uncategorized transactions.
- **Statement review**: before paying a card, **Importar** shows a checklist for a statement compared with the previous ones of the same card (possible duplicate charges, unusual USD charges, first-time merchants, categories well above their average, uncategorized transactions). The checked state is saved per statement.
- **Dashboard**: monthly trend in pesos and USD, spending by category, top merchants, future installments, and spending adjusted for inflation («Gasto real (pesos de hoy)», real spending in today's pesos).
- **Gastos** (spending): **Suscripciones** (detected subscriptions), **Servicios** (services entered by hand or marked from card charges) and **Vencimientos** (a timeline of upcoming card due dates, mortgage debits, car plan coupons and payday, each confirmed or estimated).
- **Ingresos** (income): **Sueldo** reads payslip PDFs and shows gross and net pay in ARS and USD, real salary against inflation, raises compared with CPI (IPC) and market expectations (REM), and a check of the income tax (Ganancias) withheld by the employer against the official ARCA tables. **Flujo** (cash flow) shows how much is left each month after card statements, the mortgage, the car plan, services and subscriptions.
- **Deudas** (debts): **Créditos** tracks an ICBC UVA mortgage from its monthly coupons (PDF, or a screenshot read with OCR), with amortization, the USD value of each installment and a prepayment simulator. **Auto** tracks a car savings plan (plan de ahorro) from its coupons.
- **Patrimonio** (net worth): assets and liabilities in pesos and dollars, and their evolution. **Inversiones** (investments) with automatic prices for Argentine bonds, stocks and CEDEARs (data912) and crypto (Binance public market data). **Trading** reads an exchange "Transaction History" export (CSV files or a ZIP) and answers whether trading made or lost money, in USDT. **Contexto** shows the macro context: official and MEP dollar, UVA, the 30-day deposit rate, inflation and REM expectations.
- **Mail import**: read-only import of statements, coupons and payslips from iCloud Mail (IMAP) and Gmail (Gmail API), on demand or with a daily Vercel cron.
- **Investment summary for Claude Duet** (optional): a job on your Mac leaves a small daily file with tickers and percentages, never amounts, in a private Google Drive folder.
- **Multiple users**: Google sign-in for an owner and an allowlist; each user sees only their own data.
- **Mobile**: responsive layout and an installable PWA.
- Two pages have routes but no menu entry: `/presupuestos` (budgets) and `/installments` (installment purchases and the savings from interest-free installments).

## Project structure

Bun workspaces monorepo (`shared`, `server`, `client`):

```text
api/index.ts        Vercel function: wraps the Express app (all /api/* requests go here)
client/             Vite + React 18 + MUI single-page app (@ledgerly/client)
  public/           PWA manifest, icons and favicons
  src/pages/        one page per route (DashboardPage, TransactionsPage, ImportPage, ...)
  src/components/   UI components, charts (Nivo), layout and filters
  src/*.ts          pure view-model logic with tests next to each module
server/             Express API (@ledgerly/server)
  src/index.ts      local server entry point (dev and start)
  src/http/         Express app, routes and upload handling
  src/auth/         Google login, session cookie, owner and allowlist
  src/db/           Mongo connection, Mongoose models, owner migration
  src/parsers/      statement, mortgage coupon, car plan and payslip parsers, with synthetic fixtures
  src/ingestion/    document type detection and validation errors
  src/import/       import pipeline plus the seed and backfill scripts
  src/pdf/          PDF text extraction (unpdf)
  src/ocr/          image OCR: Google Cloud Vision or macOS Vision
  src/mail/         mail sync, schedule and the import notice
  src/icloud/       iCloud IMAP client, macOS Keychain access, certisend coupon links
  src/gmail/        Gmail API client and the gmail:auth script
  src/fx/           dollar, inflation, macro series and instrument price sources
  src/stats/        derived figures for each page
  src/rules/        category rules and default rules
  src/trading/      exchange export import
  src/duet/         daily investment summary for Claude Duet (runs on a Mac, not in Vercel)
  src/vercel/       serverless handler used by api/index.ts
  scripts/          capture-fixtures.ts (see "Other scripts")
shared/             zod schemas, DTOs and types shared by client and server (@ledgerly/shared)
scripts/            backup-atlas.sh, restore-local.sh, generate-icons.sh and icon sources
docs/superpowers/   design specs and implementation plans for each feature (in Spanish)
```

## Requirements

- Node 20 or later (`.nvmrc` pins 20.19.6; Vercel runs Node 22, from `engines` in `package.json`).
- Bun 1.2 or later (the repo uses the text `bun.lock` lockfile).
- Docker, for the local MongoDB and for `bun run backup`.
- macOS only for a few optional pieces: the Keychain for the iCloud app password, the built-in OCR for image coupons when `GOOGLE_VISION_API_KEY` is not set, and `scripts/generate-icons.sh`.

## Getting started

```bash
bun install
cp .env.example .env       # then fill in the login variables (see "Login")
docker compose up -d       # MongoDB on localhost:27018
bun run migrate:owner      # creates your user (OWNER_EMAIL)
bun run seed               # base category rules
bun run dev                # API on :4000 + SPA on :5173
```

Open `http://localhost:5173`. Vite proxies `/api` to the API on port 4000. On startup the server logs whether Gmail, iCloud and the automatic mail search are enabled and, if not, what is missing. `docker compose` starts a `mongo:7` container named `ledgerly-mongo`, bound to `127.0.0.1:27018`, with its data in the `ledgerly-mongo-data` volume.

Users other than the owner get the system category rules automatically the first time they sign in.

## Scripts

Run them from the repo root with `bun run <script>`. Every script that touches the database reads `MONGO_URL` from `.env`, except `backup` and `duet:*`, which use `ATLAS_URL`. The ones marked "owner" work on the owner's data, so they need `OWNER_EMAIL` and an existing owner (`bun run migrate:owner` first).

| Script | What it does |
|---|---|
| `dev` | Runs `dev:server` and `dev:client` together. |
| `dev:server` | API with `tsx watch`, loading `.env`, on port `PORT` (default 4000). |
| `dev:client` | Vite dev server on port 5173, proxying `/api` to `http://localhost:4000`. |
| `build` | Builds `shared` (to `shared/dist`) and then the client (to `client/dist`). |
| `start` | Server without watch, serving `client/dist` when it exists. |
| `test` | The whole Vitest suite. Server tests start an in-memory MongoDB (`mongodb-memory-server`), so they do not need Docker. |
| `test:watch` | Vitest in watch mode. |
| `typecheck` | TypeScript check (`tsc --noEmit`) of the whole monorepo. |
| `migrate:owner` | Creates the owner user and assigns to it all data that has no owner. Safe to run more than once. |
| `seed` | Owner. Inserts the system category rules that are missing. |
| `seed:coupons` | Owner. Imports every mortgage coupon PDF in `examples/credito/`. |
| `seed:auto` | Owner. Imports every car plan coupon PDF in `examples/auto/`. |
| `seed:sueldo` | Owner. Imports every payslip PDF in `examples/recibos/` and lists the files it skipped, with the reason. |
| `seed:fx` | Owner. Fills the missing USD exchange rate (official dollar on the debit date) of mortgage coupons. |
| `seed:fx:auto` | Owner. Same for car plan coupons, using the due date. |
| `seed:inflation` | Downloads the monthly inflation series and stores it (shared by all users). |
| `seed:macro` | Downloads the macro series: official and MEP dollar, UVA, 30-day deposit rate, REM 12-month inflation expectation, and inflation (shared by all users). |
| `seed:fingerprints` | Owner. Recomputes the duplicate-detection fingerprint of every transaction. |
| `gmail:auth` | Authorizes Ledgerly to read your Gmail (read-only) and saves the refresh token in `.env` (see "Import from Gmail"). |
| `duet:ver` | Owner, reads Atlas. Prints today's investment summary for Claude Duet without publishing it (see "Investment summary for Claude Duet"). |
| `duet:publicar` | Owner, reads Atlas. Publishes today's summary to the Drive folder. |
| `duet:instalar`, `duet:desinstalar` | Installs or removes the macOS job that publishes it from Monday to Friday. |
| `backup` | Copies the Atlas database to `backups/` (see "Backups"). |
| `backup:restore-local` | Restores the latest backup into the local Docker MongoDB. |

`examples/` is gitignored: it holds your own real PDFs, so the `seed:coupons`, `seed:auto` and `seed:sueldo` scripts only make sense on your machine. The exchange rates and the macro data come from the ArgentinaDatos API, and the REM expectation from the BCRA API.

### Other scripts

- `bun run --filter '@ledgerly/client' preview`: serves the built client with `vite preview`.
- `bash scripts/generate-icons.sh`: regenerates the PWA icons in `client/public/` from `scripts/icons/*.svg` (macOS: uses `qlmanage` and `sips`).
- `bunx tsx server/scripts/capture-fixtures.ts`: dumps the extracted text of two local example PDFs in `examples/` to `.txt` files, as a starting point for parser fixtures. Fixtures committed to the repo must be synthetic.

## Environment variables

Local values go in `.env` (copied from `.env.example`). Production values go in Vercel (see "Production variables").

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URL` | Yes | MongoDB connection string. `.env.example` points to the Docker Compose instance (`mongodb://localhost:27018/ledgerly`). If it is unset, the local server and the scripts fall back to `mongodb://localhost:27017/ledgerly`; in Vercel the API answers «Error interno». |
| `PORT` | No | Port of the local API. Default `4000`. |
| `HOST` | No | Address the local API binds to. Not in `.env.example`; when unset Node listens on all interfaces. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Yes | OAuth client for the Google sign-in. |
| `SESSION_SECRET` | Yes | Signs the session and OAuth cookies. At least 32 characters. |
| `OWNER_EMAIL` | Yes | The owner's Google account. The scripts and the crons act on its data. |
| `ALLOWED_EMAILS` | No | Other accounts that can sign in, comma-separated. |
| `PUBLIC_URL` | Yes | Public origin of the app. Builds the OAuth redirect URI, turns on `Secure` cookies when it is `https`, and is the only `Origin` accepted for requests that change data. |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | No | Gmail import. All three are needed. |
| `GMAIL_QUERY` | No | Gmail search. Default `has:attachment filename:pdf newer_than:90d`. |
| `ICLOUD_USER` | No | iCloud account; setting it turns on the iCloud import. |
| `ICLOUD_APP_PASSWORD` | No | iCloud app-specific password. Required in production; on a Mac the Keychain works too, and this variable wins when both exist. |
| `ICLOUD_SINCE` | No | Search from this date (`YYYY-MM-DD`). Default: the last 90 days, also used when the value is invalid. |
| `ICLOUD_MAILBOXES` | No | Mailboxes to search, comma-separated. Default `INBOX`. |
| `MAIL_SYNC_DAYS` | No | Days of the month (`DD-DD`, for example `25-5`) on which the mail crons search. Missing or invalid turns the automatic search off. |
| `CRON_SECRET` | Production | Secret Vercel sends to the crons. Without it every cron call gets a 401. |
| `GOOGLE_VISION_API_KEY` | Production | OCR of image coupons with Google Cloud Vision. Without it the server uses the macOS OCR, which only works on a Mac. |
| `ATLAS_URL` | No | For `bun run backup` and `bun run duet:*`: the `mongodb+srv://` string of Atlas. |
| `DUET_FOLDER_ID` | No | Id of the private Drive folder for the Claude Duet summary. Without it the summary is off. Only on the Mac, not in Vercel. |
| `DUET_HORARIOS` | No | Publishing times, Argentina time, comma-separated. Default `11:20`. |

## Login

Ledgerly asks you to sign in with Google. Only the owner (`OWNER_EMAIL`) and the addresses in `ALLOWED_EMAILS` can get in, and each one sees only their own data. The session lasts 30 days in an HTTP-only cookie; **Salir** (log out), in the avatar menu, ends it. The **Mails** section of **Importar** (Import) belongs to the owner only: the automatic mail search always imports into the owner's account.

Design: [docs/superpowers/specs/2026-10-16-login-multiusuario-design.md](docs/superpowers/specs/2026-10-16-login-multiusuario-design.md) (in Spanish).

### Google client (one time)

1. [Google Cloud Console](https://console.cloud.google.com) → Google Auth Platform → **Branding**: name "Ledgerly" and your email.
2. **Audience**: user type **External**. While the app is in **Testing**, only the addresses listed under **Test users** can sign in (the account that owns the project always can): add everyone in `ALLOWED_EMAILS` there, or publish the app.
3. **Data Access**: only `openid`, `email` and `profile`.
4. **Clients** → Create client → **Web application**, with these redirect URIs:
   - `http://localhost:5173/api/auth/google/callback` (development)
   - `https://<app>.vercel.app/api/auth/google/callback` (production)
5. Copy the client ID and secret to `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.

The redirect URI is always `PUBLIC_URL` + `/api/auth/google/callback`. If you open the app somewhere else (for example `bun run start` on port 4000), set `PUBLIC_URL` to that origin and register the matching redirect URI.

### Variables

`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` (at least 32 characters: `openssl rand -base64 48`), `OWNER_EMAIL` and `PUBLIC_URL` (`http://localhost:5173` in development, `https://<app>.vercel.app` in production) are required; `ALLOWED_EMAILS` (comma-separated) is optional. If one is missing or invalid, the local server does not start and says which one; in Vercel the API answers «Error interno» and the function log says which one (`Arranque: …`).

### Adding or removing someone

To add someone: put their address in `ALLOWED_EMAILS` (and add it as a test user in Google) and restart (in Vercel: change the variable and redeploy). They start with no data and the system category rules. To remove someone: delete their address from `ALLOWED_EMAILS` and restart or redeploy; they lose access even with an open session. Their data stays in the database.

### Production setup

See [Production on Vercel](#production-on-vercel) → [Cutover](#cutover-el-corte).

## Production on Vercel

Ledgerly runs on Vercel: the client as a static site and the Express API as a single function (`api/index.ts`; `vercel.json` sends every `/api/*` request there). The database is a Free MongoDB Atlas cluster. Every merge to `main` deploys production. Preview deployments of branches have no variables: they do not touch any database (the API answers «Error interno») and stay behind the Vercel login.

Design: [docs/superpowers/specs/2026-10-16-deploy-vercel-design.md](docs/superpowers/specs/2026-10-16-deploy-vercel-design.md) (in Spanish).

`vercel.json` sets:

- install `bun install --frozen-lockfile`, build `bun run build`, output `client/dist`;
- region `gru1` (São Paulo) and a 300-second limit for `api/index.ts`;
- rewrites: `/api/(.*)` to the function, every other path to `/index.html` (the SPA);
- headers on every route: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `Content-Security-Policy: frame-ancestors 'none'`;
- three crons, described in [Automatic mail search](#automatic-mail-search) and [Daily macro refresh](#daily-macro-refresh):

| Path | Schedule (UTC) | Argentina time | Runs on |
|---|---|---|---|
| `/api/cron/mail/icloud` | `0 0 * * *` | 21:00 | Days in `MAIL_SYNC_DAYS` |
| `/api/cron/mail/gmail` | `0 1 * * *` | 22:00 | Days in `MAIL_SYNC_DAYS` |
| `/api/cron/macro` | `0 10 * * *` | 07:00 | Every day |

`.vercelignore` keeps `.env*` (except `.env.example`), `examples`, `backups`, PDFs and local tool folders out of the upload.

### Production variables

They go in the Vercel project → Settings → Environment Variables, **only in Production** and marked **Sensitive**, except `PUBLIC_URL`: Vercel does not let you mark a variable that starts with `PUBLIC_` as sensitive, and its value is the public URL of the app anyway. Redeploy after changing any of them.

| Variable | Value |
|---|---|
| `MONGO_URL` | The `mongodb+srv://…` string from Atlas |
| `PUBLIC_URL` | `https://<app>.vercel.app` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The login OAuth client (with the Vercel redirect URI) |
| `SESSION_SECRET`, `OWNER_EMAIL`, `ALLOWED_EMAILS` | As in [Login](#login) |
| `CRON_SECRET` | Random, 32+ characters (`openssl rand -base64 48`) |
| `MAIL_SYNC_DAYS` | `25-5` |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_QUERY` | As in `.env` (optional) |
| `ICLOUD_USER`, `ICLOUD_APP_PASSWORD`, `ICLOUD_SINCE`, `ICLOUD_MAILBOXES` | As in `.env`, with the app password in the variable (optional) |
| `GOOGLE_VISION_API_KEY` | API key restricted to the Cloud Vision API |

### Cutover (El corte)

This is the one-time move from the self-hosted setup on a Mac (launchd services, local Docker MongoDB, Tailscale) to Vercel and Atlas. Between steps 1 and 6 nobody writes to any database.

1. Stop the Mac service and its auto-deploy:
   ```bash
   launchctl bootout gui/$(id -u)/com.ledgerly.auto-deploy
   launchctl bootout gui/$(id -u)/com.ledgerly.server
   ```
2. Back up the local MongoDB, outside the Docker volume:
   ```bash
   docker exec ledgerly-mongo mongodump --db=ledgerly --archive=/tmp/pre-vercel.archive
   docker cp ledgerly-mongo:/tmp/pre-vercel.archive ~/backup-pre-vercel.archive
   ```
3. On the local MongoDB, with `.env` pointing to it and the production `OWNER_EMAIL`: `bun run migrate:owner`.
4. [MongoDB Atlas](https://cloud.mongodb.com): a **Free** cluster in São Paulo (if Free is not offered there, use `us-east-1` and change the region in `vercel.json` to `iad1`). Database Access: a user only for the app, with a long random password and the `readWrite` role on the `ledgerly` database. Network Access: `0.0.0.0/0` (Vercel has no fixed IPs; the credentials and TLS are the protection). Backup: daily snapshot, keeping the last four. Copy the `mongodb+srv://…/ledgerly` string to `ATLAS_URL` in the local `.env` and restore:
   ```bash
   mkdir -p backups
   docker exec ledgerly-mongo mongodump --db=ledgerly --archive=/tmp/para-atlas.archive
   docker cp ledgerly-mongo:/tmp/para-atlas.archive backups/para-atlas.archive
   ATLAS_URL="$(grep -E '^ATLAS_URL=' .env | cut -d= -f2- | tr -d '"')"
   docker run --rm -v "$PWD/backups:/backups" mongo:7 \
     mongorestore --uri="$ATLAS_URL" --archive=/backups/para-atlas.archive --nsInclude='ledgerly.*'
   bun run backup
   ```
   The final `bun run backup` proves that the Atlas backup works.
5. [Vercel](https://vercel.com/new): import the GitHub repo (preset **Other**: the build, the output and the region come from `vercel.json`; Node 22 comes from `engines`). Load the variables above in Production. In the login OAuth client, add the redirect URI `https://<app>.vercel.app/api/auth/google/callback`. In Google Cloud: enable the **Cloud Vision API** (it requires a billing account), create an API key restricted to the Cloud Vision API and a USD 1 budget alert; the key goes in `GOOGLE_VISION_API_KEY`.
6. Merge to `main` → production deploy.
7. Verify:
   1. Owner login on the web and in the iPhone PWA, reinstalled from the new URL (Share → Add to Home Screen); check the migrated data.
   2. Import a statement PDF and an image coupon.
   3. Run «Buscar en iCloud» and «Buscar en Gmail» (search) by hand.
   4. Trigger each cron by hand (below) and check the summary; check that the dot appears on Importar and goes away when you open it.
   5. Login of the other person: they start empty and do not see «Mails».

   If something fails and cannot be fixed right away, go back to the Mac in the meantime (the `.plist` files stay there until step 9): `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.ledgerly.server.plist`. It brings back the version that was published before the cutover, with the local database; anything loaded in Vercel in between does not go back to the Mac. The auto-deploy stays off until the cutover is finished.
8. Add the other person: their address in `ALLOWED_EMAILS` (redeploy) and as a test user in Google.
9. Clean up the Mac:
   ```bash
   rm ~/Library/LaunchAgents/com.ledgerly.auto-deploy.plist ~/Library/LaunchAgents/com.ledgerly.server.plist
   tailscale serve reset
   ```
   The Docker volume stays as an old copy.

### Automatic mail search

Two Vercel crons (`vercel.json`) call `/api/cron/mail/icloud` at 21:00 Argentina time and `/api/cron/mail/gmail` at 22:00, with up to one hour of tolerance (Hobby plan). They run every day, but only search on the days in `MAIL_SYNC_DAYS`, counted in Argentina time; on other days they answer `{"skipped":"fuera de agenda"}` ("out of schedule"). Vercel sends `CRON_SECRET` on every call; without it the route answers 401. They always import into the owner's account. When an automatic run imports something or something fails, a dot appears on the Importar icon; it goes away when you open Importar.

Each run, manual or automatic, checks at most 50 new messages; messages already processed are skipped and failed ones are retried on the next run.

Trigger a cron by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<app>.vercel.app/api/cron/mail/icloud
```

### Daily macro refresh

`/api/cron/macro` runs every day at 07:00 Argentina time, with the same `CRON_SECRET` check. It downloads the macro series (the same as `bun run seed:macro`) and recomputes the value of every user's investments that track an instrument, using daily closing prices. It does not depend on `MAIL_SYNC_DAYS`. The refresh button in the top bar («Actualizar dólar, UVA, tasa e inflación») does the same on demand for the current user, also updates the USD exchange rate of coupons and payslips, and uses live prices.

### Image coupons

In production the OCR is Google Cloud Vision (`GOOGLE_VISION_API_KEY`). It does not read HEIC: the app asks for the image as JPG or PNG. On a Mac, without that variable, it uses the macOS OCR (which does read HEIC). On any other system without the key, image import is not available.

### Upload limit

Web uploads accept files of up to 4 MB (Vercel cuts off requests larger than 4.5 MB). PDFs and images are uploaded one at a time; a trading export can be up to 10 CSV or ZIP files at once. Mail attachments are not subject to this limit.

### Backups

- Atlas keeps a daily snapshot (the last four).
- `bun run backup`: copies the Atlas database to `backups/ledgerly-<YYYY-MM-DD>.archive`. It needs `ATLAS_URL` in `.env` and Docker (it uses the `mongo:7` image).
- `bun run backup:restore-local`: restores the latest file in `backups/` into the local Docker MongoDB (replacing whatever is there), to develop with real data. The `ledgerly-mongo` container must be running.

### Logs

`bunx vercel logs <deployment-url>` or the **Logs** tab of the project in Vercel. `GET /api/health` answers `{"status":"ok"}` without a session.

## Investment summary for Claude Duet (optional)

A job on your Mac publishes a small JSON file, `inversiones-<YYYY-MM-DD>.json`, to a private Google Drive folder from Monday to Friday. A Claude Duet scheduled task reads it and writes a short summary of how your investments did.

It runs outside the app: nothing in `api/`, the server or the client imports it, so if it fails Ledgerly keeps working. It is off until you set `DUET_FOLDER_ID`.

Design: [docs/superpowers/specs/2026-12-22-resumen-inversiones-duet-design.md](docs/superpowers/specs/2026-12-22-resumen-inversiones-duet-design.md) (in Spanish).

**What leaves the app**: for each instrument you hold today, the ticker, its class, the currency it trades in, the date of the price, the change over its last full session, the week and the month, how it is moving today, and the return since you bought it in pesos and dollars, all as percentages. Amounts, quantities, contributions, purchase dates, prices and asset names never go out, and a test checks that the file is the same when every amount is a thousand times larger. For an investment without an instrument only its class goes out (`bonos`, `acciones`, `cripto` or `otra`).

**What it reads**: production, through `ATLAS_URL`. It only runs queries and creates no collections or indexes. For a stricter setup, use an Atlas user with the `read` role on `ledgerly`; `bun run backup` works with it too.

It needs macOS and Claude Code signed in to a claude.ai account with the Google Drive connector.

1. In `.env`: `ATLAS_URL` (the one `bun run backup` uses), `OWNER_EMAIL` (the same as in production) and `DUET_FOLDER_ID` (the last part of the folder's link).
2. `bun run duet:ver` prints the file without publishing it. Check that it holds only what you expect.
3. `bun run duet:publicar` publishes it once.
4. `bun run duet:instalar` schedules it. Run it again after changing `DUET_HORARIOS`, moving the repo or changing the Node version.

If the Mac is asleep at that time the job runs when it wakes up, and does nothing if more than 10 minutes have passed. The log is `~/Library/Logs/ledgerly-duet.log`. `bun run duet:desinstalar` turns it off.

**What it counts**: the summary goes out at 11:30 Argentina time, when the US market opens, and the job publishes ten minutes earlier. At that hour BYMA has been open for less than an hour, so the figures are those of the last full session (`precio.fecha`): on Monday, Friday's. What a price has done today goes apart, in `hoyVa`, and only from 10:50 and if it has traded. Crypto never closes, so its day is the last 24 hours. `precio.viejo` marks a price older than the last session.

While the US is on daylight saving time (March to November) its market opens at 10:30 Argentina time; the summary stays at 11:30.

## Import from iCloud (optional)

Ledgerly can check your iCloud mailbox over IMAP (`imap.mail.me.com`) in **read-only** mode (it does not mark, move or delete anything) and pass the attached PDFs through the same importer as a manual upload. It is meant for the card statements and coupons that arrive in iCloud. Until it is configured, the «iCloud» card in the «Mails» section of Importar says what is missing and the server does not try to connect.

Design: [docs/superpowers/specs/2026-10-05-importacion-icloud-design.md](docs/superpowers/specs/2026-10-05-importacion-icloud-design.md) (in Spanish).

1. [account.apple.com](https://account.apple.com) → Sign-In and Security → **App-Specific Passwords** → generate one named "Ledgerly".
2. In development, store it in the macOS Keychain (in production it goes in `ICLOUD_APP_PASSWORD`, see below; that variable also works locally and takes precedence over the Keychain). The command prompts for the password, so it does not end up in your shell history:
   ```bash
   security add-generic-password -s ledgerly-icloud-imap -a <your-account>@icloud.com -w
   ```
3. In `.env`: `ICLOUD_USER=<your-account>@icloud.com` and, if needed, `ICLOUD_SINCE=YYYY-MM-DD` (how far back to search; without it, the last 90 days) and `ICLOUD_MAILBOXES=INBOX,Another folder`.

   The car plan coupons (certisend) arrive with no attachment, only a link: Ledgerly downloads the PDF from the coupon link, read only from mails sent by the certisend platform (`@enviocertificado.com`) (only `go.certisend.com/coupon/<id>` and its conversion on `html2pdf.certisend.com`; tracking links are never opened). The folder where those mails land must be in `ICLOUD_MAILBOXES`, for example `ICLOUD_MAILBOXES=INBOX,Auto`.

   Screenshots of the mortgage coupon (JPG or PNG) that you mail to yourself are imported too, but only from mails whose sender is `ICLOUD_USER` or `OWNER_EMAIL` (an account without a domain counts as `@icloud.com`). Mails from another alias (`@me.com`, `@mac.com` or a custom domain) are not read.
4. Restart `bun run dev` → Importar → **Buscar en iCloud** (search iCloud).
5. Production: load `ICLOUD_USER`, `ICLOUD_APP_PASSWORD` (the app password) and, if needed, `ICLOUD_SINCE` and `ICLOUD_MAILBOXES` in Vercel, plus `MAIL_SYNC_DAYS=25-5`, and redeploy. The automatic search runs at 21:00 Argentina time (with up to one hour of tolerance), only between the 25th and the 5th (statements arrive twice a month); the range can cross the end of the month. There are no macOS notifications: the dot on Importar tells you when a run imports something or something fails. See [Automatic mail search](#automatic-mail-search).
6. To revoke: delete the app password on account.apple.com, the Keychain item (`security delete-generic-password -s ledgerly-icloud-imap -a <your-account>@icloud.com`), the `ICLOUD_*` lines and the `ICLOUD_*` variables in Vercel.

### If Apple invalidates the password

If Apple invalidates the password (an Apple password change or a revocation), the card shows the error: generate a new one and update it with:

```bash
security add-generic-password -U -s ledgerly-icloud-imap -a <your-account>@icloud.com -w
```

No restart is needed: each run reads the password from the Keychain. If you keep it in `ICLOUD_APP_PASSWORD` in `.env` instead, update it there and restart. In production: update `ICLOUD_APP_PASSWORD` in Vercel and redeploy.

### Payslips by forwarding

To have the iCloud search import payslips too, create a filter in the work mailbox (Gmail) whose sender is the company's payroll address (`<payslip-sender>`), with the action "Forward it to" `<your-account>@icloud.com` (Gmail asks you to confirm the destination address once). The payslips then arrive in iCloud and come in the same way as the statements.

## Import from Gmail (optional)

Ledgerly can search your mailbox for the PDFs you receive by mail (statements, coupons and payslips) and pass them through the same importer as a manual upload. It reads the mail with **read-only** permission and only takes PDF attachments (image coupons and certisend links are only read from iCloud). Without the credentials, the «Gmail» card in the «Mails» section of Importar says what is missing and the server does not try to connect.

Design: [docs/superpowers/specs/2026-10-03-importacion-gmail-design.md](docs/superpowers/specs/2026-10-03-importacion-gmail-design.md) (in Spanish).

1. [Google Cloud Console](https://console.cloud.google.com) → new project "Ledgerly".
2. APIs & Services → Library → **Gmail API** → Enable.
3. Google Auth Platform → **Branding**: name "Ledgerly" and your email as support and contact address. **Audience**: user type **External** (if the mailbox belongs to your own Google Workspace, **Internal**, and skip step 5).
4. **Data Access** → Add or remove scopes → `https://www.googleapis.com/auth/gmail.readonly`.
5. **Audience** → **Publish app** (it becomes "In production"). In "Testing", Google expires the refresh token after 7 days. No verification request is needed: when you authorize, Google shows "Google hasn't verified this app" → Advanced → Go to Ledgerly.
6. **Clients** → Create client → type **Desktop app**, name "Ledgerly". Copy the ID and secret to `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` in `.env`.
7. `bun run gmail:auth` → open the link, choose the account and accept the **read-only** permission. The script listens on a temporary `127.0.0.1` port for Google's redirect, saves `GMAIL_REFRESH_TOKEN` in `.env` and does not print it.
8. Restart `bun run dev` → Importar → **Buscar en Gmail** (search Gmail).
9. (Optional) Narrow the search: try it first in the Gmail search box and set it in quotes, for example `GMAIL_QUERY="from:(statements@bank.example.com OR payslips@employer.example.com) has:attachment filename:pdf newer_than:90d"`.
10. Production: load the `GMAIL_*` variables in Vercel, plus `MAIL_SYNC_DAYS=25-5`, and redeploy. The automatic search runs at 22:00 Argentina time (with up to one hour of tolerance), only from the 25th to the 5th, and shows the dot on Importar, like the iCloud one.
11. To revoke: [myaccount.google.com/connections](https://myaccount.google.com/connections) → Ledgerly → delete all connections, and remove the `GMAIL_*` lines and their variables in Vercel. If the secret leaked, delete the client under **Clients** and create another one.

If Google revokes the token (password change, manual revocation or 6 months without use), the section shows the error: run `bun run gmail:auth` again and restart; in production, copy the new `GMAIL_REFRESH_TOKEN` to the Vercel variable and redeploy.

## Privacy

- Real PDFs (`examples/`) are gitignored; the test fixtures are synthetic. No real financial data is committed.
- The Gmail refresh token gives read access to all of your mail: it lives only in `.env` (gitignored) and in Vercel's Sensitive variables, and it is never logged or sent to the client. Gmail PDFs are processed in memory; no subject, sender or body of any mail is stored.
- The iCloud app password lives in the macOS Keychain (development) or in the Sensitive variable `ICLOUD_APP_PASSWORD` in Vercel (production): the server reads it on every run and never logs it or sends it to the client.
- In production, image coupons are sent to Google Cloud Vision to be read; the server does not log the image.
- The backups in `backups/` contain real data and are gitignored.

## License

Released under the [MIT License](LICENSE).
