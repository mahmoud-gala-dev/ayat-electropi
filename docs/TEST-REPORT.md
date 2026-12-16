# Test report

## Backend (verified)

Command: `cd backend && python -m pytest -q`

```
52 passed in 5.21s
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

## Not yet verified (tracked in ACCEPTANCE.md)

* Front-end type check, production build and Playwright end-to-end suite: the npm install did not
  complete inside this build environment's per-command time limit, so the TypeScript has not been
  compiled yet. This is the first task of the next run.
* Gemini and SignalHire live calls: BLOCKED until a key is entered in Settings.
* PostgreSQL + pgvector path: written and migrated, but no Postgres server is available here; Docker
  Compose or Neon is where it gets verified.
* Electron packaging and the Windows installer workflow: written, not yet executed.
