# Design system

## Direction
Taken from the NNC logo and Instagram (nnc.creative): black, heavy wide type, and an orange > pink > violet > cyan sweep. The signature is the logo's swoosh drawn as a huge hero ring. Everything else stays quiet so the work stands out.

## Tokens (`:root` in `public/styles.css`)
`--bg` #07080b, `--panel` #101319, `--text` #f5f6f8, `--muted` #a9b1bd, `--line` #262c36, `--orange` #ff8a32 (actions), `--pink` #f0449b, `--violet` #8b5cf6, `--cyan` #38d5ea (focus), `--spectrum` (full gradient).

- Font: Archivo, hosted in `public/assets/fonts` (OFL licence). Headings use 125% width and weight 750; body is regular width.
- Content width 1360px. Breakpoints 900px and 600px.
- Admin has its own simpler styles in `admin.css`.

## Rules
- Gradient only on "Impact.", one contact word, service hover and the process line.
- Orange means the main action. One per section.
- Services are a list, not cards; each one preselects itself in the enquiry form.
- Featured projects are larger; featured projects with details also become case studies.
- Text at least 13px, body 16px or more, touch targets 44px. Respect reduced motion.
- No inline `style` or script: the Content Security Policy blocks them.
- Check 375, 768 and 1366px before publishing.
- Portfolio media: compressed WebP/JPG and MP4 (H.264).
