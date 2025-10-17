# GroLeadAI Server

This is the backend server for GroLeadAI, built with Express.js and TypeScript, providing API endpoints for lead management, AI scoring, template suggestions, analytics, and WhatsApp integration.

## Project Structure

```
server/
├── ai.ts             # AI scoring and template suggestion logic (Gemini)
├── index.ts          # Server entry point
├── routes.ts         # API route definitions
├── mongo.ts          # MongoDB client configuration
├── vite.ts           # Vite dev server integration
└── whatsapp.ts       # WhatsApp (UltraMsg) service
```

## Key Features
- AI Lead Scoring (Google Gemini)
- AI Message Template Suggestion (Gemini)
- WhatsApp Messaging (UltraMsg)
- MongoDB persistence (leads, users, templates, scoring results)
- Session-based authentication + email OTP verification
- Analytics endpoints

## Technology Stack
- Express.js (TypeScript)
- MongoDB (Atlas or self-hosted)
- Google Gemini API (AI)
- Nodemailer (OTP & reset)
- UltraMsg (WhatsApp)

## API Endpoints

### Auth
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET  /api/auth/me`
- `POST /api/auth/request-otp`
- `POST /api/auth/verify-otp`
- `POST /api/auth/request-password-reset`
- `POST /api/auth/reset-password`

### Leads
- `GET    /api/leads`                (requires verified session)
- `POST   /api/leads`                (requires verified session)
- `PATCH  /api/leads/:id`            (requires verified session)
- `DELETE /api/leads/:id`            (requires verified session)

### AI
- `POST /api/ai/score-leads-batch`   (requires verified session)
- `POST /api/ai/suggest-template`    (requires verified session)

### WhatsApp
- `POST /api/whatsapp/send`          (requires verified session)
- `POST /api/whatsapp/template`      (requires verified session)
- `GET  /api/whatsapp/status/:messageId` (requires verified session)

### Analytics
- `GET /api/analytics?user_id=public` (requires verified session)

## Environment Variables
Create a `.env` in project root:
```
MONGODB_URI=your_mongodb_connection_string
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
WHATSAPP_API_URL=https://api.ultramsg.com/<instance_id>/
WHATSAPP_API_TOKEN=your_whatsapp_token
SESSION_SECRET=your_session_secret
# Optional SMTP for OTP/Reset
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
SMTP_FROM=your_email@gmail.com
```

## Running Locally
```bash
npm install
npm run dev
```
- API on http://localhost:5000
- Vite dev server proxies `/api/*`

## Notes
- Protected routes use session + `requireVerified` (email must be verified)
- `/api/leads` merges AI scoring from `ai_scoring_results` with raw leads
- Errors are sanitized to avoid leaking secrets
