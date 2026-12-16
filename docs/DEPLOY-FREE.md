# Free deployment guide (no paid resources)

Three free accounts, nothing to pay:

| Piece | Service | Free plan notes |
| --- | --- | --- |
| API + research pipeline | Render (web service, Docker) | 750 instance hours/month, sleeps when idle |
| Database | Neon (Postgres) | permanent free plan, pgvector available |
| Front end | Cloudflare Pages or Vercel | static hosting of the same build the desktop app uses |

## 1. Neon database

1. Create a project at neon.tech (no card required).
2. Copy the **pooled** connection string.
3. Convert it to the SQLAlchemy driver form:
   `postgresql+psycopg://USER:PASSWORD@HOST/DBNAME?sslmode=require`
4. pgvector: the migrations run `CREATE EXTENSION IF NOT EXISTS vector` (see
   `backend/migrations/versions/b1c2d3e4f5a6_pgvector_embeddings.py`). If your Neon role cannot create
   extensions, run that statement once in the Neon SQL editor.

## 2. Render API

1. New → Web Service → connect this repository.
2. Render reads `render.yaml`: Docker runtime, free plan, health check `/api/health`.
3. Set the two secret environment variables:
   * `DATABASE_URL` – the Neon string from step 1.
   * `SEED_ADMIN_PASSWORD` – a strong password you choose (default account `admin@ayat.local`).
4. Deploy. The container runs `alembic upgrade head` before starting `uvicorn`.
5. Free plan has no background worker, so `WORKER_INLINE=1` makes the research pipeline run inside the
   API process. Every stage writes to Postgres, so a restart resumes from the last completed stage
   instead of losing the run. The Redis worker stays available for Docker Compose (`WORKER_INLINE=0`).

## 3. Front end

Cloudflare Pages: build command `npm run build`, output directory `dist`, root `frontend`.
`frontend/public/_redirects` keeps client-side routing working.
Vercel: import the `frontend` folder; `vercel.json` already sets the rewrite.

After the first deploy, add the Pages/Vercel domain to `CORS_ORIGINS` on Render.

## 4. Keep-warm ping

`.github/workflows/keep-warm.yml` calls `/api/health` every 10 minutes. Add a repository variable
`AYAT_API_URL` with the Render URL to enable it. Note: Render's free allowance is 750 hours/month, and
a 24/7 ping uses all of it; keep the ping on only while a demo window is active.

## 5. Desktop build

`.github/workflows/windows-release.yml` builds the Windows installer on every `v*` tag (or manually)
and attaches the `.exe` to the GitHub release. The desktop app talks to the same API; set the API URL
in Settings or on the login screen.

## 6. Keys

Gemini and SignalHire keys are entered in the app (Settings → test connection) and stored encrypted
with `APP_SECRET_KEY`. Until a key is entered the integrations report **BLOCKED** and the pipeline uses
the clearly-labelled simulator.
