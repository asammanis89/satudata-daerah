# SatuData Daerah — Design System "Indigo & Cyan"

Data-forward and calm: indigo for structure and actions, cyan as the "data" accent. Tokens share names with the other projects.

| Token | Value | Use | Contrast |
|---|---|---|---|
| primary | `#4338ca` | buttons, links, chart series | 7.9:1 on white |
| deep | `#1e1b5c` | sidebar, hero | — |
| accent | `#22d3ee` | search button, focus ring, quality bar | dark text on cyan 8.5:1 |
| tint | `#eef2ff` | nav active, header row in exports | active nav text 8.9:1 |
| banner | `#155e75` on `#cffafe` | demo banner | 6.5:1 |
| type badge | `#0e7490` on `#ecfeff` | column types | 5.2:1 |
| statuses | draft grey, diajukan amber, revisi red, terbit green (same values as LaporWarga badges, ≥ 6:1) | | |

Components specific to this app: search hero, topic tiles, dataset cards (whole card clickable), quality meter (`role="meter"`),
column-structure table with type badges, issue lists (errors vs warnings), drag-and-drop dropzone, code blocks for API examples,
quick-chart builder with an accessible data table.
