# 9-Week Recomp Challenge — Duo Tracker

A sleek, minimalist, mobile-first web app for two partners to track daily habits, weigh-ins, and meals over a 9-week fitness & body recomposition challenge — with **live Supabase Realtime sync**, **free GitHub Pages hosting**, and a **Supabase Edge Function** webhook for automated **Apple Health (iOS Shortcuts)** & **Google Health (Android)** syncing.

## Stack (100% Free Tier)
- **Hosting:** GitHub Pages (auto-deploys from `main` via `.github/workflows/deploy.yml`)
- **Database & Realtime:** Supabase Postgres + Realtime Broadcast (header-scoped RLS with shared secret code — no login required)
- **Automated Health Sync:** Supabase Edge Function (`health-sync`)
- **Frontend:** Vanilla ES modules + Vite + responsive SVG progress graph

## Local Development
```bash
npm install
npm run dev
```

## Automated Health Webhook (`health-sync`)
POST JSON to:
`https://sfaxuuqryjihsijfxmdf.supabase.co/functions/v1/health-sync`

Example payload:
```json
{
  "code": "YOUR_SHARED_CODE",
  "player": "p1",
  "date": "2027-01-01",
  "weight": 82.4,
  "steps": 9450,
  "workout": "Strength A",
  "source": "apple_health"
}
```
Both single-entry objects and `{ "code": "...", "player": "p1", "entries": [...] }` bulk arrays are supported.
