# Test report

Updated 17 December 2026, 09:05 (Africa/Cairo). Every line below was run; nothing here is projected.

## Backend (verified)

Command: `cd backend && python -m pytest -q`

```
83 passed
```

Coverage of behaviour, not lines:

* Authentication: login success/failure, unauthenticated access rejected, invalid token rejected.
* RBAC: a `viewer` can read companies but gets 403 on research creation and settings.
* Research pipeline: a full run completes with per-stage statuses, claims and sources; the grounding
  stage is marked `warning` (not `done`) when the simulator is used, so a simulated run can never look
  like a live one.
* Evidence integrity: every claim has statement, type, confidence, retrieval date and validation
  status; verified claims must carry a source URL.
* Source validation: URLs that are not in the provider's grounding metadata are `unverified`;
  `javascript:` URLs are `rejected`; tracking parameters are stripped before comparison.
* Identity disambiguation: confirmed / probable / ambiguous / unresolved cases.
* Knowledge base: chunking, PDF/DOCX/XLSX/PPTX extraction, unsupported type rejection, versioning,
  re-index, semantic retrieval hitting the latest version.
* Knowledge base durability: a re-index refuses to touch a document with no stored text, an empty
  index is reported as needing a re-index rather than as matching the embedder, and re-uploading a
  file whose text was lost restores that same document instead of skipping or duplicating it.
* Report durability: a report whose file the container no longer has is rebuilt from its run and
  still downloads.
* Matching: weights sum to 1.0, scores are bounded 0-100, deterministic, priority thresholds correct,
  every match carries evidence and KB references.
* Enrichment: requires approval, reject path, double-approve returns 409, contacts carry a retention
  date, opt-out and deletion flows.
* Strategy: deterministic composition from stored evidence; drafts always start as `draft`.
* Exports: all four formats generated and reopened in the test (HTML parsed, PDF page count via pypdf,
  XLSX sheets via openpyxl, JSON parsed), plus download endpoint and content checks.
* Secrets: a stored API key is encrypted at rest and never returned by the settings endpoint.
* Integrations: status reports BLOCKED without keys; the test endpoint returns a structured result.
* Dashboard: totals come from stored rows, completion rate computed, empty state flagged.
* Usage and audit: usage events written per provider call; audit log records login, research creation
  and export creation.
* Error recovery: a provider that raises mid-run leaves the run `blocked` with partial results and the
  failing stage marked `failed`.

## Front end (verified)

* Type check: `npx tsc -p tsconfig.check.json` over `src`, no errors.
* Route smoke on a local backend with a fresh database (`uvicorn` on 127.0.0.1:8000, `vite` on 4173):
  signed in, then visited 12 routes in Arabic and the same 12 in English, 24 page loads. Result: no
  page errors, no console errors, no blank pages. Routes: dashboard, new research, history, knowledge
  base, matching, contacts, opportunities, strategist, reports, usage, audit, settings.
* The production build is exercised on every deploy: the container builds the front end and the
  Railway deployment reaches SUCCESS.

## Live integrations (verified where a credential exists)

* Gemini: a stored key answers. The chat model `gemini-3.8-flash` returns text, and the embedder
  `gemini-embedding-001` returns 768-dimension vectors (one probe call). `text-embedding-004` is
  retired: the API answers 404 for it, which is why the embedder setting now points at
  `gemini-embedding-001` with an explicit output size.
* PostgreSQL + pgvector on Railway: the extension, the `vector(768)` column and the ivfflat index are
  created at startup; a query plan over the knowledge base uses `ix_kb_chunks_embedding_vec` with no
  sequential scan, and the same plan holds with sequential scans disabled.
* Exports on the live app: HTML, PDF, XLSX and JSON generate; downloads return HTTP 200 with the real
  bytes, including for reports whose original file the container no longer has (rebuilt from the run).

## Not verified, and why

* Tavily research and SignalHire enrichment: BLOCKED on credentials. No Tavily key and no SignalHire
  key are configured, so no live run has been executed and no contact has been enriched. The code
  paths are covered by tests against fixtures, and the app reports both as BLOCKED.
* The Playwright suite in `e2e/screens.spec.ts` has not been executed here: it starts a real research
  run, which must not happen while the Tavily key is missing, and `@playwright/test` is not installed
  in the build image. The equivalent coverage above was run by hand against a local backend instead.
* Electron packaging and the Windows installer: the installer builds and is published (v1.0.1), but
  the executable has not been run on Windows from this environment.
