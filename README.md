# PlainDoc — AI Document Simplifier

Turn any complex document (PDF, DOCX, PPTX, XLSX, CSV, TXT, MD, HTML, images, or web URLs) into clear, structured understanding—with TL;DRs, section-by-section breakdowns, watch-outs & red flags, jargon glossaries, action items, Highlight-to-Explain, and grounded Q&A.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure your Gemini API key** (optional for browsing the 3 built-in sample documents; required for live uploads, URLs, Highlight-to-Explain, and custom Q&A):
   ```bash
   cp .env.example .env.local
   ```
   Then set:
   ```env
   GEMINI_API_KEY=your_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```

3. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — Start the development server
- `npm run build` — Build for production
- `npm run start` — Start the production server
- `npm run typecheck` — Run TypeScript type checking
- `npm test` — Run unit tests (`tsx --test`)

## Architecture

- **Frontend**: Next.js (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Ingestion (`/api/ingest`)**:
  - PDFs & images → native multimodal base64 payload (`unpdf` text/page-count preview)
  - `.docx` → `mammoth`
  - `.pptx` → `jszip` slide XML extraction
  - `.xlsx` / `.xls` / `.csv` → `xlsx` (Markdown tables)
  - Web URLs → SSRF-protected fetch + `@mozilla/readability`
- **AI Adapter (`src/lib/ai/provider.ts`)**: Official `@google/genai` SDK with strict Zod-validated JSON schemas, prompt-injection delimiters, and citation-grounded Q&A.
- **Privacy**: Documents are processed ephemerally server-side with no permanent storage. Recent history lives only in your browser's `localStorage` unless you sign in with Firebase to enable cloud sync.

## Deploying to Netlify + Firebase

1. **Firebase Setup**:
   - Create a project in the [Firebase Console](https://console.firebase.google.com/).
   - Enable **Authentication → Google** (add your Netlify domain and `localhost` to Authorized Domains).
   - Create a **Cloud Firestore** database.
   - Deploy security rules and indexes:
     ```bash
     npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
     ```
2. **Netlify Setup**:
   - Connect this repository to Netlify (`netlify.toml` is already configured with `NODE_VERSION = "22"` and security headers).
   - Add environment variables in **Netlify Site Settings → Environment variables**:
     - `GEMINI_API_KEY` (required for live AI)
     - `GEMINI_MODEL` (optional, defaults to `gemini-2.5-flash`)
     - `NEXT_PUBLIC_FIREBASE_*` (from Firebase Web App config — required for Google Sign-In, cross-device sync, and `/share/[id]` links)
3. **Health Check**: Verify deployment status at `GET /api/health`.
