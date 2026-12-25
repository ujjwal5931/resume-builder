# Security notes

What protects this app, how it is tested, and what is still up to you before going live.

## How login works

| Piece | What it does |
|---|---|
| Access token | JWT, valid 15 minutes. Kept in browser memory only, never in localStorage. Carries issuer, type and a token version. |
| Refresh token | Random 256-bit value in an `HttpOnly`, `SameSite=Strict` cookie limited to `/api/auth`. The server stores only its SHA-256 hash. |
| Rotation | Every refresh issues a new refresh token. Re-using an old one (outside a 30 s grace window for two open tabs) logs out every session of that user. |
| Automatic logout | A login ends after 30 minutes without activity (`JWT_IDLE_TIMEOUT_MINUTES`). The browser warns a minute before and saves open edits; the server refuses the login 5 minutes later at the latest. With "Keep me logged in" it lasts 7 days after the last visit (`JWT_REFRESH_EXPIRATION_DAYS`). |
| Logout | Revokes the refresh token on the server. "Log out on all devices" and password changes bump the token version, so every old access token stops working at once. |
| Passwords | BCrypt (strength 12). Must be 8–64 characters with upper, lower, number and symbol. Checked on server and client with the same rule. |
| Lockout | 5 wrong passwords lock the account for 15 minutes (HTTP 423). |
| No account guessing | Forgot-password and resend-verification give the same reply for every email. Unknown emails still run a BCrypt check so timing doesn't leak. |
| Email links | Verification and reset tokens are single-use. Reset tokens are stored hashed and expire in 30 minutes. |
| Rate limits | Register, login, emails, uploads and sending a resume are limited per IP / per user. |

## Data and input

- Every resume save goes through `ResumeSanitizer`: lengths are capped, only `http(s)` links are kept (`javascript:`, `data:`, `file:` are refused), colours, templates, fonts and section order are checked against allow-lists, and only editable fields are copied (no mass assignment).
- A user can only read, change, share or delete their own resumes. Someone else's id returns 404, not 403, so ids can't be probed.
- Uploads are checked by their real file bytes (PNG, JPEG, WEBP only, 5 MB max), not by the file name.
- Public share links use a random 12-character id, return no internal ids or user data, are marked `noindex` and `no-store`, and stop working the moment sharing is turned off.
- Portfolio pages use an address the user picks, so they can be guessed: they are meant to be public. Nothing is reachable until the user publishes. Visitors get the name, headline, summary, skills, projects and profile links only; email, phone and photo are added by the server when the owner ticked them, and jobs, schools, location and ids are never sent. The editor warns when a hidden email or phone number is also typed into the text. Pages are `noindex` and `no-store`, and go offline when turned off or when the resume or account is deleted.
- Payments: Razorpay's signature is checked with HMAC-SHA256 and a constant-time compare. A bad signature returns 400 and never marks the order paid. An order can't be replayed with a different payment id, and users can't verify another user's order. `RAZORPAY_KEY_SECRET` exists only in `backend.env`.
- AI tools: nothing is sent until the user ticks a box saying what goes to Groq. The name, contact details, photo, links and company and college names are left out, and emails, phone numbers, links and the name are also removed from the free text. This is pattern matching, so unusual personal details typed into a description can still be sent.
- The job description is untrusted: the AI gets no tools, cannot change a resume and cannot set the score. Quotes that are not in the resume are thrown away, and its text is shown as plain text. Prompts and answers are never logged. Results are kept for 30 days and go when the resume or account is deleted; the job description itself is not stored.
- Besides the job match, the AI gets: for wording, the one text being improved and the role wanted; for cover letters and interview questions, the same resume text as the job match plus the job; for feedback, the job title, the question and the answer, with the name on the resume and on the account taken out. The name under a cover letter is added by the server, so the AI never sees it.
- Resume import is the one tool that also sends company and college names, because they go into the new resume; the tick box says so. Emails, phone numbers and links are replaced before sending, and so is the name on the account and the name at the top of the file when it is recognised. Text in the answer that is not in the file is left out. The file is read in memory and never stored.
- Imported files are checked by their real bytes (PDF or .docx, 5 MB and 10 pages max). Unpacked size, text length and drawing steps are limited, so a small file can't fill the memory, and XML is read without DTDs or external files.
- Everything the AI writes is a suggestion. It is compared with the user's own text, and new numbers, names and tools are listed as things to check. This finds most invented facts, not all.
- Cover letters, applications, older copies of a resume, practice questions, answers and feedback are stored until the user deletes them. Older copies go with their resume, and deleting the account removes all of it. All of them are private: someone else's id gives 404.
- AI requests have daily limits per user and for the whole site, counted atomically in MongoDB.
- Errors never include stack traces or internal messages.
- Response headers: `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS (sent over HTTPS).

## Tests

| Suite | Command | Count |
|---|---|---|
| Backend (JUnit + Spring Security Test, embedded MongoDB) | `cd resumebuilderapi && ./mvnw test` | 133 |
| Frontend (Vitest + Testing Library) | `cd resumebuilder-client && npm test` | 100 |
| End-to-end (Playwright, real browser against the running app) | start the app, then `cd e2e && npm install && npx playwright install chromium && npm test` | 19 |

The E2E suite signs up, verifies email, builds a resume, checks a dangerous link is refused, downloads the PDF and checks its links, downloads a Word file, goes through an import, restores an older copy, tracks an application, writes a cover letter, shares and un-shares a public link, publishes a portfolio and turns it off, tries to open another user's resume, checks the refresh cookie flags, forges a payment signature, triggers the lockout and checks forgot-password doesn't reveal accounts. It deletes every `e2e-…@example.com` user it creates.

## Dependency scan (13 Dec 2026)

- `npm audit`: 0 vulnerabilities in the client and the E2E project.
- OSV scan of all 80 backend runtime jars (`api.osv.dev`): started at **81 known issues**. Fixed by moving Spring Boot 3.5.6 → 3.5.16, Razorpay SDK 1.4.8 → 1.4.10, and pinning patched Tomcat, Jackson, Log4j API, Commons Lang, HttpComponents, okhttp and org.json in `pom.xml`. 3 were left, all in Spring Framework 6.2 (GHSA-pc63-qcmh-9cmg, GHSA-j9f9-w8pj-32f8, GHSA-549f-4rpc-3rw9).
- 25 Dec 2026: moved to Spring Boot 4.2.1 (Spring Framework 7.1), which has the fix for those 3. It also ships newer versions of Tomcat, Jackson, Log4j API, Commons Lang, Commons Codec and HttpComponents than the pinned ones, so those pins were removed. The OSV scan has not been run again since.

Re-run the scan any time with `npm audit` and an OSV query of `./mvnw dependency:list`.

## Before putting it online

1. Serve over HTTPS and set `COOKIE_SECURE=true`.
2. Use a fresh 64-character `JWT_SECRET` and live Razorpay keys only on the server.
3. Set `FRONTEND_URL` to the real site so CORS only allows it.
4. The rate limiter lives in memory; with more than one server instance, move it to Redis.
5. Turn on MongoDB authentication and don't expose port 27017.
