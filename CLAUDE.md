# NNC.CREATIVE website

Portfolio and lead-generation site for NNC.CREATIVE, a creative digital studio in Lucknow, India, led by Mohd Rayyan Jamshed. Claude acts as developer and designer: make sensible design and code decisions, and ask only about business facts, accounts, money and publishing.

## Read when relevant
- `docs/BRIEF.md`: purpose, audience, goals, content rules. Read before changing copy or sections.
- `docs/DESIGN.md`: visual system. Read before changing any UI.
- `docs/STATUS.md`: current state, decisions, roadmap, open questions. Read at the start of work and update it at the end.
- `docs/SETUP_HINGLISH.md`: owner's setup guide (Supabase, GitHub, Cloudflare). Keep it in sync with structure or setup changes.

## Stack
Plain HTML, CSS and JavaScript with no build step or package.json. Supabase provides the database, login and storage. Hosted on GitHub Pages (https://nawazish-imteyaz.github.io/nnc-creative-website/); Cloudflare Pages is the option for a private repo (output directory `public`).

## Layout
- `public/`: the website; everything in it is world-readable
  - `index.html`, `styles.css`, `app.js`: public site
  - `admin.html`, `admin.css`, `admin.js`: admin panel
  - `config.js`: Supabase URL, public key and contact settings
- `public/vendor/supabase.js`: official supabase-js 2.49.1 UMD build, unmodified
- `index.html` (root): redirect to `public/`, needed only while GitHub Pages publishes the whole branch
- `supabase/schema.sql`: tables, row-level security, storage bucket; written to be safe to re-run
- `docs/`: internal knowledge, never deployed

## Commands
- Preview: `python -m http.server 8080 --directory public`, then open http://localhost:8080
- Syntax check: `node --input-type=module --check < public/app.js` (same for `admin.js`)

## Rules
- Never put a Supabase `service_role`/secret key, password or token in this repo. Only the anon/publishable key belongs in `config.js`.
- Row-level security is the real protection; admin page checks are only convenience. New tables need RLS, policies and explicit grants.
- Escape all database text before `innerHTML` (`esc` in app.js, `escapeHtml` in admin.js).
- A field added to `projects` must be updated in: schema, admin form, admin `loadProjects` select, `editProject`, save payload, and the public select/render. Missing it in the admin select makes edits erase saved data.
- The `portfolio` bucket is public: unpublishing hides the record, not the file.
- Never invent clients, testimonials, results or statistics.
- Confirm the GitHub account and commit identity with the user before the first commit or push.

## Talking to the user
Use short, simple English; step-by-step instructions for anything they must do themselves.
