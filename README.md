# CompWorld — Competitive Multiplayer MCQ Quiz Arena

A responsive, competitive-exam MCQ quiz platform built for **SSC, UPSC, Banking, Railways, Defence, State PSCs**, and group revision with friends.

## Key Features
- **20 Main Topic Blocks & 63 Focused Sub-Blocks** (with **9,600+ unique, curated MCQs** and explanations across Polity, History, Geography, Economy, Computer Basics, Science, Aptitude, Water Bodies, Mountains, States & Capitals, Sports & Awards, Space & Astronomy, Art & Culture, Literature, Global Organizations, English, Environment & Ecology, Defence & Security, Static GK, and Mixed / Various).
- **Ludo King-Style Private Rooms:** Click **Create Room** for a 6-digit private code, share via **WhatsApp / Copy Link / Code**, toggle **Ready** badges, send quick emoji reactions, edit quiz rules inside the lobby, and hold **exclusive creator Start control**.
- **Overall Quiz Timer & Competitive Scoring:** Server-anchored overall countdown timer, warning beep toggle under 60s, base marks, exam-style negative marking (`0`, `-0.25`, `-0.33`, `-0.50`), speed bonus, live friend progress strip, keyboard shortcuts (`A–D` / `1–4`, `←`/`→`), and auto-submit on expiry.
- **Zero-Repeat Engine:** Solo quizzes persist seen IDs per topic in `localStorage`; multiplayer rooms track used IDs across rematches.
- **Test History & Progress Tracker (`/history`):** KPI overview, SVG trend chart (Accuracy % & Total Score), topic-by-topic improvement badges (`↑ Improved` / `↓ Dropped`), global Top Scores card, and **CSV scorecard export**.
- **My Mistakes & Bookmarks (`/mistakes`):** Wrong answers auto-save and tricky questions can be starred on the results sheet for targeted revision.
- **Dark Mode & Installable PWA:** Mobile-friendly home-screen install support (`manifest.json`) and Open Graph preview tags for WhatsApp/Telegram links.
- **Hidden Admin Panel (`/admin`):** Topic/Question CRUD, JSON import/export, Open Trivia DB fetch, and optional Gemini/OpenAI generator (always protect with `ADMIN_PIN` in production!).

## Quick Start (Local)

```powershell
# 1. Install all dependencies
npm install
npm run install:all

# 2. (Optional) Configure environment
Copy-Item server\.env.example server\.env

# 3. Run backend (4000) + frontend (5173)
npm run dev
```

## Production Build & Single-Port Server

```powershell
npm run build
npm run start
```

Serves both the built React SPA and backend API + Socket.IO from `http://localhost:4000`.

## Cloud Deployment (24/7)

### Railway (`railway.json` included)
1. Push this repo to GitHub.
2. In Railway, click **New Project → Deploy from GitHub repo**.
3. Add env vars: `CLIENT_ORIGIN=*` and **`ADMIN_PIN=<your-secret-pin>`**.
4. *(Recommended)* Attach a **Railway Volume** mounted at `/app/server/data` so Test History and Admin edits persist across redeploys.
5. Click **Settings → Networking → Generate Domain**.

### Render (`render.yaml` included)
1. Push this repo to GitHub.
2. In Render, click **New → Blueprint** and select this repo.
3. Set `ADMIN_PIN` (and optional `GEMINI_API_KEY` / `OPENAI_API_KEY`) and deploy.

## Environment Variables (`server/.env`)
| Variable | Purpose |
| :--- | :--- |
| `PORT` | Server port (default `4000`) |
| `CLIENT_ORIGIN` | Allowed CORS origins (comma-separated, or `*`) |
| `ADMIN_PIN` | **Strongly recommended in production** — locks `/admin` & write APIs |
| `GEMINI_API_KEY` | Optional: enables Gemini AI question generation in `/admin` |
| `OPENAI_API_KEY` | Optional: enables OpenAI question generation in `/admin` |
