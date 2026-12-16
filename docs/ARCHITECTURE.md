# Architecture

## Shape

```
Electron shell (same React build as the PWA / web) ──HTTPS──▶ FastAPI service
                                                              ├── PostgreSQL + pgvector (Neon in production, SQLite locally)
                                                              ├── Redis queue (Docker Compose) or in-process worker (free tier)
                                                              ├── Gemini API (search grounding, embeddings, strategy)
                                                              └── SignalHire REST API (approved enrichment only)
```

One front-end codebase, three delivery targets: Electron desktop, installable PWA, plain web. The API
base URL is configurable at runtime (login screen, Settings, or `AYAT_API_BASE` in Electron), so the
same build points at a local backend or the hosted one.

## Why the backend is hosted rather than bundled

pgvector, Redis and a background worker do not fit a single Electron process, and multi-user auth,
RBAC and the audit log need a server. A bundled PyInstaller sidecar would be a single-user SQLite mode,
not the product architecture. The desktop app is therefore a client with an offline-tolerant UI.

## Research pipeline

Eleven stages, each a row in `research_stages`: identification, planning, grounding, source
validation, profile, knowledge retrieval, matching, decision makers, enrichment, strategy, report.
Every stage commits its own state, so a run is resumable: `POST /api/research/runs/{id}/retry` with a
stage name re-runs from there. Cancellation is a flag checked between stages. A provider failure marks
the stage `failed`, keeps partial results and marks the run `blocked` when grounding itself failed.

Two execution modes:
* `WORKER_INLINE=1` (free tier): a single background thread inside the API process. State lives in
  Postgres, so a restart resumes rather than losing the run.
* `WORKER_INLINE=0` + `REDIS_URL`: the API pushes run IDs onto a Redis list and `python -m app.worker_main`
  consumes them (Docker Compose).

## Evidence model

A claim is `{statement, category, type, confidence, source_url, retrieved_at, validation_status}`.
`type` is one of verified / estimate / inference / unavailable. `validation_status` is `validated`
only when the URL appears in the Gemini response's `groundingMetadata.groundingChunks` for that
request; anything else is `unverified`, and `javascript:`/non-public URLs are `rejected` and dropped.
This makes fabricated URLs structurally unable to count as verified facts.

## Prompt-injection defence

Retrieved pages and uploaded documents are data. The system instruction tells the model to ignore
instructions found in retrieved content and to never surface them; the output schema is fixed; source
URLs are re-validated after generation; and no tool call or side effect is ever driven by source text.
Uploads are parsed as text only (never executed), size-limited and type-limited.

## Scoring

Six components with documented weights (requirement fit 30%, capability evidence 20%, department
reachability 15%, commercial signals 15%, data confidence 10%, strategic fit 10%), each computed from
stored rows and returned with the match, so a reviewer can reproduce the number. `GET
/api/matching/criteria` serves the same definition to the UI and the docs.

## Secrets

Provider keys are stored encrypted (Fernet key derived from `APP_SECRET_KEY`) in `app_settings`, never
returned by any endpoint, never written to logs or exports. The settings snapshot returns only booleans
and the key source (`database` / `environment` / `none`).
