> **Update 2026-11-28 (supersedes the direction below).** The user rejected the minimal/editorial look and chose a style from Pinterest
> references, then asked for a colour pass from Pinterest palettes. Current implementation: `src/client/styles/app.css` (light + dark tokens),
> `src/client/lib/theme.ts` + `public/theme-init.js` (theme switch), `src/client/lib/motion.ts` + CSS (GSAP motion: headline word reveal,
> card reveal, row stagger, count-up, photo parallax, ripple, page view transitions, modal/toast/shake/pop; off under reduced motion),
> `src/client/lib/site-overrides.ts` (admin "Tampilan Situs", browser-only). See the master `DEVELOPMENT_STANDARDS.md` table for the palette.

# SatuData Daerah — Design System "Statistical Bulletin"

Redesigned 2026-11-27. Source of direction: `design-system/satudata-daerah/MASTER.md` (ui-ux-pro-max: Accessible & Ethical style,
Editorial Grid layout, "News Editorial" type pairing) and the vectorlab anti-slop rules. The portal should read like a printed statistics
bulletin: paper, ink, thin rules, figures set in a monospace face. It deliberately does not share a shell with the other portfolio apps.

## Tokens (`src/client/styles/app.css`)
| Token | Value | Use | Contrast |
|---|---|---|---|
| paper | `#fbfaf7` | page background | — |
| ink | `#0b1220` | text, 4px masthead rule, section rules, search button | 17.9:1 on paper |
| ink-2 | `#334155` | body copy | 9.9:1 |
| muted | `#5a6474` | labels, metadata | 5.7:1 on paper, 5.4:1 on table stripe |
| rule | `#ddd8cc` | 1px dividers | — |
| primary | `#1e40af` | links, primary download, chart series, active tab | 8.4:1 on paper |
| accent | `#15803d` | "terbit" status dot, accent button | white on accent 5.0:1 |
| danger / warning | `#b42318` / `#92400e` | revision status, alerts | ≥ 6:1 |

Type: **Newsreader** 500–700 (headings), **IBM Plex Sans** 400–600 (body, UI), **IBM Plex Mono** 400–500 (figures, API keys, table
numbers, metadata lines). Radius 4px. No shadows, no gradients, no glass, no icon circles.

## Layout and components
- **Masthead** (public and workspace): 4px ink rule on top, logo, text nav. Public nav: *Katalog data · Topik · Masuk*. The API
  reference is linked from the footer ("Untuk pengembang") and from every dataset page, not from the main nav.
- **Workspace**: the same masthead plus a tab row (Dasbor, Kelola dataset, …). No sidebar.
- **Home**: lede with serif headline and a bordered search bar; a row of four figures divided by vertical rules; a two-column
  topic index (name + count, like a table of contents); ruled lists for "Baru terbit" and "Paling banyak diunduh".
- **Catalogue**: a register — one ruled row per dataset (kicker with topic and producer, serif title, summary, mono meta line),
  filters in a plain left column, sort and result range in the register toolbar.
- **Dataset page**: document header (kicker, title, description) over a 2px rule; preview, quick chart and column structure as
  ruled sections; side panels for downloads, a metadata table, API access and version history.
- **Status**: coloured dot + text (no pastel pills). Column types: mono text.
- Quality meter keeps `role="meter"`; chart keeps its hidden data table.

## Anti-slop check (2026-11-27)
`grep` over `src`, `scripts` and generated HTML: no `backdrop-filter`, `conic-gradient`, `radial-gradient`, pill wrappers; CTAs are
solid fills; inputs carry no decorative icons (password toggle only); empty states are text + icon, no illustrations. List frames,
row dividers and search chrome kept.
