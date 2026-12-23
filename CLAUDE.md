# NNC.CREATIVE website

Portfolio and lead-generation site for NNC.CREATIVE, a creative digital studio in Lucknow, India, led by Mohd Rayyan Jamshed. Claude acts as developer and designer: make sensible design and code decisions, and ask only about business facts, accounts, money and publishing.

## Read when relevant
- `docs/STATUS.md`: current state, decisions, next steps. Read at the start of work and update it at the end.
- `docs/BRIEF.md`: purpose, audience, requirements. Read before changing copy or sections.
- `docs/DESIGN.md`: visual system. Read before changing any UI.
- `docs/SETUP_HINGLISH.md`: owner's guide (publishing, login, uploads, backup). Keep it in sync.

## Stack
Plain HTML, CSS and JavaScript in the browser, one Cloudflare Worker for the API. D1 stores data; KV stores images and videos in 4 MB pieces. No framework, no build step. Only dev dependency: wrangler.

## Layout
- `public/`: the website and admin panel; everything in it is world-readable
- `src/worker.js`: sign-in, admin API, enquiries, media delivery (`/api/*`, `/media/*`)
- `migrations/`: D1 schema. Never edit an applied file; add a new numbered one
- `tests/api.test.js`: backend tests on Cloudflare's local D1 and KV
- `wrangler.jsonc`: Cloudflare configuration
- `index.html` (root) and `.github/workflows/pages.yml`: only for the GitHub Pages copy

## Commands
- `npm install`, then `npm run dev` (needs `.dev.vars` with `SETUP_CODE=...` of 16+ characters), `npm test`, `npm run deploy`

## Rules
- Zero budget. Do not use R2 or any service that can bill automatically without the owner's approval. D1, KV and Workers free limits block instead of billing.
- Before any command that touches the real Cloudflare account, confirm the account with the user. A `CLOUDFLARE_API_TOKEN` may be set in the environment; never print or commit it.
- Workers Free allows about 10 ms CPU per request. The password is therefore stretched in the browser (PBKDF2, 600,000 rounds) and the server stores only a hash of the result.
- Every admin route must sit below the `isAdmin` check in `route()`. Media of unpublished projects is served only to the admin.
- Escape all stored text with `esc` before `innerHTML`.
- No inline scripts or styles: the Content Security Policy blocks them. The policy is in `_headers` and in each page's meta tag; keep them in sync.
- A new project field must be added in: a migration, `PROJECT_SQL`, `saveProject`, the admin form, `edit()`, `formValues()`, and the public page.
- Never invent clients, testimonials, results or statistics.

## Talking to the user
Use short, simple English; step-by-step instructions for anything they must do themselves.
