# SmogWise AI

Hyperlocal air quality intelligence, personalized low-emission daily routine optimization, indoor air quality guidance, explainable environmental impact calculation, and privacy-preserving Community Action Hub for families.

---

## Architecture Overview

- **Backend (`backend/`)**: Python 3.12 + FastAPI + SQLAlchemy + Alembic (SQLite)
  - Deterministic environmental calculations (`app/domain/aqi.py`, `app/domain/factors.py`, `app/domain/impact.py`, `app/domain/optimizer.py`, `app/domain/home_advice.py`)
  - Explicit **Offline Demo Mode** (`APP_MODE=demo`, default) with deterministic fixture data — works without external API keys
  - Optional **Live Mode** (`APP_MODE=live`) integrating Open-Meteo Geocoding & Air Quality APIs and Google Gemini (strictly for natural-language personalization/explanation of verified calculations, never fabricating numerical results)
  - Privacy-first anonymous sessions (`HttpOnly` cookie + CSRF token + origin checks + rate limiting) and Community Action Hub with expiring invite codes, idempotent action logging, shared-trip deduplication, and `k >= 5` contributor privacy suppression
- **Frontend (`frontend/`)**: Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4
  - 8 routes: `/` (Overview), `/dashboard` (Air Dashboard), `/routine` (My Routine), `/home` (Healthy Home), `/impact` (Impact Lab), `/community` (Community Hub), `/assistant` (AI Assistant), `/settings` (Settings)
  - Bilingual UI: English (`en`) and Hindi (`hi`)
  - WCAG 2.2 AA-oriented implementation: skip-to-content link, keyboard-accessible dialogs/drawers, table/chart view toggle, high-contrast status indicators, mobile-responsive layout

---

## Quick Start (Offline Demo Mode)

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
$env:PYTHONPATH = "."
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Verify backend health:
```powershell
curl http://127.0.0.1:8000/api/v1/health
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Live Provider Setup (Optional)

To run with live Open-Meteo air quality data and Gemini explanations, set the following environment variables in `backend/.env`:

```env
APP_MODE=live
GEMINI_API_KEY=<your-gemini-api-key>
```

If `GEMINI_API_KEY` is omitted or the provider is unavailable, SmogWise AI automatically falls back to verified rule-based safety templates (`mode: rule_based`).

---

## Verification & Test Commands

### Backend

```powershell
cd backend
.\.venv\Scripts\pytest --cov=app --cov-report=term-missing -q
.\.venv\Scripts\ruff check app tests
.\.venv\Scripts\mypy app
.\.venv\Scripts\bandit -r app
```

### Frontend

```powershell
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
npx playwright test --project=chromium
```

*(Note: Playwright E2E and axe accessibility tests expect the backend server running at `http://127.0.0.1:8000`.)*

---

## Demo Walkthrough

1. Open `http://localhost:3000` (New Delhi is pre-selected for Delhi residents) and click **New Delhi — Delhi, India** or **Air Dashboard** (`/dashboard`).
2. Review the **Air Dashboard** (`/dashboard`) showing US AQI, PM2.5/PM10, hourly table/chart toggle, cleaner air windows, and severe smog advisories.
3. Open **My Routine** (`/routine`), save a household profile (e.g., child or respiratory sensitivity, budget band), add daily activities, and generate a low-emission routine plan.
4. Explore **Healthy Home** (`/home`) for cost-filtered indoor air guidance and **Impact Lab** (`/impact`) to adjust transport assumptions deterministically.
5. Visit **Community Hub** (`/community`) to create/join a neighborhood community, publish a challenge, enroll, log an action, and observe privacy suppression (`k < 5` contributors).
6. Switch between **English** and **हिन्दी (Hindi)** in the navigation bar or **Settings** (`/settings`).

---

## Known Limitations

- City-scale air quality data is modelled (Open-Meteo CAMS / deterministic New Delhi demo fixtures), not a street-level regulatory station measurement.
- SmogWise AI provides general environmental guidance only and is not a substitute for medical diagnosis or emergency care.
- Community collective impact aggregates are suppressed when fewer than 5 unique contributors have logged actions in a challenge.
- See [docs/SECURITY.md](docs/SECURITY.md) for the threat model, cookie/CSRF/CSP controls, and residual risks, and [docs/EVALUATION_REPORT.md](docs/EVALUATION_REPORT.md) for verified test and scan results.
