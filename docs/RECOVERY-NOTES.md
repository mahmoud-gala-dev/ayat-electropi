# Recovery notes for the Railway projects removed on Dec 16, 2026

Both projects lived in the Railway account "Mahkama Egypt" and were removed to free the free-plan
resource slot for the `ayat-electropi` project. Nothing here is needed to run Ayat ElectroPi; this is
the record needed to bring either service back.

## devproof

- What it was: a QA / review product deployed as a single Node service, uploaded from a local folder
  rather than built from a repository.
- Source: https://github.com/mahmoud-gala-dev/devproof (public). Default branch `main`, last push
  2026-12-10T00:25Z. The deployment branch was `deploy/railway-all-in-one`; 13 branches exist,
  including the `feat/tour-studio-*` line.
- Runtime shape: one service, one volume `devproof-volume` (500 MB) mounted at `/app/data`, port from
  `PUBLIC_PORT`. No custom domain; the service URL was
  https://devproof-production-97e88eb2.up.railway.app
- Environment variables that existed (names only; the secret values were not recorded anywhere):
  `NODE_ENV`, `PUBLIC_PORT`, `PUBLIC_API_URL`, `COOKIE_SECURE`, `LOG_LEVEL`, `DATABASE_URL`
  (scheme `pglite`, an embedded Postgres whose files live on the volume), `STORAGE_DRIVER=local`,
  `QUEUE_DRIVER=local`, `ARTIFACT_ROOT=/app/data/artifacts`, `SEED_OWNER_EMAIL`,
  `SEED_OWNER_PASSWORD`, plus the Railway-provided `RAILWAY_*` values.
- To rebuild: create a project, add a service from `deploy/railway-all-in-one`, mount a volume at
  `/app/data`, set the variables above (choose a new owner email and password), deploy. The database
  starts empty; the owner account is re-seeded on first boot from `SEED_OWNER_EMAIL` /
  `SEED_OWNER_PASSWORD`.
- Data that was on the volume (database and uploaded artifacts) was confirmed disposable by the
  owner before deletion and is not recoverable.

## forgejo

- What it was: a self-hosted Forgejo git server, one service, one volume, registration closed. It
  held no repository data of its own that is not mirrored elsewhere; the mirror was empty.
- Image: `codeberg.org/forgejo/forgejo:17`
- To rebuild:
  1. Create a project and a service from that image.
  2. Mount a volume at `/data`.
  3. Set `FORGEJO__database__DB_TYPE=sqlite3`, `FORGEJO__security__INSTALL_LOCK=true`,
     `FORGEJO__service__DISABLE_REGISTRATION=true`, `FORGEJO__server__ROOT_URL=https://<public domain>/`.
  4. Expose the service on port `3000` and generate a public domain.
  5. Create the admin account from a shell in the service:
     `forgejo admin user create --admin --username <name> --email <email> --password <password> --must-change-password=false`
