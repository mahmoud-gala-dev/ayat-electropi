# Ayat ElectroPi — آيات إلكتروبي

**From Company Intelligence to Sales Opportunities.**

An evidence-based B2B company research and sales intelligence platform: enter a company name, a
country and an optional website, and get a sourced company profile, an explainable opportunity
score against ElectroPi's knowledge base, decision-maker roles, a sales strategy with drafts, and
exports (HTML / PDF / XLSX / JSON).

## Repository layout

```
backend/    FastAPI service, research pipeline, knowledge base, exports, tests
frontend/   React + TypeScript desktop UI (Electron shell) and PWA build
docs/       Architecture, API, user guide, setup, test reports, acceptance checklist
e2e/        Playwright end-to-end tests and screenshots
```

## Quick start (backend, local)

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

* API docs: http://localhost:8000/docs
* Default admin: `admin@ayat.local` / `AyatAdmin!2026` (change immediately)
* SQLite is used by default so the app runs with no external services.

## Full stack with PostgreSQL + pgvector + Redis

```bash
cp .env.example .env 2>/dev/null || true
docker compose up --build
```

* API: http://localhost:8000
* Web build: http://localhost:8080

## Tests

```bash
cd backend && python -m pytest -q          # 52 backend tests
cd .. && npm --prefix frontend run test:e2e  # Playwright end-to-end + screenshots
```

## Provider keys

Gemini (with Google Search grounding) and SignalHire keys are entered in **Settings** inside the
app and stored encrypted server-side. Without keys the app runs with clearly-labelled simulated
providers so the workflow can be exercised; live verification is reported as **BLOCKED** until a
key is supplied. Contact coverage is never guaranteed.

See `docs/ACCEPTANCE.md` for the requirement-by-requirement status.
