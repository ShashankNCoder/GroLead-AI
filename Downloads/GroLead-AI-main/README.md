# GroLeadAI

A full-stack web application built with React, Express, and TypeScript for managing and automating business communications.

## 📖 Overview

### What is Gromo?
Gromo is a fintech distribution platform that enables individuals to earn by selling financial products like insurance, loans, and investment plans—without needing to be financial experts. Think of it as a "Shopify for financial agents."

Gromo empowers agents (called "advisors") with tools to:
- Discover and compare financial products
- Share and recommend offerings to customers
- Track earnings and performance
- Learn and upskill with training resources

### What is GroLead AI?
GroLead AI is an intelligent lead-management system that uses AI to score, analyze, and recommend actions for each lead—making follow-ups smarter and faster.

## 🎯 Problem & Solution

### Challenges Faced by Advisors
- Hundreds of unstructured leads
- Uncertainty over whom to follow up with first
- Lack of personalization in outreach
- Wasted time on low-quality leads

### How GroLead AI Solves These Issues
- Automatically scoring leads
- Providing clear reasons for each score
- Suggesting personalized follow-up actions
- Highlighting risks and conversion probabilities

## ✨ Key Features

### Lead Scoring & Analysis
- Instant AI Scoring (0-100)
- Priority Labels: "High", "Medium", "Low", or "Very Low"
- Clear Explanation of Scores
- Conversion Probability Prediction
- Best Contact Time Prediction

### Smart Communication
- AI Suggested Message Templates (WhatsApp)
- Bulk personalized messaging
- Template management (CRUD)
- WhatsApp integration via UltraMsg

### Lead Insights
- Enriched lead data
- Inferred demographics
- Behavior tags

## 🛠️ Technical Stack

### Frontend
- React 18, TypeScript, Vite
- Tailwind CSS, Radix UI, shadcn/ui
- React Query, Wouter, Framer Motion

### Backend
- Express.js (TypeScript)
- MongoDB (Atlas or self-hosted)
- Google Gemini API (AI scoring + template suggestions)
- Session-based auth with OTP email verification (Nodemailer)
- WhatsApp messaging via UltraMsg API

## 🚀 Getting Started

### Prerequisites
- Node.js (LTS recommended)
- npm or yarn
- MongoDB Atlas (or MongoDB instance)
- Google Gemini API key
- UltraMsg WhatsApp API credentials

### Installation

1) Clone and install
```bash
git clone <repository-url>
cd GroLead-AI-main
npm install
```

2) Create `.env` in the project root
```env
# === Google Gemini AI API ===
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_MS=30000

# === WhatsApp (UltraMsg) ===
WHATSAPP_API_URL=https://api.ultramsg.com/<instance_id>/
WHATSAPP_API_TOKEN=your_ultramsg_token

# === MongoDB ===
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>/<db>?retryWrites=true&w=majority

# === Session Secret ===
SESSION_SECRET=your_random_long_secret

# === SMTP (optional, for OTP and password reset) ===
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password
SMTP_FROM=your_email@gmail.com
```

3) Run in development
```bash
npm run dev
```
- Client: http://localhost:5173
- API: http://localhost:5000

4) Build & start (production)
```bash
npm run build
npm run start
```

## 📋 Available Scripts
- `npm run dev` - Start dev servers (API + Vite) concurrently
- `npm run build` - Build client and bundle server
- `npm run start` - Run production server
- `npm run check` - Type checking

## 📁 Project Structure
```
├── client/              # Frontend React application
│   ├── src/
│   └── index.html
├── server/              # Backend Express application
│   ├── ai.ts            # AI scoring + template suggestions (Gemini)
│   ├── routes.ts        # API routes
│   ├── mongo.ts         # MongoDB client
│   └── whatsapp.ts      # UltraMsg WhatsApp service
├── shared/              # Shared types & schema
├── drizzle/             # Drizzle ORM config (types only in this setup)
└── package.json
```

## 🔒 Auth Flow (Session + OTP)
- Sign up / log in: `/api/auth/signup`, `/api/auth/login`
- OTP verification (email): `/api/auth/request-otp`, `/api/auth/verify-otp`
- Password reset: `/api/auth/request-password-reset`, `/api/auth/reset-password`
- Session state: `/api/auth/me`

## 🔌 Key API Endpoints
- Leads CRUD: `/api/leads`
- AI Scoring (batch): `/api/ai/score-leads-batch`
- AI Template Suggestion: `/api/ai/suggest-template`
- WhatsApp messaging: `/api/whatsapp/send`
- Analytics: `/api/analytics`

## ✅ Notes
- Ensure `GEMINI_API_KEY` is valid and has access to the specified model
- Make sure you're logged in and email-verified to access protected endpoints
- For WhatsApp, set both `WHATSAPP_API_URL` and `WHATSAPP_API_TOKEN`

## 📼 Prototype Demo Video
https://drive.google.com/file/d/1_SfGJmUOtptUEieUH48drQ8EIc1aXre3/view?usp=sharing

## 👥 Authors
- Shashank N & Shabarish H C

## 🙏 Acknowledgments
- Thanks to the open-source community for the amazing tools and libraries 
