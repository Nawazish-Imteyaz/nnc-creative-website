# Status

Last updated: 2026-12-23

## Now
- Working backend built and tested locally: login, uploads, drafts, publish, edit, delete, featured, categories, contact settings, enquiries, backup.
- LIVE on Cloudflare since 2026-12-23: https://nnc-creative.nnc-creative.workers.dev (admin at /admin), in NNC's own account. `account_id` in `wrangler.jsonc` pins it.
- The old GitHub Pages address only forwards to the live site.

## Decisions
- 2026-12-23: Cloudflare for everything (user's choice). Workers + D1 + KV because their free limits block instead of billing. Supabase removed: it pauses after a week without activity and has no free backups. R2 rejected: it bills past the free amount.
- One project holds one image or video. Images are resized to 2000px WebP in the browser; videos upload as they are and get an automatic cover.
- Graphic Design and Video Editing have their own pages and cannot be deleted as categories.

## Limits
- 50 MB per file, 950 MB in total, 1,000 KV writes a day (a 50 MB video uses 14)
- D1 can be restored to any point in the last 7 days; images and videos only through the admin's Download backup button
- Restoring from the backup ZIP is manual

## Next
1. Owner creates the admin login and adds the first projects
2. Connect GitHub to the `nnc-creative` Worker (Settings > Builds, deploy command `npx wrangler deploy`), test a push, then make the repo private. Never import the repo as a new application: that creates a second Worker
3. High-resolution logo, WhatsApp number, email, About details
4. If a custom domain is bought, change the address in `public/index.html`, `public/robots.txt`, `public/sitemap.xml` and root `index.html`

## Tests
- `npm test`: 6 backend tests
- Full browser run on 2026-12-23, locally and on the live site (20 of 20), at phone and desktop size: setup, login, image and video upload, preview, draft, publish, edit, unpublish, delete, enquiry, backup
