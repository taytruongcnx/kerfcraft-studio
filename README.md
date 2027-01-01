# KerfCraft Studio

Local-first 2D sheet-goods cut-list optimizer, kerf-aware Laser/CNC SVG + AutoCAD DXF R12 exporter, 80mm thermal shop cut-ticket generator, and workshop quote/margin simulator.

- **100% browser-side & offline-ready** — zero external CDNs, zero cloud uploads.
- **Kerf-aware 2D Guillotine BSSF packer** — guarantees strict trim bounds, zero overlap, `>= kerf` clearance, and grain-lock preservation.
- **Laser & CNC ready** — exports true-scale `mm`/`in` SVGs (`CUT_LINES`, `ENGRAVE_LABELS`, `STOCK_BOUNDARY`) and AutoCAD R12 ASCII DXFs (`STOCK`, `CUT`, `LABELS`, CAD Y-up origin).
- **Shop pricing & thermal cut-tickets** — estimates machine runtime from cut length, computes COGS & profit margins, and prints 80mm shop floor cut-tickets + A4 client quotes.

Live Demo: https://taytruongcnx.github.io/kerfcraft-studio/
