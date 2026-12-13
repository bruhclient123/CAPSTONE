# CatPhish

Chrome extension that scans open Gmail and Outlook Web messages for phishing
signals using Gemini, and highlights the email and its individual links
directly in the page based on the AI's verdict.

## Setup

### Extension

```bash
npm install
npm run build      # one-off build
npm run watch       # rebuild on change
```

### Backend (required — powers all analysis)

```bash
cd backend
npm install
cp .env.example .env   # then fill in GEMINI_API_KEY (get one at aistudio.google.com/apikey)
npm run dev             # runs on http://localhost:8000
```

The extension has no local fallback — the backend must be running for any
analysis to appear. Without it, the banner shows "AI analysis unavailable."

> **Note:** `backend/.env` is gitignored and never committed — API keys are
> never shared through this repo. Everyone who runs CatPhish uses their own
> free Gemini key (a few minutes to get one, no cost on the free tier).

### Deploying the backend (optional — for demos without localhost)

A `render.yaml` blueprint is included so judges/viewers don't need to run
the backend locally:

1. Push this repo to GitHub (already done if you're reading this from there)
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New** →
   **Blueprint**, connect this repo — Render reads `render.yaml`
   automatically
3. When prompted, paste your `GEMINI_API_KEY` (stored as a Render secret,
   never in the repo)
4. Deploy — Render gives you a URL like
   `https://catphish-backend-xxxx.onrender.com`
5. Update `BACKEND_URL` in `src/background.ts` and the matching entry in
   `manifest.json`'s `host_permissions` to that URL, then `npm run build`
   and reload the extension

Free-tier Render services spin down after inactivity, so the first request
after idling can take ~30s to wake up — expected, not a bug.

## Load in Chrome

1. Go to `chrome://extensions`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked" and select this project's root folder
4. Open Gmail (`mail.google.com`) or Outlook Web (`outlook.office.com` /
   `outlook.live.com` / `outlook.office365.com` / `outlook.cloud.microsoft`)
   and open any email

## Load in Firefox

1. Build the Firefox copy: `npm run build:firefox` (makes `firefox-dist/`;
   a built copy is already in the repo)
2. Go to `about:debugging#/runtime/this-firefox`
3. Click "Load Temporary Add-on…" and pick `firefox-dist/manifest.json`
4. Start the backend as above and open Gmail or Outlook Web

Firefox 140 or newer is needed. The Firefox package is generated from the
Chrome `manifest.json` by `firefox-build.js` (Manifest V2, a background
script instead of a service worker, and the data-sharing notice Firefox
requires). It passes `npx web-ext lint --source-dir firefox-dist` with no
errors or warnings. A temporary add-on stays loaded until Firefox restarts.

## Languages

CatPhish works on emails in any language, not only English. Gemini reads the
email in its own language, judges it by the same rules for every language,
writes the explanation in that language, and reports which language it was
(shown in the banner and popup, e.g. "· Spanish").

Test emails in English, Spanish, French, Portuguese, Italian and Chinese
(Mandarin) are in `backend/tests/fixtures/multilingual-emails.json`: phishing
and legitimate examples for each language.

## Tests

| Command | What it checks | Needs an API key? |
|---|---|---|
| `npm test` (project folder) | Gmail/Outlook reading in Spanish, French and Chinese; banner and popup; Firefox manifest | No |
| `cd backend && npm test` | Prompt and answer checks; every test email through the API (Gemini faked); error handling | No |
| `cd backend && npm run eval:languages` | Sends all 16 test emails to the real Gemini API and prints a table per language | Yes (`backend/.env`) |

The live check counts a phishing email as caught at a score of 40 or more,
and a legitimate one as correct below 40. Add `-- results.json` to save the
results.

## What it does

- Extracts sender, subject, body, and links from the open email and sends
  them to the backend
- Gemini returns an overall verdict (safe / suspicious / dangerous) + score
  + explanation, **and** a per-link verdict for every link in the email
- The banner above the email shows the overall verdict, bolded
- Each link is highlighted in the page itself, colored by its own verdict —
  green (safe), yellow (suspicious), red (dangerous) — with the AI's reason
  in the link's tooltip

## Project layout

- `src/extractor.ts` — detects which mail client is open (by hostname) and
  dispatches to the matching extractor
- `src/extractors/gmail.ts` — reads sender/subject/body/links from Gmail's DOM
- `src/extractors/outlook.ts` — same, for Outlook Web's DOM
- `src/highlighter.ts` — renders the AI verdict banner and colors each link
  by its own flagged verdict
- `src/content.ts` — orchestrates extraction → AI request → rendering,
  watches for SPA navigation via `MutationObserver`
- `src/background.ts` — service worker; proxies the AI request to the backend
- `src/popup.ts` / `popup.html` — toolbar popup showing the last analysis
- `backend/src/analysis.ts` — the Gemini prompt (multilingual rules), answer
  format and answer checks
- `backend/src/gemini.ts` — calls Gemini with retries and model fallback
- `backend/src/app.ts` — the `POST /analyze` endpoint and error handling
- `backend/src/server.ts` — starts the server
- `backend/tests/`, `tests/` — automated tests; `backend/scripts/` — live check
- `firefox-build.js` — builds the Firefox package into `firefox-dist/`

## Team and ownership

Each source file starts with a comment naming its owner, following the roles
in our project proposal. `Elhadji:` / `Abiyag:` / `Jonathan:` comments inside
a file mark the parts each person added. (`manifest.json` is JSON and can't
hold comments, so it is listed here.)

| Person | Role | Files |
|---|---|---|
| Elhadji | AI / Security | `backend/src/analysis.ts` (prompt, scoring rules, multilingual rules), `backend/tests/analysis.test.ts`, test emails, `backend/scripts/multilingual-eval.ts`, privacy note |
| Abiyag | Frontend | `src/extractors/*`, `src/extractor.ts`, `src/content.ts`, `src/highlighter.ts`, `src/popup.ts`, `popup.html`, `src/content.css`, `esbuild.config.js`, `firefox-build.js`, `manifest.json`, `tests/extension.test.ts` |
| Jonathan | Backend | `backend/src/server.ts`, `backend/src/app.ts`, `backend/src/gemini.ts`, `src/background.ts`, `render.yaml`, `backend/tests/app.test.ts` |
| Shared | | `src/types.ts` (the data passed between extension and backend) |

## Notes / known limits

- Gmail selectors (`span.gD`, `h2.hP`, `div.a3s`) target Gmail's current web
  UI; Gmail can change these without notice.
- Outlook Web has no equivalently stable, documented selectors — it's a
  frequently-changing React app. `src/extractors/outlook.ts` uses layered
  fallbacks (verified against a live mailbox on `outlook.cloud.microsoft`):
  body via `[data-test-id="MessageBodyContainer"]`, sender name via the
  persona-card's `aria-label="From: ..."` (the email address itself is often
  not in the DOM at all — Outlook loads it lazily behind a LivePersonaCard —
  so analysis proceeds on the display name alone when that happens). If a
  future Outlook redesign breaks this, that's the first place to check —
  inspect the reading pane's DOM and adjust the selectors there.
- CORS is wide open and there's no auth in front of the backend — fine for a
  scoped demo deployment you control and can take down afterward, but don't
  leave it running publicly long-term without adding rate-limiting/auth.
- Privacy: the sender, subject, text and links of each email you open are
  sent to Google Gemini through the backend. The popup says this too. A
  "safe" result is not a guarantee.
- Gemini's free tier has a small daily request quota per model. The backend
  retries transient errors and falls back from `gemini-flash-latest` to
  `gemini-flash-lite-latest` (a separate quota pool) automatically.
