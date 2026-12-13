# End-to-end tests

1. Start the app (double-click `start.command`).
2. In this folder: `npm install` then `npx playwright install chromium` (first time only).
3. `npm test` — watch it with `npx playwright test --headed`, see the report with `npx playwright show-report`.

Settings come from `../resumebuilderapi/backend.env`. Test users are `e2e-…@example.com` and are deleted at the end.
