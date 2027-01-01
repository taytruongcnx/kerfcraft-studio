// Standard AutoCAD R12 ASCII DXF Exporter (AC1009)
// Layers: STOCK (color 8 gray), CUT (color 1 red), LABELS (color 5 blue)
// Coordinate System: Proper CAD Y-up bottom-left origin (Y flipped from top-left screen coords)

import { formatDim } from '../core/units.js';

function dxfNum(n) {
  return Number(Number(n).toFixed(4)).toString();
}

function sanitizeDxfText(str) {
  return String(str ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function pushPair(lines, code, value) {
  lines.push(String(code));
  lines.push(String(value));
}

function addLine(lines, layer, x1, y1, x2, y2) {
  pushPair(lines, 0, 'LINE');
  pushPair(lines, 8, layer);
  pushPair(lines, 10, dxfNum(x1));
  pushPair(lines, 20, dxfNum(y1));
  pushPair(lines, 30, '0.0');
  pushPair(lines, 11, dxfNum(x2));
  pushPair(lines, 21, dxfNum(y2));
  pushPair(lines, 31, '0.0');
}

function addRectAsLines(lines, layer, x, yBottom, w, h) {
  const x2 = x + w;
  const yTop = yBottom + h;
  addLine(lines, layer, x, yBottom, x2, yBottom);
  addLine(lines, layer, x2, yBottom, x2, yTop);
  addLine(lines, layer, x2, yTop, x, yTop);
  addLine(lines, layer, x, yTop, x, yBottom);
}

function addCenteredText(lines, layer, cx, cy, height, text) {
  const clean = sanitizeDxfText(text);
  if (!clean) return;
  pushPair(lines, 0, 'TEXT');
  pushPair(lines, 8, layer);
  pushPair(lines, 10, dxfNum(cx));
  pushPair(lines, 20, dxfNum(cy));
  pushPair(lines, 30, '0.0');
  pushPair(lines, 40, dxfNum(height));
  pushPair(lines, 1, clean);
  pushPair(lines, 72, 1); // Horizontal center
  pushPair(lines, 73, 2); // Vertical middle
  pushPair(lines, 11, dxfNum(cx));
  pushPair(lines, 21, dxfNum(cy));
  pushPair(lines, 31, '0.0');
}

export function exportSheetToDxf(sheet, unit = 'mm') {
  const W = Number(sheet.sheetWidth);
  const H = Number(sheet.sheetHeight);
  const trim = Number(sheet.trimMargin) || 0;
  const insUnits = unit === 'in' ? 1 : 4; // 1 = inches, 4 = millimeters

  const lines = [];

  // HEADER SECTION
  pushPair(lines, 0, 'SECTION');
  pushPair(lines, 2, 'HEADER');
  pushPair(lines, 9, '$ACADVER');
  pushPair(lines, 1, 'AC1009');
  pushPair(lines, 9, '$INSUNITS');
  pushPair(lines, 70, insUnits);
  pushPair(lines, 9, '$EXTMIN');
  pushPair(lines, 10, '0.0');
  pushPair(lines, 20, '0.0');
  pushPair(lines, 30, '0.0');
  pushPair(lines, 9, '$EXTMAX');
  pushPair(lines, 10, dxfNum(W));
  pushPair(lines, 20, dxfNum(H));
  pushPair(lines, 30, '0.0');
  pushPair(lines, 0, 'ENDSEC');

  // TABLES SECTION (LAYER definitions)
  pushPair(lines, 0, 'SECTION');
  pushPair(lines, 2, 'TABLES');
  pushPair(lines, 0, 'TABLE');
  pushPair(lines, 2, 'LAYER');
  pushPair(lines, 70, 3);

  const layers = [
    { name: 'STOCK', color: 8 },
    { name: 'CUT', color: 1 },
    { name: 'LABELS', color: 5 },
  ];
  for (const lay of layers) {
    pushPair(lines, 0, 'LAYER');
    pushPair(lines, 2, lay.name);
    pushPair(lines, 70, 0);
    pushPair(lines, 62, lay.color);
    pushPair(lines, 6, 'CONTINUOUS');
  }
  pushPair(lines, 0, 'ENDTAB');
  pushPair(lines, 0, 'ENDSEC');

  // ENTITIES SECTION
  pushPair(lines, 0, 'SECTION');
  pushPair(lines, 2, 'ENTITIES');

  // Stock sheet outer boundary
  addRectAsLines(lines, 'STOCK', 0, 0, W, H);
  if (trim > 0) {
    addRectAsLines(lines, 'STOCK', trim, trim, W - 2 * trim, H - 2 * trim);
  }

  // Placed parts (Y flipped to CAD bottom-left origin)
  for (const p of sheet.placements) {
    const cadYBottom = H - (p.y + p.height);
    addRectAsLines(lines, 'CUT', p.x, cadYBottom, p.width, p.height);

    const cx = p.x + p.width / 2;
    const cy = cadYBottom + p.height / 2;
    const minSide = Math.min(p.width, p.height);
    const maxTextH = unit === 'in' ? 0.65 : 16;
    const minTextH = unit === 'in' ? 0.16 : 4;
    const labelText = p.totalQty > 1 ? `${p.label} #${p.instanceNum}` : p.label;
    const dimText = `${formatDim(p.width, unit)}x${formatDim(p.height, unit)}${unit}`;
    const textH = Math.max(minTextH, Math.min(maxTextH, minSide * 0.14));

    addCenteredText(lines, 'LABELS', cx, cy + textH * 0.65, textH, labelText);
    addCenteredText(lines, 'LABELS', cx, cy - textH * 0.65, textH * 0.8, dimText);
  }

  pushPair(lines, 0, 'ENDSEC');
  pushPair(lines, 0, 'EOF');

  return `${lines.join('\r\n')}\r\n`;
}
