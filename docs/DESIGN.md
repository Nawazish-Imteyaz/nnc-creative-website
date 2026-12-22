# Design system

## Direction
Dark, premium studio look taken from the logo: near-black background with an orange > pink > violet > cyan sweep. The work is the hero; decoration stays quiet around it.

## Tokens (`:root` in `public/styles.css`)
| Token | Value | Use |
|---|---|---|
| `--bg` | `#090b0f` | page |
| `--panel`, `--panel-2` | `#11151b`, `#151a21` | cards |
| `--text`, `--muted` | `#f4f5f7`, `#9ba3af` | text |
| `--line` | white at 10% | borders |
| `--orange` | `#ff8a32` | main accent |
| `--cyan` | `#38d5ea` | second accent, status |
| `--pink` | `#e84fbd` | gradient support |

`admin.css` has its own similar tokens (`--panel2`, slightly different values).

- Fonts: Space Grotesk for headings, DM Sans for text. Admin uses Arial.
- Content width: 1200px. Breakpoints: 900px and 680px (admin: 800px and 520px).

## Rules
- Use the gradient for one key phrase per heading, never body text.
- One primary button per section; other actions use the ghost style.
- Design for phones first; check 375px, 768px and 1280px.
- Body text at least 16px and labels at least 12px. Existing 7-10px labels break this and are on the roadmap.
- Keep contrast at WCAG AA, visible keyboard focus and reduced-motion support.
- Portfolio media: compressed WebP/JPG images and MP4 (H.264) video.
