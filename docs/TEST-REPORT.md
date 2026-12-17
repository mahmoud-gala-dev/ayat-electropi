# Test report

Updated 17 December 2026, 23:10 (Africa/Cairo). Every line below was run; nothing here is projected.

## Backend (verified)

Command: `cd backend && python -m pytest -q`

```
117 passed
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
* Research prompt: the setting stores an edited prompt, restores the shipped default, rejects an
  unknown setting key, and the text reaches the model prompt (`tests/test_research_prompt.py`).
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
* The screenshot suite in `e2e/screens.spec.ts` has not been executed here: it signs in as the admin
  and starts a real research run. The language suite `e2e/bilingual.spec.ts` **has** been executed
  against the deployed app (built with `VITE_API_BASE` and a demo session): both tests pass, the
  Arabic view with no English word and the English view with no Arabic word.
* Electron packaging and the Windows installer: the installer builds and is published (v1.0.1), but
  the executable has not been run on Windows from this environment.

## Added since the previous snapshot (all verified live)

* **Search chain.** Google grounding first, Tavily as the automatic fallback. The fallback now covers
  any failure of the Google step, not only a refusal: an unreadable answer, an answer cut off at the
  token limit, an empty answer, or an answer that came back with no sources. A model quota or auth
  failure is deliberately excluded, because the Tavily path asks the same model to write the answer.
  Live evidence: the chain test reports `google.ok` with `chunks: 0` (grounding answers, cites
  nothing), the run records `google_unusable` and continues on Tavily in the same run.
* **Model grounding experiment.** One question that needs a live search, asked of the twelve text
  models the key offers: `gemini-4-argon` returned 2 source URLs; every other model returned 0;
  `gemini-flash-lite-latest` did not answer. One model of twelve can back a claim with a URL on this
  key, and the default research model is not it.
* **Reading the model's answer.** Prose around the object, a fenced block, a trailing comma, a list
  instead of an object and an answer cut off before its last brace are all recovered. One repair
  retry with more output budget comes first; only an answer with no usable object fails the stage.
* **Thinking budget.** A thinking model spends part of its output budget before it writes anything,
  which is what cut grounded answers off. The client asks for the smallest budget the key accepts and
  reports which spelling it took.
* **Embeddings.** `gemini-embedding-001` at 768 dimensions, read from Settings, with the code default
  matching. The whole knowledge base was re-embedded: 53 documents, 316 chunks, 0 failures, every
  chunk stamped with the model, and 200 chunks that the local hasher had made were replaced.
  `/api/kb/search` returns `ranked_by` and `embedder`, so "pgvector answered" is checkable: live
  answer `ranked_by: pgvector`, `embedder: gemini`.
* **pgvector mirror.** The mirror used to write vectors onto whichever chunk ids happened to be
  newest. It now writes each vector onto the chunk it was made for.
* **Knowledge search survival.** A failed vector query rolls its transaction back before the portable
  ranking runs. Before this, Postgres aborted the transaction, the next statement failed, and a run
  stalled in `knowledge_retrieval` with nothing recorded.
* **Bilingual content.** Every generated sentence exists in Arabic and English: claims, the strategist
  report and its drafts (one row per language), the matching rationale, and every stage detail line.
  The Arabic is written as Arabic, not the English line relabelled. Exports produce the language the
  reader picked: the Arabic HTML export is RTL with the same claims and sources.
* **Run page.** A thick progress bar with the percentage inside, stage segments, the run status in the
  reader's language, and a live line with the current stage, its elapsed time, the source and claim
  counts and the last thing that happened. A stopped run names the stage it stopped at and why.
* **Stalled runs.** A run whose worker died with the process is marked blocked on boot and on read,
  so the history list and the detail page agree.
* **History cleanup.** `POST /api/cleanup/test-runs` with `scope: "blocked_only"` removed 20 blocked
  and failed runs and kept all 12 completed ones, simulated demos included. Knowledge base unchanged
  afterwards: 53 documents, 316 chunks.

## Known limits, stated plainly

* Google Search grounding answers but cites nothing through the default model on this key, so the
  working search engine here is Tavily. The app says so on the run page instead of hiding it.
* SignalHire paid enrichment is BLOCKED until an explicit approval; the stage is skipped with that
  reason, not failed.
* The Electron installer is built in CI and has not been run on a Windows machine here.
* The Playwright suite in `e2e/` starts a real research run and was not executed in this pass.
* Stage details that embed a provider error keep the provider's own English words, deliberately.
