# Gumbel Quiz: history and geography quiz with dashboard

Live app: https://nenquiz-history.vercel.app (separate from the app in the repository root).
All 1,000,000 quiz questions are synthetic (made by `questions.js` with a fixed seed).

| Part | Where |
|---|---|
| Quiz and dashboard pages | `*.html`, `diag.js`, `diag.css` |
| Question generator | `questions.js`, `build-db.mjs` |
| Server functions (keys only in Vercel env vars) | `api/` |
| SQL for the Supabase layers | `*.sql` |
| Tests | `tests/` |

Run from this folder. The 432 MB question database is not committed; rebuild it with `npm run build-db`.

Server settings: `GROQ_API_KEY`, `RESEND_API_KEY`, `RESEND_FROM`, `RESEND_TO`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `EDIT_PASSCODE`, `TRELLO_API_KEY`, `TRELLO_TOKEN`, `TRELLO_LIST_ID`,
`GITHUB_TOKEN`, `GITHUB_REPO`.
