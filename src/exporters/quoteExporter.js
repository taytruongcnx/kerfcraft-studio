// 80mm Thermal Shop Cut-Ticket & Printable A4 Client Job Quote HTML Exporters
import { formatCurrency, formatDim, formatLinearTotal } from '../core/units.js';

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildThermalTicketInnerHtml(packResult, quote) {
  const unit = packResult.unit;
  const cfg = packResult.config;
  const m = packResult.metrics;
  const dateStr = new Date().toISOString().slice(0, 10);

  const sheetsHtml = packResult.sheets
    .map((sheet) => {
      const rows = sheet.placements
        .map((p, idx) => {
          const idTag = `${idx + 1}`.padStart(2, '0');
          const dims = `${formatDim(p.width, unit)}x${formatDim(p.height, unit)}${unit}`;
          const flags = [
            !p.allowRotate ? 'GRAIN' : p.rotated ? 'ROT90' : '',
            p.edges ? `EB:${p.edges}` : '',
          ]
            .filter(Boolean)
            .join(' ');
          return `
            <div class="tk-item">
              <div class="tk-item-top">
                <span>[ ] ${idTag}. ${escHtml(p.label)}${p.totalQty > 1 ? ` #${p.instanceNum}` : ''}</span>
                <strong>${escHtml(dims)}</strong>
              </div>
              <div class="tk-item-sub">
                <span>@ (${formatDim(p.x, unit)}, ${formatDim(p.y, unit)})</span>
                <span>${escHtml(flags || 'STD')}</span>
              </div>
            </div>`;
        })
        .join('');

      return `
        <div class="tk-sheet-block">
          <div class="tk-sheet-head">
            <span>SHEET #${sheet.sheetIndex} OF ${m.sheetsUsed}</span>
            <span>${sheet.metrics.utilizationPct.toFixed(1)}% USED</span>
          </div>
          ${rows}
        </div>`;
    })
    .join('');

  return `
    <div class="thermal-ticket">
      <div class="tk-center tk-brand">${escHtml(quote.shopName.toUpperCase())}</div>
      <div class="tk-center tk-sub">SHOP FLOOR CUT TICKET · 80MM</div>
      <div class="tk-rule">========================================</div>
      <div class="tk-kv"><span>JOB:</span><strong>${escHtml(quote.projectName)}</strong></div>
      <div class="tk-kv"><span>REF:</span><span>${escHtml(quote.quoteNumber)} · ${dateStr}</span></div>
      <div class="tk-kv"><span>MAT:</span><span>${escHtml(cfg.materialName)}</span></div>
      <div class="tk-kv"><span>STOCK:</span><span>${formatDim(cfg.sheetWidth, unit)}x${formatDim(cfg.sheetHeight, unit)} ${unit}</span></div>
      <div class="tk-kv"><span>KERF / TRIM:</span><span>${formatDim(cfg.kerf, unit)}${unit} / ${formatDim(cfg.trimMargin, unit)}${unit}</span></div>
      <div class="tk-rule">----------------------------------------</div>
      <div class="tk-kv"><span>SHEETS REQUIRED:</span><strong>${m.sheetsUsed}</strong></div>
      <div class="tk-kv"><span>TOTAL PARTS:</span><strong>${m.placedCount}</strong></div>
      <div class="tk-kv"><span>UTILIZATION:</span><strong>${m.utilizationPct.toFixed(1)}% (Waste ${m.wastePct.toFixed(1)}%)</strong></div>
      <div class="tk-kv"><span>LINEAR CUT:</span><span>${escHtml(formatLinearTotal(m.totalLinearCutLength, unit))}</span></div>
      <div class="tk-kv"><span>EDGE BANDING:</span><span>${escHtml(formatLinearTotal(m.totalEdgeBandingLength, unit))}</span></div>
      <div class="tk-kv"><span>EST. MACHINE:</span><strong>${quote.machineMinutes.toFixed(1)} min @ ${quote.cutSpeedMmPerMin} mm/m</strong></div>
      <div class="tk-rule">========================================</div>
      ${sheetsHtml || '<div class="tk-center">NO PLACED PARTS</div>'}
      <div class="tk-rule">========================================</div>
      <div class="tk-kv"><span>SHOP COGS:</span><span>${escHtml(formatCurrency(quote.totalCogs, quote.currency))}</span></div>
      <div class="tk-kv"><span>CLIENT QUOTE:</span><strong>${escHtml(formatCurrency(quote.recommendedQuote, quote.currency))}</strong></div>
      <div class="tk-barcode">|||| ||| || ||||| || ||| |||| || |||</div>
      <div class="tk-center tk-foot">KerfCraft Studio · Verify kerf before 1st cut</div>
    </div>`;
}

export function exportThermalTicketHtml(packResult, quote) {
  const inner = buildThermalTicketInnerHtml(packResult, quote);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Cut Ticket - ${escHtml(quote.quoteNumber)}</title>
<style>
  @page { size: 80mm auto; margin: 2mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; background: #e5e7eb; font-family: "Courier New", Consolas, monospace; color: #111827; display: flex; justify-content: center; }
  .thermal-ticket { width: 76mm; background: #ffffff; padding: 4mm; box-shadow: 0 4px 16px rgba(0,0,0,0.15); font-size: 11px; line-height: 1.35; }
  .tk-center { text-align: center; }
  .tk-brand { font-size: 14px; font-weight: 700; letter-spacing: 0.05em; }
  .tk-sub { font-size: 10px; color: #4b5563; margin-bottom: 4px; }
  .tk-rule { font-size: 10px; color: #374151; overflow: hidden; white-space: nowrap; margin: 5px 0; }
  .tk-kv { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
  .tk-sheet-block { margin: 8px 0; }
  .tk-sheet-head { display: flex; justify-content: space-between; font-weight: 700; background: #111827; color: #ffffff; padding: 2px 5px; margin-bottom: 4px; font-size: 10.5px; }
  .tk-item { border-bottom: 1px dashed #d1d5db; padding: 3px 0; }
  .tk-item-top { display: flex; justify-content: space-between; gap: 4px; }
  .tk-item-sub { display: flex; justify-content: space-between; font-size: 9.5px; color: #4b5563; }
  .tk-barcode { text-align: center; font-size: 16px; letter-spacing: 2px; margin: 8px 0 4px; font-weight: 700; }
  .tk-foot { font-size: 9.5px; color: #4b5563; }
  @media print { body { background: #fff; padding: 0; } .thermal-ticket { box-shadow: none; width: 76mm; } }
</style>
</head>
<body>${inner}</body>
</html>`;
}

export function buildClientQuoteInnerHtml(packResult, quote) {
  const unit = packResult.unit;
  const cfg = packResult.config;
  const m = packResult.metrics;
  const dateStr = new Date().toISOString().slice(0, 10);

  // Allocate profit proportionally across visible client line items so the itemized quote sums cleanly to Recommended Quote
  const scale = quote.totalCogs > 0 ? quote.recommendedQuote / quote.totalCogs : 1;
  const lineMaterial = quote.materialCost * scale;
  const lineMachine = quote.machineCost * scale;
  const lineLabor = quote.laborCost * scale;
  const lineExtras = quote.extrasCost * scale;
  const lineOverhead = quote.recommendedQuote - (lineMaterial + lineMachine + lineLabor + lineExtras);

  const partSummaryRows = [];
  const grouped = new Map();
  for (const sheet of packResult.sheets) {
    for (const p of sheet.placements) {
      const key = `${p.label}|${p.origWidth}|${p.origHeight}|${p.edges}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.qty += 1;
      } else {
        grouped.set(key, {
          label: p.label,
          w: p.origWidth,
          h: p.origHeight,
          qty: 1,
          edges: p.edges || '—',
        });
      }
    }
  }
  for (const item of grouped.values()) {
    partSummaryRows.push(`
      <tr>
        <td>${escHtml(item.label)}</td>
        <td>${formatDim(item.w, unit)} × ${formatDim(item.h, unit)} ${unit}</td>
        <td>${item.qty}</td>
        <td>${escHtml(item.edges)}</td>
      </tr>`);
  }

  return `
    <div class="client-quote-doc">
      <div class="cq-header">
        <div>
          <h1 class="cq-shop">${escHtml(quote.shopName)}</h1>
          <div class="cq-tagline">Custom Sheet-Goods Fabrication &amp; Millwork Proposal</div>
        </div>
        <div class="cq-meta">
          <div class="cq-badge">QUOTE #${escHtml(quote.quoteNumber)}</div>
          <div>Date: ${dateStr}</div>
          <div>Lead Time: ${escHtml(quote.leadTime)}</div>
        </div>
      </div>

      <div class="cq-project-bar">
        <div><strong>Project:</strong> ${escHtml(quote.projectName)}</div>
        <div><strong>Material:</strong> ${escHtml(cfg.materialName)} (${m.sheetsUsed} sheet${m.sheetsUsed === 1 ? '' : 's'} · ${formatDim(cfg.sheetWidth, unit)}×${formatDim(cfg.sheetHeight, unit)} ${unit})</div>
      </div>

      <h3 class="cq-section-title">Itemized Fabrication Estimate</h3>
      <table class="cq-table">
        <thead>
          <tr>
            <th>Line Item</th>
            <th>Specification</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Sheet Materials</td>
            <td>${m.sheetsUsed} × ${escHtml(cfg.materialName)} (${m.utilizationPct.toFixed(1)}% nest yield)</td>
            <td class="num">${escHtml(formatCurrency(lineMaterial, quote.currency))}</td>
          </tr>
          <tr>
            <td>CNC / Laser / Saw Cutting</td>
            <td>${m.placedCount} precision-cut parts · ${escHtml(formatLinearTotal(m.totalLinearCutLength, unit))} (${quote.machineMinutes.toFixed(1)} min runtime)</td>
            <td class="num">${escHtml(formatCurrency(lineMachine, quote.currency))}</td>
          </tr>
          <tr>
            <td>Shop Labor &amp; Finishing</td>
            <td>${quote.laborHours.toFixed(1)} hrs setup, sanding, edge work &amp; QA</td>
            <td class="num">${escHtml(formatCurrency(lineLabor, quote.currency))}</td>
          </tr>
          <tr>
            <td>Hardware, Edge Banding &amp; Consumables</td>
            <td>Edge tape (${escHtml(formatLinearTotal(m.totalEdgeBandingLength, unit))}), fasteners &amp; finishes</td>
            <td class="num">${escHtml(formatCurrency(lineExtras, quote.currency))}</td>
          </tr>
          <tr>
            <td>Shop Overhead &amp; Handling</td>
            <td>Tooling wear, dust extraction &amp; project management</td>
            <td class="num">${escHtml(formatCurrency(lineOverhead, quote.currency))}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="cq-total-row">
            <td colspan="2"><strong>TOTAL ESTIMATED QUOTE</strong></td>
            <td class="num"><strong>${escHtml(formatCurrency(quote.recommendedQuote, quote.currency))}</strong></td>
          </tr>
        </tfoot>
      </table>

      <h3 class="cq-section-title">Component Schedule (${m.placedCount} Parts)</h3>
      <table class="cq-table cq-parts-table">
        <thead>
          <tr><th>Part Name</th><th>Finished Size</th><th>Qty</th><th>Edge Band</th></tr>
        </thead>
        <tbody>${partSummaryRows.join('')}</tbody>
      </table>

      <div class="cq-terms">
        <strong>Terms &amp; Acceptance:</strong> Quote valid for 30 days. 50% deposit due upon approval; balance due upon completion prior to pickup/delivery. Estimated lead time: ${escHtml(quote.leadTime)}.
      </div>
      <div class="cq-sig-row">
        <div class="cq-sig">Client Signature &amp; Date</div>
        <div class="cq-sig">Workshop Authorization</div>
      </div>
    </div>`;
}

export function exportClientQuoteHtml(packResult, quote) {
  const inner = buildClientQuoteInnerHtml(packResult, quote);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Client Quote ${escHtml(quote.quoteNumber)} - ${escHtml(quote.shopName)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; }
  .client-quote-doc { max-width: 780px; margin: 0 auto; background: #ffffff; padding: 36px; border-radius: 8px; box-shadow: 0 4px 20px rgba(15,23,42,0.08); }
  .cq-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 18px; }
  .cq-shop { margin: 0; font-size: 24px; color: #0f172a; }
  .cq-tagline { font-size: 13px; color: #64748b; margin-top: 4px; }
  .cq-meta { text-align: right; font-size: 13px; color: #334155; line-height: 1.5; }
  .cq-badge { display: inline-block; background: #f59e0b; color: #0f172a; font-weight: 700; padding: 3px 10px; border-radius: 4px; margin-bottom: 4px; }
  .cq-project-bar { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 16px; font-size: 13px; display: flex; flex-direction: column; gap: 4px; margin-bottom: 20px; }
  .cq-section-title { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin: 20px 0 8px; }
  .cq-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .cq-table th, .cq-table td { border-bottom: 1px solid #e2e8f0; padding: 9px 10px; text-align: left; }
  .cq-table th { background: #f8fafc; font-weight: 600; color: #334155; }
  .cq-table .num { text-align: right; font-variant-numeric: tabular-nums; }
  .cq-total-row td { border-top: 2px solid #0f172a; border-bottom: none; font-size: 16px; padding-top: 12px; background: #fffbeb; }
  .cq-terms { margin-top: 24px; font-size: 12px; color: #475569; line-height: 1.5; background: #f8fafc; padding: 12px; border-radius: 6px; }
  .cq-sig-row { display: flex; gap: 36px; margin-top: 38px; }
  .cq-sig { flex: 1; border-top: 1px solid #94a3b8; padding-top: 6px; font-size: 12px; color: #64748b; }
  @media print { body { background: #fff; padding: 0; } .client-quote-doc { box-shadow: none; padding: 0; } }
</style>
</head>
<body>${inner}</body>
</html>`;
}
