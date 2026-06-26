# Flight Price Tracker

Track flight routes, monitor prices, and get email or push alerts when fares drop.

## Project layout

```
FlightPriceTracker/
├── frontend/          # Vite + Tailwind + Capacitor web app
│   ├── src/
│   ├── public/
│   └── scripts/       # Android build helpers
├── backend/           # FastAPI API, scheduler, notifications
├── scripts/           # Repo maintenance scripts
├── Dockerfile         # Production image (frontend + backend)
└── railway.toml
```

## Local development

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Copy `.env.example` to `.env` at the repo root and adjust settings.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` to `http://localhost:8000`.

### Android (optional)

```bash
cd frontend
npx cap add android   # first time only
npm run cap:sync
npm run cap:open
```

## Production build

```bash
cd frontend && npm run build
```

The Docker image builds the frontend and serves `frontend/dist` from the FastAPI app.

## Smoke tests

From `backend/`:

```bash
python tests/smoke_test_api.py
python tests/smoke_test_scheduler.py
```

## Security

- **Secrets**: Copy `.env.example` to `.env` at the repo root. Never commit `.env` or API keys. Flight search keys (`RAPIDAPI_KEY`, `SERPAPI_KEY`) stay server-side only.
- **Frontend**: `VITE_*` vars are build-time only; the app calls `/api` through the backend proxy (no third-party keys in the client).
- **Production**: Set `APP_ENV=production`, a strong `JWT_SECRET`, and explicit `CORS_ORIGINS` (comma-separated app URLs — not `*`).
- **Rate limits**: Auth, search, refresh, and booking routes are rate-limited per IP (see `.env.example`).
- **Rotate keys** if this repo was ever public with real credentials committed.
