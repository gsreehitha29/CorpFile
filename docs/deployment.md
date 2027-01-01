# CorpFile Deployment Guide (Vercel Frontend → Render Backend)

CorpFile deploys as two decoupled components reading the committed, validated M1–M4 JSON outputs (no database required):

- **Frontend (M6):** Static React 19 + Vite bundle (`dist/`) on **Vercel**.
- **Backend (M5):** Compiled read-only Node.js HTTP API (`dist-server/api/server.js`) on **Render**.

---

## 1. Backend Deployment — Render

Use the included [`render.yaml`](../render.yaml) blueprint (or configure the same values manually in the Render dashboard):

| Setting | Value |
|---|---|
| Runtime | Node (`NODE_VERSION=22.15.0` or any Node `>=22` LTS) |
| Root Directory | `.` (repository root — required so `DataAccessService` resolves `src/data/processed/*.json` and `reports/data-quality-report.json`) |
| Build Command | `npm ci --include=dev && npm run build:api` |
| Start Command | `npm run start:api` (`node dist-server/api/server.js` — does **not** require `tsx`) |
| Health Check Path | `/api/v1/health` |

### Required Backend Environment Variables

| Variable | Local Default | Production (Render) |
|---|---|---|
| `HOST` | `127.0.0.1` | `0.0.0.0` (configured in `render.yaml`) |
| `PORT` | `3001` | Injected automatically by Render |
| `CORS_ORIGIN` | Localhost ports `5173` and `3000` | Exact deployed Vercel origin (e.g. `https://<your-app>.vercel.app`, no trailing slash). Comma-separate multiple origins. Explicitly setting `CORS_ORIGIN` replaces localhost defaults. |

> **Note:** Render free-tier web services sleep after inactivity; the first request after idle may take several seconds to wake up.

---

## 2. Frontend Deployment — Vercel

| Setting | Value |
|---|---|
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |

### Required Frontend Environment Variable (Build-Time)

| Variable | Local Default | Production (Vercel) |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1` (uses Vite dev proxy) | `https://<your-render-service>.onrender.com/api/v1` |

Because `VITE_API_BASE_URL` is embedded at build time, redeploy Vercel after changing it.

### Why No `vercel.json` Is Required

The dashboard uses hash-based routing (`#/overview`, `#/financial`, `#/risk`, etc. in `src/frontend/App.tsx`), so refreshing any route always requests `/` on Vercel without requiring SPA rewrite rules. Connecting directly to Render via `VITE_API_BASE_URL` avoids proxy routing conflicts.

---

## 3. Deployment Sequence

1. Deploy the **Render** backend first (leave `CORS_ORIGIN` empty initially if the Vercel URL is not yet known).
2. Confirm `https://<your-render-service>.onrender.com/api/v1/health` returns HTTP `200`.
3. Deploy the **Vercel** frontend with `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`.
4. Set `CORS_ORIGIN=https://<your-vercel-app>.vercel.app` on **Render** and trigger a redeploy/restart.
5. Verify the dashboard loads live data on `/#/overview` and `/#/health`.

---

## 4. Known Minor Limitations

- `src/api/docs/openapi.ts` still lists `http://127.0.0.1:3001` as the server URL inside `/api/docs/openapi.json` (informational only; does not affect API execution).
- Render deployment assumes the server runs from the repository root where the committed M1–M4 JSON files live.
