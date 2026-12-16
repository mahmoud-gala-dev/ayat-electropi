# Railway deployment for a one-week demo (free plan only)

Goal: one small API service plus one Postgres with pgvector, no separate worker, everything inside the
free credit, and a documented way to stop it between demos.

**Never enable the Hobby plan and never add a card.** The free plan is the only target here.

## Shape

| Piece | What | Notes |
| --- | --- | --- |
| `ayat-electropi` service | this repo, Dockerfile `backend/Dockerfile` | serves `/api/*` and the built front end at `/app/` |
| `Postgres` service | Railway Postgres (pgvector template if offered, otherwise plain Postgres) | the migration creates the extension when it can, and falls back to portable cosine ranking when it cannot |
| Worker | none | `WORKER_INLINE=1`: the pipeline runs as an in-process background task, every stage persisted in Postgres, so a restart resumes instead of losing the run |

That is two services. Redis stays out of the free shape.

## Steps

1. In the Railway project that already holds the Forgejo project, **New → Deploy from GitHub repo** and pick
   `mahmoud-gala-dev/ayat-electropi`. `railway.json` sets the Dockerfile, start command and health check.
2. **New → Database → PostgreSQL** (pick the `pgvector` template when it is offered).
3. On the API service, set these variables:
   * `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (Railway reference variable). If the driver prefix is
     `postgresql://`, change it to `postgresql+psycopg://`.
   * `APP_SECRET_KEY` = a long random string.
   * `WORKER_INLINE` = `1`
   * `REDIS_URL` = empty
   * `ALLOW_SIMULATED_PROVIDERS` = `1`
   * `SEED_ADMIN_EMAIL` = `admin@ayat.local`
   * `SEED_ADMIN_PASSWORD` = a password you choose
   * `FRONTEND_DIST` = `/app/frontend_dist`
   * `DATA_DIR` = `/tmp/ayat-data`
   * `CORS_ORIGINS` = the Railway public domain of the service
4. Build the front end into the image: in `backend/Dockerfile` the build step is optional on the free plan
   because Node is not in the image. Two supported options:
   * **Recommended:** deploy the front end separately (Cloudflare Pages / Vercel free) and skip `FRONTEND_DIST`.
   * Single service: build `frontend` locally (`npm ci && npm run build`) and commit nothing; instead add a
     multi-stage Dockerfile that copies `dist` to `/app/frontend_dist` (documented in `docs/DEPLOY-FREE.md`).
5. Open the service URL, sign in with the seeded admin, then enter the Gemini and SignalHire keys in
   Settings and press **Test connection**. Until then the app runs in clearly-labelled simulated mode.

## Staying inside the free credit

* Free plan: 5 USD of usage per month, 30-day trial with higher limits and a one-time 5 USD grant.
* Stop the demo when it is not needed: `railway down` (or Service → Settings → **Remove deployment** /
  the project pause switch). Stopping removes the container and the meter stops; the database keeps the
  data. `railway up` brings it back.
* Keep one replica. Do not add a Redis service, a worker service or a second environment.
* Keep `research` runs at Quick depth during demos: Deep and Advanced multiply Gemini tokens.

## What I need from you to push this

1. Confirmation that I may deploy to the Railway account that already holds the Forgejo project, and which
   project/workspace to use (new project `ayat-electropi` suggested).
2. The Railway account token already saved in the vault (`Railway API token`) is the Forgejo one; confirm it
   still has access to create a project and a Postgres service. If it was scoped to Forgejo only, a fresh
   token via a vault link is the cleanest path.
3. The Gemini and SignalHire keys stay his to enter inside the app; nothing to send me.

Render + Neon stays in the repo as the fallback: `render.yaml`, `docs/DEPLOY-FREE.md`, keep-warm workflow.
Switching is minutes because both use the same image and the same `DATABASE_URL` contract.
