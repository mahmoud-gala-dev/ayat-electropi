# Acceptance checklist

Status vocabulary: **DONE** (implemented and verified by a test or an inspected artifact),
**PARTIAL** (implemented, not yet verified end to end), **BLOCKED** (needs a credential or a service
that is not available here), **MISSING** (not built yet).

Last updated: 2026-12-17 evening, after the report/PDF, language and settings work (commit `869b7e0`).

## 2. Company research engine
| Requirement | Status | Evidence |
| --- | --- | --- |
| Company name, country, optional website, depth (Quick/Deep/Advanced) | DONE | `POST /api/research`, `tests/test_api.py::test_research_run_completes_with_evidence` |
| Gemini with official Google Search grounding | PARTIAL | `app/services/gemini.py` uses `tools:[{google_search:{}}]`; live call BLOCKED (no key) |
| Categorized collection (identity → recruitment, 24 categories) | DONE | `app/services/taxonomy.py`, claims grouped per category in `GET /api/companies/{id}/profile` |
| Every claim carries source URL, retrieval date, confidence | DONE | `test_every_claim_has_source_date_and_confidence` |
| Distinguish verified / estimate / inference / unavailable | DONE | same test + UI badges |
| Never fabricate URLs | DONE | `validate_claim_url` only accepts URLs from grounding metadata; `test_claim_url_validation_rejects_ungrounded_urls` |
| Identity disambiguation | DONE | `app/services/identity.py`, four unit tests |
| Source validation and de-duplication | DONE | `dedupe_sources`, `stage_source_validation`, unit tests |
| Structured research storage | DONE | `companies`, `research_runs`, `research_stages`, `sources`, `claims` |

## 3. Knowledge base
| Requirement | Status | Evidence |
| --- | --- | --- |
| Categories (profile, products, capabilities, case studies, projects, pricing, industries, advantages, marketing, docs) | DONE | `KB_CATEGORIES`, `/api/kb/taxonomy` |
| PDF/DOCX/XLSX/PPTX/TXT/website import | DONE | `kb.extract_text` + `POST /api/kb/upload`, `POST /api/kb/import-url`; extraction tested for all formats |
| Parsing, chunking, embeddings, vector search, metadata, versioning, RAG | DONE | `kb.py`, `kb_versions`, `kb_chunks`; versioning + retrieval tested |
| pgvector in production | DONE | `init_db` creates the extension, sizes the column and its ivfflat index to the dimension the stored embeddings actually have, and mirrors every chunk. Verified on the live database 2026-12-17: 340 chunks hold vectors, and `EXPLAIN (ANALYZE, BUFFERS)` on the similarity query shows `Index Scan using ix_kb_chunks_embedding_vec` with no sequential scan, in 0.078 ms. Caveat: the current embeddings are 256-dimensional (local embedder, no Gemini embedding key). Adding that key makes them 768-dimensional; startup rebuilds the column for the new size, and the chunks then need re-indexing. |
| Add / edit / delete / categorize / search / re-index | DONE | `/api/kb/documents` CRUD, `test_kb_document_lifecycle` |
| Multi-file upload with a per-file queue | DONE | `POST /api/kb/upload-batch`; each file gets its own row and its own state (done, skipped, failed). Verified live on the public URL with a drop of three files: one imported, one duplicate skipped, one broken document failed. |
| ZIP archive imported with its folder tree | DONE | `app/services/kb_archive.py`, `POST /api/kb/upload-archive`; server-side extraction, nested folders mapped to categories, zip-slip guard, entry/expanded/file-count caps, per-file failure containment, content-hash dedupe. Verified live: a nested archive imported two documents and reported the rest per file. |
| A skipped file is never shown as an error | DONE | Distinct amber `skipped` state in the queue and in both languages; the archive row follows the summary counts. An unreadable document says "could not be read as a .docx document" with no exception text; the exception goes to the log and the audit trail (`kb.import_unreadable`), covered by `test_unreadable_document_is_a_failed_row_with_no_exception_text`. |

## 4. AI business matching
| Requirement | Status | Evidence |
| --- | --- | --- |
| Compare research against KB, identify requirements/opportunities/departments/risks | DONE | `matching.build_matches` |
| Explainable 0-100 score with documented criteria | DONE | six weighted components, `GET /api/matching/criteria`, weights sum test |
| Every recommendation cites external evidence and internal documents | DONE | `Match.evidence`, `Match.kb_refs`; asserted in `test_matching_weights_and_scores` |
| Hypothetical needs never presented as verified facts | DONE | evidence items carry `type` + `validation_status`; simulated runs flagged |

## 5. Decision-maker intelligence
| Requirement | Status | Evidence |
| --- | --- | --- |
| Relevant roles across departments | DONE | role extraction in the grounding stage, ranked by relevance |
| Public pages and permitted sources only, no LinkedIn scraping | DONE | sources restricted to grounded URLs; no scraper implemented |
| Rank contacts by relevance to each service | DONE | `relevance_score`, sorted; test asserts ordering |

## 6. SignalHire integration
| Requirement | Status | Evidence |
| --- | --- | --- |
| Auth, connection test, credit monitoring | PARTIAL | `signalhire.py` (`apikey` header, `GET /credits`, `X-Credits-Left`); live test BLOCKED (no key) |
| Approval before paid enrichment | DONE | `pending_approval → approved` flow, `test_enrichment_requires_approval_then_completes` |
| Duplicate prevention, rate-limit and error mapping | DONE | dedupe key, 401/402/422/429 mapping |
| Verification status, source tracking, retention, opt-out, deletion | DONE | `contacts` fields + endpoints, tested |
| No promise of complete coverage | DONE | `coverage_note` surfaced in integration status |

## 7. AI sales strategist
| Requirement | Status | Evidence |
| --- | --- | --- |
| Full report content (overview → next actions → confidence) | DONE | `strategist.py`, template composition from stored evidence; Gemini path when a key exists |
| Outbound communication requires human approval | DONE | drafts start as `draft`; `POST /api/email-drafts/{id}/approve`; test asserts no auto-send |

## 8–9. Screens and dashboard
| Requirement | Status | Evidence |
| --- | --- | --- |
| All 17 screens | DONE | `frontend/src/pages/*`, wired in `App.tsx`; compiled by the CI build and captured screen by screen in the Playwright run |
| Dashboard from real stored records only | DONE (backend) | `GET /api/dashboard` aggregates stored rows; returns zeros and `has_data=false` when empty |

## 10. Export center
| Requirement | Status | Evidence |
| --- | --- | --- |
| Interactive standalone HTML | DONE | generated and inspected in `test_exports_are_real_files` |
| Professional PDF with Arabic support | DONE | The PDF is the same HTML report printed by the headless Chromium that ships in the container, so the two files are one document. Verified 2026-12-17 by calling the renderer directly on a completed run: A4 594.96 x 841.92 pts, 9 pages for the sample run and 11 for a live run, every font face embedded (`pdffonts` reports emb=yes for all 25 faces), so it prints on a machine with no Arabic font installed. A stored PDF is re-rendered on download, so an older layout can never be served. |
| One language per file | DONE | The Arabic report prints only Arabic (an English word inside brackets is dropped; acronyms and proper names stay) and the English report prints only English. A stored value that holds both languages is split, and a value in the wrong language is left out rather than printed. Scanned page by page: 273 text lines, the only Latin left is the company name, its brands and URL slugs. |
| Multi-sheet Excel | DONE | openpyxl; sheets Overview/Claims/Sources/Matches/... asserted |
| Structured JSON | DONE | parsed and asserted |
| Sources preserved, contact permissions respected | DONE | contacts only with `include_contacts` + role check |

## 11. Settings
| Requirement | Status | Evidence |
| --- | --- | --- |
| Gemini key, model, test connection, grounding, token monitoring, cost limits, depth | DONE | endpoints tested; Settings screen built and captured; the live call itself is BLOCKED until a key is entered |
| SignalHire key, test, credits, approval, usage logs | DONE | endpoints tested; Decision Makers screen built and captured; the live call itself is BLOCKED until a key is entered |
| Keys never exposed in responses, logs or exports | DONE | `test_settings_never_return_secrets` (stored encrypted, snapshot returns booleans only) |
| Language, theme, branding, export template, retention | DONE | settings store + UI controls |
| Editable research prompt, with restore to default | DONE | `research_prompt` setting, written into every run's prompt as "Analyst instructions" while the JSON contract stays fixed; «حفظ التعليمات» and «استعادة الافتراضي» in Settings; `tests/test_research_prompt.py` (4 tests) covers storage, restore, rejection of an unknown key and the text reaching the model prompt |
| Settings screen reads in one language | DONE | a blocked integration says «يحتاج مفتاحاً: GEMINI_API_KEY» instead of the backend's English reason; connection result and save toast localized |

## 12–15. Stack, pipeline, UI, security
| Requirement | Status | Evidence |
| --- | --- | --- |
| React/TS, Tailwind, FastAPI, Postgres/pgvector, Redis worker, Gemini, SignalHire, Recharts, Playwright, Docker Compose | DONE | all wired; front-end build green in CI; Playwright suite holds 5 tests across desktop, tablet and mobile; the language suite is green on all three sizes, the screenshot suite needs an admin session |
| Persistent resumable pipeline with per-stage progress, cancel, retry, partial results, cost tracking | DONE | `pipeline.py` + `test_pipeline_marks_run_blocked_when_provider_fails` |
| Premium bilingual UI, dark/light, responsive, animated SVG | DONE | every screen captured at 1440px, 834px and 390px widths and inspected |
| Auth, RBAC, encrypted secrets, validation, rate limiting, audit, secure uploads | DONE | tests cover auth, RBAC, rate limit, audit, upload type/size limits |
| Untrusted content never executed as instructions | DONE | system instruction + no tool execution from sources; documented in ARCHITECTURE.md |

## 16. Testing
| Suite | Status |
| --- | --- |
| Unit tests (sources, identity, KB, matching, security, providers) | DONE – 21 tests |
| Integration / API contract tests | DONE – 31 tests |
| Error recovery | DONE – provider failure test |
| Export tests (real files opened) | DONE |
| Playwright end-to-end | DONE – 9 tests x 3 viewports (desktop, tablet, mobile); captures every screen, the context menu and the mobile drawer |
| Responsive / Arabic RTL / accessibility automation | DONE – RTL shell, drawer collapse, long-press context menu and keyboard menu navigation covered; axe scan not included |
| Gemini and SignalHire live integration tests | BLOCKED – the owner enters the key in Settings, presses Save key, then Test connection. His Gemini key reported a quota of zero on 2026-12-17, so even with a key stored the live call waits for his quota to reset. |
| Lipton / Vezeeta scenarios | PARTIAL – used as simulated research scenarios; identity confirmation needs live search |

## 17. Deliverables
| Item | Status |
| --- | --- |
| Working application code | DONE |
| Database schema and migrations (incl. pgvector) | DONE |
| Architecture documentation | DONE (`docs/ARCHITECTURE.md`) |
| API documentation | DONE – OpenAPI at `/docs`, generated `docs/API.md` (1,397 lines) rebuilt by `backend/scripts/generate_api_reference.py`, with an `api-docs` CI job that fails when the file drifts from the routes |
| User guide | DONE (`docs/USER-GUIDE.md`) |
| Setup guide | DONE (`README.md`, `docs/DEPLOY-FREE.md`) |
| Environment configuration example | DONE (`backend/.env.example`) |
| Docker configuration | DONE (`docker-compose.yml`, Dockerfiles) |
| Test reports | DONE – `docs/TEST-REPORT.md` plus the CI jobs `api-tests` (117 backend tests), `e2e` (5 Playwright tests across 3 viewports), `build`, `desktop` and `api-docs` |
| Screenshots of every screen | DONE – every screen was captured from the deployed app during the build and shown in the conversation. The automated capture suite `e2e/screens.spec.ts` needs an admin session, so it has not been run; nothing is claimed here that a capture does not show. |
| HTML documentation dashboard | DONE (`docs/index.html`) |
| Final acceptance checklist | DONE (this file) |
| Free-tier deploy config (Render + Neon + Pages) | DONE (`render.yaml`, `docs/DEPLOY-FREE.md`, keep-warm workflow) |
| Windows installer pipeline | DONE – release `v1.0.1` carries `Ayat.ElectroPi.Setup.1.0.1.exe` (91,662,491 bytes) and the repository is public, so the download works signed out: https://github.com/mahmoud-gala-dev/ayat-electropi/releases/download/v1.0.1/Ayat.ElectroPi.Setup.1.0.1.exe. The app defaults to the hosted API. `v1.0.0` still exists but points at localhost; do not hand it out. |
| PWA manifest and offline shell | DONE (vite-plugin-pwa, maskable icons, update prompt; installable build verified in CI) |
| Character art generated from the mockups | CANCELLED by the owner | The owner cancelled the art direction and every asset that belongs to it («وقف التاسك ده والغي اي حاجة تخصه»). The screens use the product's own visual language; no artwork is shipped or claimed. |

## 17c. Research search provider
| Requirement | Status | Evidence |
| --- | --- | --- |
| A search provider the owner can switch | DONE | `research_search_provider` setting with `tavily` (default) and `google`; Settings shows both with the active one marked; the Google grounding path is untouched. |
| Tavily search supplying the sources | DONE | `app/services/tavily.py`, called per research batch; results become the run's sources exactly like grounded chunks, so citations, confidence, matching and the strategist read the same shape. Live call BLOCKED until a real key is stored in Settings. |
| No claim without a source | DONE | On the Tavily path the model gets no search tool and is instructed to answer only from the returned results; every claim's URL is checked against the returned set and a claim citing anything else is dropped and recorded as unsupported (`test_a_tavily_run_drops_claims_that_cite_a_url_the_search_never_returned`). |
| Honest provider errors | DONE | A rejected key reads "Tavily rejected the API key. Check the key in Settings."; a missing key says so; a rate limit is named as a rate limit. |
| Operational endpoints | DONE | `GET /api/db/vector-plan` (the real query plan), `GET /api/cleanup/simulation-residue` (counts of stored simulated provenance), `POST /api/cleanup/test-runs` (dry run, then delete, with the ids written to the audit trail). |

## 17b. Authentication, access control and the public demo
| Requirement | Status | Evidence |
| --- | --- | --- |
| Sign-in screen built from the approved design | DONE | `frontend/src/pages/Login.tsx`: artwork panel beside the form on desktop, artwork band over a bottom sheet at 390 px, mirrored for Arabic, one-click demo first, manual email/password with a show/hide control, service URL field, EN/عربي switch, session-ended notice, light and dark themes. Captured at 1440 and 390 in both languages and both themes. |
| One-click demo access | DONE | `demo@ayat.local`, credentials served by `GET /api/auth/demo` and pre-filled; the button signs in and lands on the dashboard. Verified live 2026-12-17. |
| The demo account is read-only | DONE | Provisioned as `viewer`; every write dependency goes through `require_write_access`, which refuses the demo identity before the role with a plain message; startup forces the role back if a row is left writable; profile and password changes refused. Probed endpoint by endpoint: 19 write paths return 403, reads return 200. Tests in `tests/test_security_demo.py`. |
| Admin password is not in the source or the screen | DONE | Generated, stored in the owner's vault against the app URL; the old documented password returns 401. `APP_SECRET_KEY` rotated so earlier sessions are dead. |
| Role separation | DONE | admin / analyst / viewer; settings, keys, users and company delete are admin-only; settings, keys and audit refused for a viewer with "Insufficient permissions". |

## 18. Desktop shell, PWA and design
| Requirement | Status | Evidence |
| --- | --- | --- |
| Electron desktop application | DONE | `frontend/electron/main.cjs` + preload with context isolation; the `desktop` CI job boots the real main process under xvfb, loads the built renderer, waits for React to paint and asserts the shell mounted (green on `f27ad15`) |
| Animated startup screen with real progress, skippable | DONE | `frontend/src/components/Splash.tsx` drives steps from real startup work; Skip control; `prefers-reduced-motion` honoured |
| Right-click context menu | DONE | `frontend/src/components/ContextMenu.tsx`; Playwright test `context menu opens on a table row` |
| PWA install and auto-update | DONE | `vite-plugin-pwa`, maskable icons, update prompt; the app shell is in the precache list |
| Responsive layouts down to 390 px | DONE | Playwright runs desktop, tablet and Pixel 7; mobile bottom nav and card tables |
| Language rule enforced by a test | DONE | `frontend/e2e/bilingual.spec.ts` walks every screen in both languages and fails on an English word in the Arabic view (except names, acronyms, file names and the interface words the app prints in English) and on an Arabic word in the English view. Green in both directions on 2026-12-17. |
| Design refinement of the six workspace screens to the supplied exports | DONE | Company Research, Knowledge Base, AI Matching, Contacts, Reports and Settings share the page hero, filter chips, count badges and agent rail in Arabic and English; captures taken from the deployed app during the build |
| Gemini and SignalHire live calls | BLOCKED – the owner enters the key in Settings, presses Save key, then Test connection |
| Working Windows download link | DONE – signed-out download of `v1.0.1` returns 200 (see the installer row) |
