# GroLeadAI Client

This is the frontend application for GroLeadAI, built with React, TypeScript, and Vite.

## Project Structure
```
client/
├── src/
│   ├── components/     # UI + feature components
│   ├── hooks/          # Custom React hooks
│   ├── lib/            # Utilities
│   ├── pages/          # Page components (dashboard, auth, etc.)
│   ├── App.tsx         # App shell + routing
│   ├── main.tsx        # Entry
│   └── index.css       # Styles
└── index.html
```

## Key Features
- Authentication (session-based)
- Dashboard with AI stats
- Lead management & scoring views
- Engage page (lead selection + message composer)
- Message templates (CRUD)
- AI template suggestions

## Tech
- React + TypeScript + Vite
- React Query
- Tailwind + Radix UI + shadcn/ui
- Recharts (charts)
- REST API via `/api/*`

## Getting Started
1) Install
```bash
npm install
```

2) Run
```bash
npm run dev
```
The client runs on http://localhost:5173 and proxies API calls to http://localhost:5000.

## Usage Flow
1) Open `/auth`
   - Sign up or log in
   - If prompted, request OTP and verify email
   - Once verified, you’ll be redirected to `/dashboard`

2) Add leads (Dashboard → Add Leads)
   - Upload CSV or add manually

3) Score leads (Score Leads tab)
   - Select leads and run AI batch scoring
   - Scores and insights will appear inline

4) Engage leads (Engage Leads tab)
   - Select one or more leads
   - Click "Suggest with AI" to generate a message
   - Personalize and send via WhatsApp

5) Manage templates (Settings → Message Templates)
   - Create/update/delete templates
   - Use AI to suggest content

## Notes
- Client doesn’t require its own env vars in Mongo mode; it uses `/api/*` endpoints.
- Protected endpoints require a verified session; ensure you’re logged in and email-verified.

## Scripts
- `npm run dev` – start dev server
- `npm run build` – build for production
- `npm run preview` – preview dist
- `npm run lint` – lint
- `npm run type-check` – TS type check
