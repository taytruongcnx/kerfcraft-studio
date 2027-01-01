// Laser / CNC-Ready Real-World Physical Unit SVG Exporter
// Compatible with LightBurn, Adobe Illustrator, Inkscape, Fusion 360, VCarve
// Layer groups:
// - STOCK_BOUNDARY (gray #888888)
// - CUT_LINES (pure red #ff0000, 0.1mm hairline stroke)
// - ENGRAVE_LABELS (pure blue #0000ff)

import { formatDim } from '../core/units.js';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtCoord(n) {
  return Number(Number(n).toFixed(4));
}

export function exportSheetToSvg(sheet, unit = 'mm', meta = {}) {
  const W = fmtCoord(sheet.sheetWidth);
  const H = fmtCoord(sheet.sheetHeight);
  const trim = fmtCoord(sheet.trimMargin);
  const cutStroke = unit === 'in' ? 0.004 : 0.1;
  const stockStroke = unit === 'in' ? 0.015 : 0.35;
  const dashAttr = unit === 'in' ? '0.25,0.15' : '6,4';

  const stockLines = [];
  stockLines.push(
    `    <rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#888888" stroke-width="${stockStroke}" />`
  );
  if (trim > 0) {
    stockLines.push(
      `    <rect x="${trim}" y="${trim}" width="${fmtCoord(W - 2 * trim)}" height="${fmtCoord(H - 2 * trim)}" fill="none" stroke="#aaaaaa" stroke-width="${stockStroke}" stroke-dasharray="${dashAttr}" />`
    );
  }

  const cutLines = [];
  const labelLines = [];

  for (const p of sheet.placements) {
    const x = fmtCoord(p.x);
    const y = fmtCoord(p.y);
    const pw = fmtCoord(p.width);
    const ph = fmtCoord(p.height);
    const labelText = p.totalQty > 1 ? `${p.label} (#${p.instanceNum})` : p.label;
    const dimText = `${formatDim(p.width, unit)}x${formatDim(p.height, unit)}${unit}${p.rotated ? ' [R]' : ''}`;

    cutLines.push(
      `    <rect x="${x}" y="${y}" width="${pw}" height="${ph}" data-part="${escapeXml(labelText)}" data-rotated="${p.rotated ? 'true' : 'false'}" />`
    );

    const cx = fmtCoord(p.x + p.width / 2);
    const cy = fmtCoord(p.y + p.height / 2);
    const minSide = Math.min(p.width, p.height);
    const maxFont = unit === 'in' ? 0.75 : 18;
    const minFont = unit === 'in' ? 0.18 : 4.5;
    const fontSize = fmtCoord(Math.max(minFont, Math.min(maxFont, minSide * 0.16, (p.width * 0.8) / Math.max(labelText.length * 0.6, 4))));
    const subSize = fmtCoord(fontSize * 0.78);

    labelLines.push(
      `    <text x="${cx}" y="${fmtCoord(cy - subSize * 0.35)}" font-family="monospace" font-size="${fontSize}" text-anchor="middle" dominant-baseline="middle">${escapeXml(labelText)}</text>`
    );
    labelLines.push(
      `    <text x="${cx}" y="${fmtCoord(cy + fontSize * 0.75)}" font-family="monospace" font-size="${subSize}" text-anchor="middle" dominant-baseline="middle">${escapeXml(dimText)}</text>`
    );
  }

  const title = escapeXml(
    `${meta.projectName || 'KerfCraft Studio'} - Sheet ${sheet.sheetIndex} (${W}x${H}${unit}, kerf ${sheet.kerf}${unit})`
  );

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}${unit}" height="${H}${unit}" viewBox="0 0 ${W} ${H}" data-generator="KerfCraft Studio" data-unit="${unit}" data-sheet="${sheet.sheetIndex}" data-kerf="${sheet.kerf}">`,
    `  <title>${title}</title>`,
    `  <g id="STOCK_BOUNDARY" fill="none" stroke="#888888" stroke-width="${stockStroke}">`,
    ...stockLines,
    `  </g>`,
    `  <g id="CUT_LINES" fill="none" stroke="#ff0000" stroke-width="${cutStroke}">`,
    ...cutLines,
    `  </g>`,
    `  <g id="ENGRAVE_LABELS" fill="#0000ff" stroke="none">`,
    ...labelLines,
    `  </g>`,
    `</svg>`,
    '',
  ].join('\n');
}
