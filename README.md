# Kamunati

*Watch what is yours to watch.*

Kamunati is a Netflix-style sequential torrent streaming platform. Administrators host a personalized video library powered by torrents or magnet URIs on the backend, while viewers receive a standard HTTP MP4/WebM stream directly in the browser.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS, Framer Motion, Zustand, SWR
- **Backend:** Fastify 4, `torrent-stream` (sequential downloading), FFmpeg (`ffmpeg-static` / `fluent-ffmpeg`)
- **Telegram Bot:** `node-telegram-bot-api` (`telegram/bot.ts`)
- **Database:** SQLite via Prisma ORM 5 (local dev); PostgreSQL/Redis services defined in `docker-compose.yml`
- **Testing:** Vitest 5 & React Testing Library

## Local Development

### 1. Install dependencies & configure environment

```bash
npm install
cp .env.example .env
```

Fill in the required values in `.env` (including database URL, auth secret, TMDB key, and Telegram bot settings as needed).

### 2. Setup database

```bash
npx prisma db push
npx prisma generate
```

### 3. Run the app

```bash
# Run Fastify engine, Next.js UI, and Telegram bot concurrently
npm run dev
```

Or run individual services:

```bash
npm run dev:ui       # Next.js UI (port 3000)
npm run dev:engine   # Fastify streaming engine (port 3001)
npm run telegram-bot # Telegram bot integration
```

### Docker Compose

`docker-compose.yml` defines Postgres, Redis, backend (`apps/backend`), and frontend (`apps/frontend`) services:

```bash
docker-compose up --build
```

## Useful Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start engine, UI, and Telegram bot concurrently |
| `npm run build` | Build Fastify engine (`dist/`) and Next.js UI |
| `npm start` | Start built engine, UI, and Telegram bot |
| `npm test` | Run Vitest unit/component test suite |
| `npm run clean:cache` | Clean inactive torrent streaming cache (`scripts/maintenance/clean-cache.ts`) |
| `node scripts/verify/verify-threeui.mjs` | Verify vendored ThreeUI files against `docs/specs/threeui-manifest.json` |
| `npm run ralph` | Run Ralph automation helper (`scripts/ralph/ralph.js`) |

> Note: `data/torrents/` is used as a local runtime cache for parsed `.torrent` files and is intentionally gitignored so cached torrent metadata is not uploaded to GitHub.

## Repository Structure

```text
Kamunati/
├── apps/                  # Dockerfiles & service wrappers (backend, frontend)
├── design_assets/         # Source art, fonts (outfit, source-code-pro, archives), intro & player prototypes
├── docs/
│   ├── archive/           # Historical binary docs & migration artifacts
│   ├── guides/            # Operator guides, PROGRESS, FORKS, admin master context
│   ├── plans/             # Workstream & feature implementation plans
│   ├── prompts/           # Master prompts & update packs
│   ├── reports/           # Project reports, audits, and admin baselines
│   └── specs/             # Design specs & threeui-manifest.json
├── prisma/                # Prisma schema, migrations, and seed script
├── public/                # Static web assets (fonts, logos, uploads)
├── scripts/
│   ├── capture/           # Browser screenshot capture utilities
│   ├── maintenance/       # Cache cleanup, migration, and repair scripts
│   ├── patches/           # One-off codemod/patch scripts
│   ├── ralph/             # Ralph automation scripts and templates
│   └── verify/            # Feature, playback, and ThreeUI verification scripts
├── src/                   # Next.js app, UI components, Fastify engine, routes, services, vendored ThreeUI
└── telegram/              # Telegram bot entrypoint, security helpers, and tests
```

## Documentation Index

- **Guides:** [Admin Guide](docs/guides/ADMIN_GUIDE.md) · [Progress](docs/guides/PROGRESS.md) · [ThreeUI Forks](docs/guides/FORKS.md) · [Admin Master Context](docs/guides/admin-master-context.md) · [Antigravity Guide](docs/guides/ANTIGRAVITY_STEP_BY_STEP_GUIDE.md)
- **Specs:** [ThreeUI Manifest](docs/specs/threeui-manifest.json) · [TMDB Matcher](docs/specs/2026-11-10-tmdb-matcher-design.md) · [Torrent Swarm Optimization](docs/specs/2026-11-10-torrent-swarm-optimization-design.md) · [Audience Reviews](docs/specs/2026-11-11-youtube-style-audience-reviews-design.md) · [Reel Bots Spec](docs/specs/reel-bots-antigravity-spec.md)
- **Plans:** [TMDB Matcher Plan](docs/plans/2026-11-11-tmdb-matcher.md) · [Torrent Swarm Plan](docs/plans/2026-11-10-torrent-swarm-optimization.md) · Workstreams [E](docs/plans/workstream-e-plan.md) / [F](docs/plans/workstream-f-plan.md) / [G](docs/plans/workstream-g-plan.md) / [H](docs/plans/workstream-h-plan.md)
- **Reports:** [Project Report (2026-10-10)](docs/reports/PROJECT-REPORT-2026-10-10.md) · [Comprehensive Report](docs/reports/Kamunati_Project_Report.md) · [ThreeUI Reality Check](docs/reports/threeui-reality-check.md) · [Halo Migration Reports](docs/reports/halo-migration/) · [Admin Baseline](docs/reports/admin-baseline/)
- **Prompts & Archive:** [`docs/prompts/`](docs/prompts/) · [`docs/archive/`](docs/archive/)

## Production Deployment Checklist

- [ ] Configure `DATABASE_URL` with persistent storage (or PostgreSQL via `docker-compose.yml`).
- [ ] Set `NEXTAUTH_SECRET` to a strong random 32+ character string.
- [ ] Set `NEXTAUTH_URL` to your production domain.
- [ ] Review `.env.example` and configure Telegram authorization (`ADMIN_TELEGRAM_ID` / allowed chat IDs).
- [ ] Ensure your host has adequate bandwidth and storage limits for streaming cache.
- [ ] Review [docs/guides/ADMIN_GUIDE.md](docs/guides/ADMIN_GUIDE.md) before publishing content.

## Legal Policy (Strictly Enforced)

Kamunati is built exclusively for hosting content the operator has the right to distribute (own works, public domain, Creative Commons). The admin dashboard requires a rights-basis attestation before any torrent can be published.
