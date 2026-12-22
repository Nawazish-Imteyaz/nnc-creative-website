# Status

Last updated: 2026-12-22

## Now
- Code is in Git: https://github.com/Nawazish-Imteyaz/nnc-creative-website (branch `main`). Not live, never tested against a real Supabase project.
- `public/config.js` still has placeholder Supabase values.
- The repo is public for now; the owner plans to make it private later.

## Decisions
- 2026-12-22: Claude leads development and design.
- 2026-12-22: Site files moved to `public/` so docs and SQL are not deployed.
- 2026-12-22: GitHub Pages deploys only `public/` through `.github/workflows/pages.yml`. Pages source must be set to "GitHub Actions"; branch mode gives a 404 at the root and exposes docs. GitHub Pages ignores `_headers`.
- 2026-12-22: Keep plain HTML/CSS/JS; the site is small and needs no framework.

## Fixed
- 2026-12-22: Editing a project erased its description and details (fields were not loaded).
- 2026-12-22: Categories lacked explicit write grants for admins in `schema.sql`.
- 2026-12-22: Removed a duplicate Supabase import from `admin.js`.

## Roadmap
1. **Launch:** Supabase project and admin user > `config.js` > Cloudflare Pages > test login, upload, edit, publish, delete
2. **Content:** high-resolution logo, WhatsApp number, email, first 6-9 real projects
3. **Design:** larger small text, phone layout review, stronger portfolio cards, WhatsApp as main contact button
4. **Search and sharing:** absolute social preview image URL, canonical URL, sitemap (needs final domain)
5. **Later:** enquiry form, shareable project pages, project ordering in admin (`sort_order` has no control yet)

## Needed from the owner
- Repo switched to private when ready
- WhatsApp number and contact email
- Original logo file (SVG or large PNG)
- Real projects with permission to show them
- Custom domain, if any
- Confirmation of the (assumed) items in `BRIEF.md`
