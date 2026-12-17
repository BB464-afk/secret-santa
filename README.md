# The HB Secret Santa 2026

**Tagline:** A little mystery. A little magic. A lot of joy.  
**Organization:** Hidden Brains (`@hiddenbrains.in`)  
**Event Date:** Friday, 25 December 2026 (Timezone: `Asia/Kolkata`)  
**Super Admin Organizer:** `bhoomi.barot@hiddenbrains.in`

---

## Architecture Overview

- **Framework:** Next.js (App Router) with TypeScript & Tailwind CSS v4
- **Animations & Icons:** Framer Motion (`framer-motion`), `canvas-confetti`, Lucide Icons (`lucide-react`)
- **Authentication:** Company Email ID login (`@hiddenbrains.in`) with server-signed `HttpOnly` HMAC session cookies by default; optional Firebase Authentication (Google Sign-In with `hd=hiddenbrains.in` hint) when `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_*` credentials are configured
- **Database:** Cloud Firestore (when Firebase Admin SDK credentials are configured) or atomic local file-backed persistence (`.data/secret-santa-store.json`) out of the box with zero external setup required
- **Validation & Security:** Zod schemas, strict `@hiddenbrains.in` domain verification, HTTPS-only wishlist URLs, spreadsheet formula-injection sanitization, and per-IP/user rate limiting
- **Exports:** ExcelJS (`exceljs`) multi-sheet `.xlsx` workbooks and UTF-8 BOM `.csv` exports

---

## Local Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create environment configuration:**
   Copy `.env.example` to `.env.local` and fill in your Firebase project credentials:
   ```bash
   cp .env.example .env.local
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Run automated tests & type checks:**
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## Authentication Provider Setup

### Option A: Google Workspace via Firebase Authentication (Default)
1. In the [Firebase Console](https://console.firebase.google.com/), create or select your project.
2. Enable **Authentication → Sign-in method → Google**.
3. In Google Cloud Console (**APIs & Services → OAuth consent screen**):
   - Set User Type to **Internal** (recommended for Hidden Brains Google Workspace) so only `@hiddenbrains.in` workspace accounts can consent, or **External** (server-side checks in `src/lib/auth-server.ts` still strictly reject any account not ending in `@hiddenbrains.in` or with `email_verified !== true`).
4. Add your deployment domain and `localhost` to **Authentication → Settings → Authorized domains**.
5. Copy the Web App config keys into `NEXT_PUBLIC_FIREBASE_*` in `.env.local`.
6. Generate a Service Account key (**Project Settings → Service accounts → Generate new private key**) and set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in `.env.local` (never commit `.env.local`).

### Option B: Alternative Identity Providers (If Not Using Google Workspace)
If Hidden Brains uses Microsoft Entra ID / Azure AD, Okta, or Email Link OTP instead of Google Workspace:
- **SAML / OIDC SSO (Entra ID / Okta):** Enable SAML or OIDC in Firebase Authentication (Identity Platform), configure `SAMLAuthProvider` / `OAuthProvider` in `src/lib/firebase-client.ts`, and keep `createAuthenticatedSession()` in `src/lib/auth-server.ts` unchanged—`verifyIdToken` still enforces `email_verified === true`, exact `@hiddenbrains.in` domain matching, and server-side Super Admin verification.
- **Verified Email OTP / Magic Link:** Enable **Email link (passwordless sign-in)** in Firebase Auth, collect only an `@hiddenbrains.in` email address on the login form (validated before calling `sendSignInLinkToEmail`), and exchange the resulting Firebase ID token at `POST /api/auth/session`.

---

## Cloud Firestore Setup & Security Rules

1. Create a **Cloud Firestore** database in **Native mode** (recommended region: `asia-south1` Mumbai for `Asia/Kolkata` latency).
2. Deploy the security rules and composite indexes:
   ```bash
   firebase deploy --only firestore
   ```
3. All client-side Firestore SDK access is denied by `firestore.rules`. All reads/writes occur exclusively through authenticated Next.js Route Handlers using Firebase Admin SDK.

---

## Deployment Instructions (Vercel / Node Server)

1. Push the repository to your private Git provider.
2. Create a new project in **Vercel** (or Firebase App Hosting / Cloud Run).
3. Configure all environment variables from `.env.example` in your hosting provider's encrypted secrets UI (`FIREBASE_PRIVATE_KEY` with `\n` newlines).
4. Ensure `NODE_ENV=production` so session cookies use `Secure; HttpOnly; SameSite=Lax`.
5. Deploy and verify `/api/health` returns `firebaseClientConfigured: true` and `firebaseAdminConfigured: true`.

---

## Sample Employee Import Template

A ready-to-use CSV template is included at `public/sample-employee-import-template.csv` and is also downloadable inside **Santa's Control Room → Employee Master → Sample CSV Template**.

---

## Known Limitations & Operational Notes

- Live Google Sign-In and Firestore persistence require valid Firebase client and Admin SDK credentials in `.env.local` (or Firebase Auth/Firestore emulators).
- Rate limiting (`src/lib/rate-limit.ts`) is per-instance in-memory; for multi-region high-scale deployments, back it with Redis / Upstash if needed.
- Custom audio is omitted by design (no licensed Christmas music file is bundled; no autoplay audio is used).
