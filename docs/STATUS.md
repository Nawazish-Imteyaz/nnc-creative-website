# Status

Last updated: 2026-12-22

## Now
- Live: https://nawazish-imteyaz.github.io/nnc-creative-website/ (repo `Nawazish-Imteyaz/nnc-creative-website`, branch `main`, public)
- New design built from the owner's brief. Browser-tested with sample data at 375, 768 and 1366px.
- Portfolio and admin need Supabase: `public/config.js` still has placeholders. Real login, upload and saving are untested.

## Decisions
- Claude leads development and design.
- Plain HTML/CSS/JS, no framework.
- v2 zip merged: bundled Supabase library, stricter database permissions, security policy, safer admin saves.
- Enquiry form uses WhatsApp, then email, then copy-for-Instagram, depending on `config.js`. It stores nothing.
- GitHub Pages in "Deploy from a branch" mode publishes the whole repo, including docs. Root `index.html` redirects so the main address works. Setting Pages source to "GitHub Actions" publishes only `public/`; then the redirect can go.
- GitHub Pages ignores `_headers`, so the security policy is also a meta tag in both pages. Keep them in sync.
- Free GitHub Pages needs a public repo. Move to Cloudflare Pages before making it private.

## Next
1. Supabase: run `schema.sql`, create admin, fill `config.js`, test login, upload, edit, publish, delete
2. WhatsApp number and email in `config.js`
3. High-resolution logo (current one is 175px) and a proper social preview image
4. First 6-9 real projects, with client permission
5. Later: custom domain, sitemap, project ordering in admin, stored enquiries

## Needed from the owner
Supabase URL and publishable key; WhatsApp number; email; logo file; projects; experience and journey details for About.
