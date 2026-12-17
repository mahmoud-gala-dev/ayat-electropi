# Acceptance checklist

Status vocabulary: **DONE** (implemented and verified by a test or an inspected artifact),
**PARTIAL** (implemented, not yet verified end to end), **BLOCKED** (needs a credential or a service
that is not available here), **MISSING** (not built yet).

Last updated: 2026-12-17, after commit `f27ad15` (design refinement of the six workspace screens).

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
| pgvector in production | PARTIAL | migration adds `vector(768)` + ivfflat index; written, not live-verified (no Postgres here) |
| Add / edit / delete / categorize / search / re-index | DONE | `/api/kb/documents` CRUD, `test_kb_document_lifecycle` |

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
| Professional PDF with Arabic support | DONE | ReportLab + Amiri shaping; `%PDF` header and page count asserted |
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

## 12–15. Stack, pipeline, UI, security
| Requirement | Status | Evidence |
| --- | --- | --- |
| React/TS, Tailwind, FastAPI, Postgres/pgvector, Redis worker, Gemini, SignalHire, Recharts, Playwright, Docker Compose | DONE | all wired; front-end build green in CI; Playwright suite runs 9 tests across desktop, tablet and mobile |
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
| Gemini and SignalHire live integration tests | BLOCKED – need keys |
| Lipton / Vezeeta scenarios | PARTIAL – used as simulated research scenarios; identity confirmation needs live search |

## 17. Deliverables
| Item | Status |
| --- | --- |
| Working application code | DONE |
| Database schema and migrations (incl. pgvector) | DONE |
| Architecture documentation | DONE (`docs/ARCHITECTURE.md`) |
| API documentation | PARTIAL – OpenAPI at `/docs` + `docs/API.md` |
| User guide | DONE (`docs/USER-GUIDE.md`) |
| Setup guide | DONE (`README.md`, `docs/DEPLOY-FREE.md`) |
| Environment configuration example | DONE (`backend/.env.example`) |
| Docker configuration | DONE (`docker-compose.yml`, Dockerfiles) |
| Test reports | PARTIAL (`docs/TEST-REPORT.md`) |
| Screenshots of every screen | DONE – `docs/screenshots/` plus the `ayat-screenshots` artifact on every CI run |
| HTML documentation dashboard | DONE (`docs/index.html`) |
| Final acceptance checklist | DONE (this file) |
| Free-tier deploy config (Render + Neon + Pages) | DONE (`render.yaml`, `docs/DEPLOY-FREE.md`, keep-warm workflow) |
| Windows installer pipeline | PARTIAL – the build ran and the release asset `Ayat-ElectroPi-Setup-1.0.0.exe` (85.6 MB) exists on release `v1.0.0`; the download link does not work for anyone signed out while the repository is private. BLOCKED on the owner's choice: make the repo public, or publish the exe to a public host. |
| PWA manifest and offline shell | DONE (vite-plugin-pwa, maskable icons, update prompt; installable build verified in CI) |
| Character art generated from the mockups | DONE (generated with the image model, re-matted alpha, proof sheets in `docs/screenshots/`) |

## 18. Desktop shell, PWA and design
| Requirement | Status | Evidence |
| --- | --- | --- |
| Electron desktop application | DONE | `frontend/electron/main.cjs` + preload with context isolation; the `desktop` CI job boots the real main process under xvfb, loads the built renderer, waits for React to paint and asserts the shell mounted (green on `f27ad15`) |
| Animated startup screen with real progress, skippable | DONE | `frontend/src/components/Splash.tsx` drives steps from real startup work; Skip control; `prefers-reduced-motion` honoured |
| Right-click context menu | DONE | `frontend/src/components/ContextMenu.tsx`; Playwright test `context menu opens on a table row` |
| PWA install and auto-update | DONE | `vite-plugin-pwa`, maskable icons, update prompt; the scene art is in the precache list |
| Responsive layouts down to 390 px | DONE | Playwright runs desktop, tablet and Pixel 7; mobile bottom nav and card tables |
| Design refinement of the six workspace screens to the supplied exports | DONE | Company Research, Knowledge Base, AI Matching, Contacts, Reports and Settings share the page hero, filter chips, count badges and agent rail in Arabic and English; captures in `docs/screenshots/` and `/downloads/six-final` |
| Gemini and SignalHire live calls | BLOCKED – the owner enters the key in Settings, presses Save key, then Test connection |
| Working Windows download link | BLOCKED – see the installer row above |
