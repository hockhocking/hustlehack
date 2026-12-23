# HustleHack

Productivity, habit, and focus-sprint tracker built for students and early-career builders in the **juicedUP / HustleHack / ejesse.com** ecosystem.

## Architecture

- `packages/shared`: Shared Zod schemas and timezone-safe streak, grace-day, heatmap, and weekly analytics engine.
- `apps/api`: Node.js + TypeScript + Express REST API (`/api/v1/*`) with dual-mode persistence:
  - **PostgreSQL** (`db/schema.sql`) when `DATABASE_URL` is configured.
  - **Seeded local JSON mode** out of the box when `DATABASE_URL` is omitted.
- `apps/web`: Mobile-first React + TypeScript + Vite PWA with Vanilla CSS design tokens, light/dark theme, native `<dialog>` modals, resilient Focus Sprint timer, 91-day consistency heatmap, and downloadable Build-in-Public PNG share cards.

## Quick Start

```bash
pnpm install
pnpm dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:4000/health`

### Optional: PostgreSQL via Docker Compose

```bash
docker compose up -d
export DATABASE_URL="postgresql://hustlehack:hustlehack_dev_password@localhost:5432/hustlehack"
pnpm dev
```

## Quality Gates

```bash
pnpm test
pnpm typecheck
pnpm build
```
