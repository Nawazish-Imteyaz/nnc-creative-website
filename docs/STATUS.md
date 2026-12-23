# Status

Last updated: 2026-12-23

## Now
- Working backend built and tested locally: login, uploads, drafts, publish, edit, delete, featured, categories, contact settings, enquiries, backup.
- NOT yet published on Cloudflare. The user must confirm the account first (see below).
- GitHub Pages copy (https://nawazish-imteyaz.github.io/nnc-creative-website/) shows the design only; it cannot run the admin panel.

## Decisions
- 2026-12-23: Cloudflare for everything (user's choice). Workers + D1 + KV because their free limits block instead of billing. Supabase removed: it pauses after a week without activity and has no free backups. R2 rejected: it bills past the free amount.
- One project holds one image or video. Images are resized to 2000px WebP in the browser; videos upload as they are and get an automatic cover.
- Graphic Design and Video Editing have their own pages and cannot be deleted as categories.

## Limits
- 50 MB per file, 950 MB in total, 1,000 KV writes a day (a 50 MB video uses 14)
- D1 can be restored to any point in the last 7 days; images and videos only through the admin's Download backup button
- Restoring from the backup ZIP is manual

## Next
1. User confirms the Cloudflare account; create D1 and KV, set `SETUP_CODE`, deploy, test live
2. Owner creates the admin login and adds the first projects
3. Update canonical, social preview and structured data URLs to the final address; add a sitemap
4. High-resolution logo, WhatsApp number, email, About details
5. Turn off the GitHub Pages copy once Cloudflare is live

## Tests
- `npm test`: 6 backend tests
- Full browser run on 2026-12-23 at phone and desktop size: setup, login, image and video upload, preview, draft, publish, edit, unpublish, delete, enquiry, backup
