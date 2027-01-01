// Complete Workshop Job Pack ZIP Bundler
// Bundles all sheets (.svg + .dxf), cut-list.csv, 80mm thermal ticket, A4 client quote, and README.txt

import { exportPartsCsv } from '../core/csv.js';
import { exportSheetToSvg } from './svgExporter.js';
import { exportSheetToDxf } from './dxfExporter.js';
import { exportThermalTicketHtml, exportClientQuoteHtml } from './quoteExporter.js';
import { buildZip } from './zip.js';
import { formatCurrency, formatDim } from '../core/units.js';

export function buildJobPackZip(packResult, partsList, quote) {
  const unit = packResult.unit;
  const cfg = packResult.config;
  const entries = [];

  for (const sheet of packResult.sheets) {
    const num = String(sheet.sheetIndex).padStart(2, '0');
    entries.push({
      name: `sheets/sheet-${num}.svg`,
      content: exportSheetToSvg(sheet, unit, { projectName: quote.projectName }),
    });
    entries.push({
      name: `sheets/sheet-${num}.dxf`,
      content: exportSheetToDxf(sheet, unit),
    });
  }

  entries.push({
    name: 'cut-list.csv',
    content: exportPartsCsv(partsList),
  });

  entries.push({
    name: 'shop-cut-ticket-80mm.html',
    content: exportThermalTicketHtml(packResult, quote),
  });

  entries.push({
    name: 'client-quote.html',
    content: exportClientQuoteHtml(packResult, quote),
  });

  const readme = [
    `KerfCraft Studio — Workshop Job Pack`,
    `====================================`,
    `Shop:           ${quote.shopName}`,
    `Project:        ${quote.projectName}`,
    `Quote #:        ${quote.quoteNumber}`,
    `Material:       ${cfg.materialName}`,
    `Stock Sheet:    ${formatDim(cfg.sheetWidth, unit)} x ${formatDim(cfg.sheetHeight, unit)} ${unit}`,
    `Kerf / Trim:    ${formatDim(cfg.kerf, unit)} ${unit} / ${formatDim(cfg.trimMargin, unit)} ${unit}`,
    `Sheets Used:    ${packResult.metrics.sheetsUsed}`,
    `Parts Placed:   ${packResult.metrics.placedCount}`,
    `Utilization:    ${packResult.metrics.utilizationPct.toFixed(1)}% (Waste ${packResult.metrics.wastePct.toFixed(1)}%)`,
    `Est. Runtime:   ${quote.machineMinutes.toFixed(1)} min @ ${quote.cutSpeedMmPerMin} mm/min`,
    `Shop COGS:      ${formatCurrency(quote.totalCogs, quote.currency)}`,
    `Client Quote:   ${formatCurrency(quote.recommendedQuote, quote.currency)} (${quote.effectiveMarginPct.toFixed(1)}% margin)`,
    ``,
    `Included Files:`,
    `- sheets/sheet-XX.svg   Laser/CNC real-world physical unit SVGs (CUT_LINES red, ENGRAVE_LABELS blue)`,
    `- sheets/sheet-XX.dxf   AutoCAD R12 ASCII DXF (CAD Y-up coordinates, STOCK/CUT/LABELS layers)`,
    `- cut-list.csv          Editable part schedule`,
    `- shop-cut-ticket-80mm.html  Printable 80mm thermal shop cut ticket`,
    `- client-quote.html     Printable A4 client proposal`,
    ``,
    `Generated offline by KerfCraft Studio.`,
  ].join('\r\n');

  entries.push({
    name: 'README.txt',
    content: readme,
  });

  return buildZip(entries);
}
