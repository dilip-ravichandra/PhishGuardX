# PhishGuardX

AI-powered enterprise email phishing detection platform - web dashboard, trained
detection model, live threat intelligence, awareness training and a browser extension.

Architecture and requirements documentation lives in [`docs/`](./docs).

## Features

| Area | What it does |
|---|---|
| **Analysis Center** | Scan emails (paste or `.eml`), URLs, domains, **QR codes** (decoded in-browser) and **attachments** (static analysis: real file type, disguised executables, macros, HTML login forms, hashes). |
| **Detection model** | TF-IDF + Logistic Regression trained on 17,519 real emails, blended 70/30 with a rule engine. Held-out test: **99.0% accuracy, F1 0.987, ROC-AUC 0.9996**. Explainable "AI signal" indicators. |
| **Technical analysis** | SPF/DKIM/DMARC from `Authentication-Results`, live sender-domain SPF/DMARC records, display-name spoofing, look-alike sender domains, threat-intel check of every link. |
| **Threat Intelligence** | Live DNS, RDAP domain age, typosquatting / brand impersonation, high-abuse TLDs, shorteners, IP hosts. Optional VirusTotal + AbuseIPDB when API keys are set. Lookup history. |
| **AI Assistant** | Chat that analyses pasted emails, checks links/domains, summarises your stats and answers security questions. Conversations persist. |
| **Phishing Simulator** | Awareness-training quiz with realistic sample emails (fictional organisations), red-flag explanations, levels and progress charts. |
| **Reports** | 7/30/90-day trends, risk distribution, top indicators, riskiest sender domains, model metrics; **PDF and CSV export**; per-scan PDF reports. |
| **Settings** | Profile, password change (revokes other sessions), alert threshold & preferences, clear history, delete account. |
| **Dashboard** | Animated security score, live charts, recent threats, high-risk alert bell, global search, extension status, AI quick-ask. |
| **Browser extension** | Gmail & Outlook web scan button + auto-scan, right-click link/text checks, popup with stats - see [`extension/README.md`](./extension/README.md). |

## Repository layout

```
frontend/        React + Vite + TypeScript SPA (Tailwind, framer-motion, Recharts)
backend/         Node.js + Express + TypeScript API (MongoDB)
ai-service/      Python + FastAPI inference service (scikit-learn model)
extension/       Chrome / Edge extension (Manifest V3)
shared/          Cross-service TypeScript types
docs/            Architecture & requirements documentation
```

## Running locally

Requires **Node.js 22+**, **Python 3.11-3.13** (3.14 is too new for the pinned pydantic), and **MongoDB**.

**1. MongoDB** (Docker is easiest)
```bash
docker run -d --name phishguardx-mongo -p 27017:27017 mongo:7
```

**2. Backend** - http://localhost:4000
```bash
cd backend
cp .env.example .env
# REQUIRED: fill in JWT_ACCESS_SECRET and JWT_REFRESH_SECRET, e.g. run twice:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Optional: VIRUSTOTAL_API_KEY / ABUSEIPDB_API_KEY enable extra reputation sources
npm install
npm run dev
```

**3. AI service** - http://localhost:8000
```bash
cd ai-service
cp .env.example .env
py -3.12 -m venv .venv            # Windows (use python3.12 on macOS/Linux)
.venv/Scripts/python -m pip install -r requirements.txt pandas
# Train the model once (~2 min on a laptop CPU). Download the public dataset first:
curl -L -o training/data/raw/Phishing_Email.csv \
  https://huggingface.co/datasets/zefang-liu/phishing-email-dataset/resolve/main/Phishing_Email.csv
.venv/Scripts/python -I training/train_sklearn.py --csv training/data/raw/Phishing_Email.csv --out model_artifacts
.venv/Scripts/python -m uvicorn app.main:app --port 8000
```
Without a trained model the service falls back to the rule-based classifier automatically.
The Python service is optional for the backend: with `AI_MODE=auto` (default) the backend runs the
identical trained model in-process (`backend/model/phishguard-model.json.gz`) whenever the service is down.

**4. Frontend** - http://localhost:5173
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

**5. Browser extension** - `chrome://extensions` → Developer mode → **Load unpacked** → select `extension/`.

## Deploying (Vercel + MongoDB Atlas)

The web app and API deploy together as **one Vercel project** (`vercel.json`): the React build is
served statically and `api/index.ts` runs the Express API as a serverless function on the same
origin, so the httpOnly refresh cookie is first-party and sessions survive reloads. The trained model
runs inside the function (`AI_MODE=embedded`) - verified identical to the Python model on 1,752
held-out emails - so no Python server is needed in production.

1. **Database** - create a free MongoDB Atlas cluster, a database user, and allow network access from
   `0.0.0.0/0` (Vercel uses dynamic IPs). Copy the connection string.
2. **Vercel** - *Add New Project* → import this GitHub repo (root directory: repository root; the
   build settings come from `vercel.json`).
3. **Environment variables** (Production):

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | your Atlas connection string (with a database name, e.g. `/phishguardx`) |
   | `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | two different random 64-char hex strings |
   | `NODE_ENV` | `production` |
   | `AI_MODE` | `embedded` |
   | `CORS_ORIGIN` | your site URL, e.g. `https://phishguardx.vercel.app` |

4. Deploy. Every push to `main` redeploys automatically.

Limits on Vercel: request bodies are capped at 4.5 MB (large `.eml`/attachment uploads), and
rate-limit counters are per serverless instance.

**Browser extension with the live site:** popup → *Server settings* → API URL
`https://<your-site>/api/v1`, web app URL `https://<your-site>` → Save (Chrome asks for permission).

## Verifying the setup

- Backend health: `curl http://localhost:4000/api/v1/health`
- AI service + model metrics: `curl http://localhost:8000/api/v1/model-info`
- Frontend: open http://localhost:5173, register, and scan an email.

## Tests

```bash
npm run test:backend      # 83 Jest tests (auth, middleware, parsing, scoring, threat intel, attachments, model parity)
cd frontend && npm run build && npm run lint
```

**End-to-end result:** 100 held-out real emails (50 phishing / 50 legitimate, never seen in
training) submitted through the live API → **99/100 correct, 0 false positives**, ~107 ms per scan.
