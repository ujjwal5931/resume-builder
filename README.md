# Resume Builder

A full-stack web app for writing, checking and sharing resumes. Fill in one section at a time and watch an A4 page update as you type, score it against a job description, then download a PDF with clickable links, email it, or share a read-only link.

**Live demo:** https://resume-builder-ujjwal.vercel.app (the free server sleeps when idle, so the first visit can take up to a minute)

![Editor with live preview](docs/screenshots/editor-v2.png)

**Stack:** React 19 · Vite · Tailwind CSS v4 · Spring Boot 4.2 (Java 21) · Spring Security · MongoDB · Razorpay · Cloudinary · SMTP (Brevo)

```
resume-builder/
├── resumebuilderapi/       Spring Boot REST API
├── resumebuilder-client/   React frontend
├── e2e/                    Playwright end-to-end tests
├── docs/screenshots/
├── SECURITY.md             How the app is protected, and scan results
├── start.command           macOS launcher (MongoDB + API + frontend)
└── stop.command
```

## Features

- **Accounts:** sign-up with email verification, login, forgot / reset password, change password, log out on all devices, delete account.
- **Editor:** 8 short sections with autosave, a live preview that stays in view, a collapsible editor (Cmd/Ctrl + \\), fit-width and whole-page zoom, and a separate Edit / Preview view on phones.
- **Design:** 5 layouts (Classic and Sidebar free; Modern, Minimal and Executive with Premium), 6 colour palettes, 3 fonts, 3 spacing options, and drag-free section reordering.
- **ATS check:** a score out of 100 with plain-language tips (wrong dates, repeated verbs and long points are pointed out too), plus keyword match against a pasted job description.
- **AI job match (optional):** reads a job description, looks for each requirement in the resume and shows the line that proves it. The AI only lists and quotes; the server checks every quote and calculates the score. Shown only when `GROQ_API_KEY` is set.
- **AI wording (optional):** suggests clearer text for the summary, a job or a project, and warns about numbers and tools that were not in your text. Nothing changes until you choose a suggestion, and it can be undone.
- **Import (optional AI):** makes a new resume from a PDF or Word file. The server finds the contact details itself, the AI sorts the rest, and anything that is not in the file is left out.
- **Older copies:** a copy of the resume is kept when you come back to edit after a break and before an AI suggestion is used. Up to 20 per resume, any of them can be restored.
- **Applications:** every job you saved or applied to, by status, with dates, notes, the resume you used and a reminder when a follow-up is due.
- **Cover letters:** write one yourself or let the AI make a first draft from your resume and the job, then copy it or download a PDF.
- **Interview practice (optional AI):** eight questions made from the job and your resume, with feedback on the answers you write.
- **Sharing:** public read-only link with a view count that can be turned off at any time; PDF download with real, selectable text and working links; Word (.docx) download with a simple one-column layout you can edit; email the PDF from the app.
- **Portfolio:** one public page per user at `/p/your-name`, filled in from a resume, in three designs that fit phones. Off until it is published; email, phone and photo are hidden unless they are ticked.
- **Payments:** one-time Premium upgrade through Razorpay Standard Checkout with server-side signature verification.

## Screenshots

| Home | Your resumes |
|---|---|
| ![Home page](docs/screenshots/landing-v2.png) | ![Dashboard](docs/screenshots/dashboard-v2.png) |
| **Design: layouts, colours, fonts, section order** | **ATS check with tips** |
| ![Design panel](docs/screenshots/design-v2.png) | ![ATS check](docs/screenshots/ats-check-v2.png) |

<img src="docs/screenshots/public-link-mobile-v2.png" alt="Public share link on a phone" width="260">

## Architecture

```
Browser (React)
  │  access token in memory, refresh token in an HttpOnly cookie
  ▼
Spring Boot API ── Spring Security filter chain ── JWT filter
  │       │                │                 │
MongoDB  Cloudinary       Razorpay          SMTP
(users, resumes,  (photos)  (orders, HMAC    (verification,
 payments, tokens)            signature)      reset, resume PDF)
```

| Layer | Main files |
|---|---|
| Security | `config/SecurityConfig.java`, `security/JwtUtil.java`, `security/JwtAuthenticationFilter.java`, `security/RateLimiter.java` |
| Auth | `service/AuthService.java`, `service/RefreshTokenService.java`, `controller/AuthController.java` |
| Resumes | `service/ResumeService.java`, `util/ResumeSanitizer.java`, `controller/ResumeController.java`, `controller/PublicController.java` |
| Portfolio | `service/PortfolioService.java`, `dto/PublicPortfolioResponse.java` (what visitors get), `pages/Portfolio.jsx`, `components/PortfolioPage.jsx` (the designs) |
| Payments | `service/PaymentService.java`, `controller/PaymentController.java` |
| Frontend state | `context/AppContext.jsx`, `util/axiosConfig.js` (silent refresh, one retry), `util/tokenStore.js` |
| AI | `service/AiClient.java` (the only class that calls the provider), `service/AiUsageService.java` (daily limits), `service/AiTaskService.java` (runs one task and gives the request back if it fails), `service/JobMatchService.java`, `service/WritingService.java`, `service/InterviewService.java`, `util/JobMatchScorer.java`, `util/ResumeText.java`, `util/NewClaims.java`, `resources/prompts/` |
| Career tools | `service/ApplicationService.java`, `service/CoverLetterService.java`, `service/ResumeVersionService.java`, `pages/Applications.jsx`, `pages/CoverLetters.jsx`, `pages/InterviewPrep.jsx` |
| Editor | `pages/EditResume.jsx`, `pages/editor/*`, `components/ResumeTemplates/*` |
| ATS scoring | `util/ats.js` |

## Run it locally

You need **JDK 21+**, **Node.js 20+** and **MongoDB** (local, or a free Atlas cluster).

**1. Keys.** Create free accounts and copy the keys:

| Service | Used for | Keys |
|---|---|---|
| MongoDB Atlas (optional) | Database | `mongodb+srv://…` connection string |
| Cloudinary | Profile photos | cloud name, API key, API secret |
| Brevo (or Gmail) | Emails | SMTP login and key for local use, an API key (`xkeysib-…`) for hosting, and a verified sender address |
| Razorpay | Premium upgrade | Test Mode key id (`rzp_test_…`) and secret |
| Groq (optional) | AI job match, wording, cover letters, interview practice, import | API key from console.groq.com/keys, as `GROQ_API_KEY` |

**2. Backend settings.** Copy `resumebuilderapi/backend.env.example` to `resumebuilderapi/backend.env` and fill it in. `JWT_SECRET` must be at least 32 characters.

**3. Frontend settings.** Copy `resumebuilder-client/.env.example` to `resumebuilder-client/.env` and set `VITE_RAZORPAY_KEY_ID` (the public key id only; the secret never goes to the browser).

**4. Start.** On macOS, double-click `start.command`. It starts MongoDB, the API on `http://localhost:8080` and the frontend on `http://localhost:5173`. `stop.command` stops them. Or by hand:

```bash
cd resumebuilderapi && set -a && . ./backend.env && set +a && ./mvnw spring-boot:run
cd resumebuilder-client && npm install && npm run dev
```

In development the frontend calls `/api/...` on its own address and Vite forwards it to the API, so there are no CORS problems.

**Razorpay test payment:** card `4100 2800 0000 1007`, any future expiry, any CVV, any 4–10 digit OTP.

## Tests

```bash
cd resumebuilderapi && ./mvnw test        # 133 backend tests (embedded MongoDB)
cd resumebuilder-client && npm test        # 100 frontend tests (Vitest + Testing Library)
cd e2e && npm install && npx playwright install chromium && npm test   # 19 browser tests, app must be running
```

See [SECURITY.md](SECURITY.md) for what the tests cover and the dependency scan results.

## API

| Method | Path | Auth |
|---|---|---|
| POST | `/api/auth/register`, `/login`, `/refresh`, `/logout` | public (refresh and logout use the cookie) |
| GET | `/api/auth/verify-email?token=` | public |
| POST | `/api/auth/resend-verification`, `/forgot-password`, `/reset-password` | public |
| POST | `/api/auth/upload-image` | public |
| GET / PUT | `/api/auth/profile` | JWT |
| PUT | `/api/auth/password` | JWT |
| POST | `/api/auth/logout-all` | JWT |
| DELETE | `/api/auth/account` | JWT |
| POST / GET | `/api/resumes` | JWT |
| GET / PUT / DELETE | `/api/resumes/{id}` | JWT |
| POST | `/api/resumes/{id}/duplicate` | JWT |
| GET | `/api/resumes/{id}/word` | JWT |
| PUT | `/api/resumes/{id}/share` | JWT |
| PUT | `/api/resumes/{id}/upload-images` | JWT |
| GET | `/api/public/resumes/{shareId}` | public |
| GET / PUT | `/api/portfolio` | JWT |
| GET | `/api/public/portfolios/{address}` | public |
| GET | `/api/templates` | JWT |
| POST | `/api/payment/create-order`, `/verify` | JWT |
| GET | `/api/payment/history` | JWT |
| POST | `/api/email/send-resume` | JWT |
| GET | `/api/ai/allowance` | JWT |
| POST | `/api/ai/job-match`, `/improve`, `/cover-letter` | JWT |
| POST | `/api/ai/import` | JWT |
| GET / POST | `/api/ai/interviews` | JWT |
| POST | `/api/ai/interviews/{id}/answers/{index}` | JWT |
| DELETE | `/api/ai/interviews/{id}` | JWT |
| GET / POST | `/api/resumes/{id}/versions` | JWT |
| POST | `/api/resumes/{id}/versions/{versionId}/restore` | JWT |
| GET / POST | `/api/applications`, `/api/cover-letters` | JWT |
| PUT / DELETE | `/api/applications/{id}`, `/api/cover-letters/{id}` | JWT |

Errors always come back as `{ "message": "..." }` with a matching status code (400, 401, 404, 413, 423, 429, 500, 503).

## Common problems

| Problem | Fix |
|---|---|
| Emails hang or never arrive on Render | Render's free plan blocks SMTP ports. Set `BREVO_API_KEY` so emails go through Brevo's web API instead. |
| No verification email | Check the API log. With Brevo, `MAIL_FROM` must be a verified sender and your IP may need to be authorised. With Gmail, use an App Password. |
| The AI tools are not shown | `GROQ_API_KEY` is missing on the backend, or `AI_ENABLED=false`. |
| "The AI is busy" or "reached its limit" | The provider's own limit. Groq's free plan allows about one match a minute. All AI tools share the site limits: `AI_DAILY_LIMIT_BASIC` (3), `AI_DAILY_LIMIT_PREMIUM` (10), `AI_DAILY_LIMIT_SITE` (30) a day. |
| Photo upload fails | The Cloudinary values in `backend.env` are missing or wrong. |
| Razorpay "Authentication failed" | The key id and secret don't belong together, or were regenerated. Update both. |
| API won't start | `JWT_SECRET` is missing or shorter than 32 characters. |
| "Account locked" | 5 wrong passwords lock it for 15 minutes. Wait, or use **Forgot password?** |
| Atlas connection timeout | Allow your IP in Atlas → Network Access. |

## License

[MIT](LICENSE) © 2026 Ujjwal Prakash
