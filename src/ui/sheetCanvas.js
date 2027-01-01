// Interactive High-Craft SVG Sheet Layout Visualizer
import { formatDim, formatArea } from '../core/units.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mapEdgesForPlacement(edges, rotated) {
  if (!edges) return [];
  // Original edges: T=top, B=bottom, L=left, R=right
  // If rotated 90deg CW: T->R, R->B, B->L, L->T
  const raw = [];
  for (const ch of ['T', 'B', 'L', 'R']) {
    if (edges.includes(ch)) raw.push(ch);
  }
  if (!rotated) return raw;
  const map = { T: 'R', R: 'B', B: 'L', L: 'T' };
  return raw.map((ch) => map[ch]);
}

export function renderSheetCanvas(container, tooltipEl, sheet, options = {}) {
  if (!container) return;

  const {
    unit = 'mm',
    zoom = 1,
    showLabels = true,
    showGrain = true,
    showKerfLines = true,
    showDimensions = true,
  } = options;

  if (!sheet) {
    container.innerHTML = `
      <div class="canvas-empty">
        <div class="canvas-empty-icon">📐</div>
        <div class="canvas-empty-title">No placed parts on sheet</div>
        <div class="canvas-empty-sub">Add parts on the left or pick a workshop preset from the top bar.</div>
      </div>`;
    return;
  }

  const W = sheet.sheetWidth;
  const H = sheet.sheetHeight;
  const trim = sheet.trimMargin;
  const pad = Math.max(W, H) * 0.055;
  const vbX = -pad;
  const vbY = -pad;
  const vbW = W + pad * 2;
  const vbH = H + pad * 2;

  const strokeBase = Math.max(W, H) * 0.0014;
  const gridStep = unit === 'in' ? 6 : 100;
  const dimFont = Math.max(W, H) * 0.022;

  // Kerf cut-line paths
  let kerfSvg = '';
  if (showKerfLines && sheet.cuts && sheet.cuts.length > 0) {
    const kerfWidth = Math.max(sheet.kerf, strokeBase * 1.4);
    kerfSvg = `<g class="svg-kerf-lines">${sheet.cuts
      .map(
        (c) =>
          `<line x1="${c.x1}" y1="${c.y1}" x2="${c.x2}" y2="${c.y2}" stroke="var(--accent-amber)" stroke-opacity="0.45" stroke-width="${kerfWidth}" stroke-dasharray="${strokeBase * 4},${strokeBase * 3}" />`
      )
      .join('')}</g>`;
  }

  // Placed parts
  const partsSvg = sheet.placements
    .map((p, idx) => {
      const labelText = p.totalQty > 1 ? `${p.label} #${p.instanceNum}` : p.label;
      const dimText = `${formatDim(p.width, unit)} × ${formatDim(p.height, unit)} ${unit}`;
      const minSide = Math.min(p.width, p.height);
      const fontSize = Math.max(
        Math.max(W, H) * 0.0085,
        Math.min(Math.max(W, H) * 0.02, minSide * 0.22, (p.width * 0.85) / Math.max(labelText.length * 0.62, 5))
      );
      const subSize = fontSize * 0.82;
      const cx = p.x + p.width / 2;
      const cy = p.y + p.height / 2;

      // Edge-banding highlight strips
      const bandedSides = mapEdgesForPlacement(p.edges, p.rotated);
      const bandThick = Math.min(minSide * 0.08, Math.max(W, H) * 0.006);
      const bandLines = bandedSides
        .map((side) => {
          if (side === 'T') {
            return `<rect x="${p.x + strokeBase}" y="${p.y + strokeBase}" width="${Math.max(0, p.width - strokeBase * 2)}" height="${bandThick}" fill="#fbbf24" opacity="0.92" pointer-events="none" />`;
          }
          if (side === 'B') {
            return `<rect x="${p.x + strokeBase}" y="${p.y + p.height - bandThick - strokeBase}" width="${Math.max(0, p.width - strokeBase * 2)}" height="${bandThick}" fill="#fbbf24" opacity="0.92" pointer-events="none" />`;
          }
          if (side === 'L') {
            return `<rect x="${p.x + strokeBase}" y="${p.y + strokeBase}" width="${bandThick}" height="${Math.max(0, p.height - strokeBase * 2)}" fill="#fbbf24" opacity="0.92" pointer-events="none" />`;
          }
          return `<rect x="${p.x + p.width - bandThick - strokeBase}" y="${p.y + strokeBase}" width="${bandThick}" height="${Math.max(0, p.height - strokeBase * 2)}" fill="#fbbf24" opacity="0.92" pointer-events="none" />`;
        })
        .join('');

      // Grain indicator arrow when grain-locked
      let grainSvg = '';
      if (showGrain && !p.allowRotate && minSide >= Math.max(W, H) * 0.025) {
        const gLen = Math.min(p.width * 0.34, Math.max(W, H) * 0.065);
        const gx1 = cx - gLen / 2;
        const gx2 = cx + gLen / 2;
        const gy = p.y + p.height - Math.min(p.height * 0.16, fontSize * 1.15);
        const ah = Math.min(fontSize * 0.45, gLen * 0.25);
        grainSvg = `
          <g class="svg-grain" opacity="0.82" pointer-events="none">
            <line x1="${gx1}" y1="${gy}" x2="${gx2}" y2="${gy}" stroke="var(--canvas-text)" stroke-width="${strokeBase * 1.1}" />
            <polyline points="${gx2 - ah},${gy - ah * 0.7} ${gx2},${gy} ${gx2 - ah},${gy + ah * 0.7}" fill="none" stroke="var(--canvas-text)" stroke-width="${strokeBase * 1.1}" />
          </g>`;
      }

      // Label & dimension text
      let textSvg = '';
      if (showLabels && minSide >= Math.max(W, H) * 0.014) {
        const showSub = showDimensions && p.height >= fontSize * 2.6 && p.width >= subSize * 5;
        const rotBadge = p.rotated ? ' ↻' : '';
        textSvg = `
          <text x="${cx}" y="${showSub ? cy - subSize * 0.52 : cy}" font-size="${fontSize}" font-weight="700" fill="var(--canvas-text)" text-anchor="middle" dominant-baseline="middle" pointer-events="none">${esc(labelText)}${rotBadge}</text>
          ${
            showSub
              ? `<text x="${cx}" y="${cy + fontSize * 0.72}" font-size="${subSize}" fill="var(--canvas-subtext)" text-anchor="middle" dominant-baseline="middle" font-family="var(--font-mono)" pointer-events="none">${esc(dimText)}</text>`
              : ''
          }`;
      }

      return `
        <g class="svg-part" data-placement-index="${idx}">
          <rect
            x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"
            fill="${p.color}" fill-opacity="0.22"
            stroke="${p.color}" stroke-width="${strokeBase * 1.8}"
            rx="${strokeBase * 1.2}"
            class="svg-part-rect"
          />
          ${bandLines}
          ${textSvg}
          ${grainSvg}
        </g>`;
    })
    .join('');

  // Dimension callout rulers
  const dimRulers = showDimensions
    ? `
      <g class="svg-rulers" pointer-events="none">
        <line x1="0" y1="${-pad * 0.48}" x2="${W}" y2="${-pad * 0.48}" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <line x1="0" y1="${-pad * 0.68}" x2="0" y2="${-pad * 0.25}" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <line x1="${W}" y1="${-pad * 0.68}" x2="${W}" y2="${-pad * 0.25}" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <text x="${W / 2}" y="${-pad * 0.62}" font-size="${dimFont}" font-family="var(--font-mono)" fill="var(--text-secondary)" text-anchor="middle">${formatDim(W, unit)} ${unit}</text>

        <line x1="${-pad * 0.48}" y1="0" x2="${-pad * 0.48}" y2="${H}" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <line x1="${-pad * 0.68}" y1="0" x2="${-pad * 0.25}" y2="0" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <line x1="${-pad * 0.68}" y1="${H}" x2="${-pad * 0.25}" y2="${H}" stroke="var(--text-muted)" stroke-width="${strokeBase}" />
        <text x="${-pad * 0.62}" y="${H / 2}" font-size="${dimFont}" font-family="var(--font-mono)" fill="var(--text-secondary)" text-anchor="middle" transform="rotate(-90 ${-pad * 0.62} ${H / 2})">${formatDim(H, unit)} ${unit}</text>
      </g>`
    : '';

  const trimSvg =
    trim > 0
      ? `<rect x="${trim}" y="${trim}" width="${W - 2 * trim}" height="${H - 2 * trim}" fill="none" stroke="var(--accent-sky)" stroke-opacity="0.55" stroke-width="${strokeBase * 1.2}" stroke-dasharray="${strokeBase * 6},${strokeBase * 4}" />`
      : '';

  // Calculate responsive display dimensions scaled by zoom
  const aspect = vbW / vbH;
  const baseMaxH = 520;
  const baseMaxW = 760;
  let dispW = baseMaxW;
  let dispH = dispW / aspect;
  if (dispH > baseMaxH) {
    dispH = baseMaxH;
    dispW = dispH * aspect;
  }
  const scaledW = Math.round(dispW * zoom);
  const scaledH = Math.round(dispH * zoom);

  const patId = `kcGrid_${sheet.sheetIndex}`;

  container.innerHTML = `
    <div class="svg-stage" style="width:${scaledW}px;height:${scaledH}px;">
      <svg xmlns="http://www.w3.org/2000/svg"
           viewBox="${vbX} ${vbY} ${vbW} ${vbH}"
           width="${scaledW}" height="${scaledH}"
           class="sheet-svg"
           role="img"
           aria-label="Sheet ${sheet.sheetIndex} cut layout (${formatDim(W, unit)} by ${formatDim(H, unit)} ${unit})">
        <defs>
          <pattern id="${patId}" width="${gridStep}" height="${gridStep}" patternUnits="userSpaceOnUse">
            <path d="M ${gridStep} 0 L 0 0 0 ${gridStep}" fill="none" stroke="var(--canvas-grid)" stroke-width="${strokeBase * 0.7}" />
          </pattern>
        </defs>
        ${dimRulers}
        <rect x="0" y="0" width="${W}" height="${H}" fill="var(--canvas-sheet-bg)" stroke="var(--canvas-sheet-border)" stroke-width="${strokeBase * 2}" />
        <rect x="0" y="0" width="${W}" height="${H}" fill="url(#${patId})" />
        ${trimSvg}
        ${kerfSvg}
        ${partsSvg}
      </svg>
    </div>`;

  // Wire hover tooltips cleanly
  if (tooltipEl) {
    const partNodes = container.querySelectorAll('.svg-part');
    partNodes.forEach((node) => {
      node.addEventListener('mouseenter', (ev) => {
        const idx = Number(node.getAttribute('data-placement-index'));
        const p = sheet.placements[idx];
        if (!p) return;
        const areaStr = formatArea(p.width * p.height, unit);
        tooltipEl.innerHTML = `
          <div class="tt-title">${esc(p.label)}${p.totalQty > 1 ? ` (#${p.instanceNum}/${p.totalQty})` : ''}</div>
          <div class="tt-row"><span>Placed Size:</span><strong>${formatDim(p.width, unit)} × ${formatDim(p.height, unit)} ${unit}</strong></div>
          <div class="tt-row"><span>Origin (X, Y):</span><span>${formatDim(p.x, unit)}, ${formatDim(p.y, unit)} ${unit}</span></div>
          <div class="tt-row"><span>Orientation:</span><span>${p.rotated ? 'Rotated 90°' : !p.allowRotate ? 'Grain-Locked →' : 'Standard'}</span></div>
          <div class="tt-row"><span>Edge Banding:</span><span>${p.edges || 'None'}</span></div>
          <div class="tt-row"><span>Area:</span><span>${areaStr}</span></div>
          ${p.materialNote ? `<div class="tt-note">${esc(p.materialNote)}</div>` : ''}
        `;
        tooltipEl.hidden = false;
        positionTooltip(tooltipEl, ev);
      });
      node.addEventListener('mousemove', (ev) => positionTooltip(tooltipEl, ev));
      node.addEventListener('mouseleave', () => {
        tooltipEl.hidden = true;
      });
    });
  }
}

function positionTooltip(el, ev) {
  const offset = 14;
  let left = ev.clientX + offset;
  let top = ev.clientY + offset;
  const rect = el.getBoundingClientRect();
  if (left + rect.width > window.innerWidth - 12) {
    left = ev.clientX - rect.width - offset;
  }
  if (top + rect.height > window.innerHeight - 12) {
    top = ev.clientY - rect.height - offset;
  }
  el.style.left = `${Math.max(8, left)}px`;
  el.style.top = `${Math.max(8, top)}px`;
}
