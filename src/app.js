// KerfCraft Studio — Main Application Controller
import { CONFIG } from './config.js';
import { PRESETS, getPresetById } from './core/presets.js';
import {
  convertValue,
  formatCurrency,
  formatDim,
  formatLinearTotal,
  formatArea,
} from './core/units.js';
import { parsePartsCsv, exportPartsCsv, normalizeEdges } from './core/csv.js';
import { packSheets, verifyPackingResult } from './packer/guillotine.js';
import { calculateShopQuote } from './pricing/quoteEngine.js';
import { exportSheetToSvg } from './exporters/svgExporter.js';
import { exportSheetToDxf } from './exporters/dxfExporter.js';
import {
  buildThermalTicketInnerHtml,
  exportThermalTicketHtml,
  buildClientQuoteInnerHtml,
  exportClientQuoteHtml,
} from './exporters/quoteExporter.js';
import { buildJobPackZip } from './exporters/jobPack.js';
import {
  getLicenseState,
  isProActive,
  activateLicense,
  deactivateLicense,
} from './licensing/license.js';
import { renderSheetCanvas } from './ui/sheetCanvas.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

let state = loadInitialState();
let packResult = null;
let quoteResult = null;
let uiState = {
  activeTab: 'optimizer',
  activeSheetIndex: 0,
  zoom: 1,
  showLabels: true,
  showGrain: true,
  showKerfLines: true,
  showDimensions: true,
  previewDoc: 'ticket', // 'ticket' | 'quote'
  codePreviewKind: 'svg', // 'svg' | 'dxf'
};

function loadInitialState() {
  try {
    const saved = localStorage.getItem(CONFIG.STORAGE_KEYS.STATE);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.sheet && Array.isArray(parsed.parts) && parsed.pricing) {
        return parsed;
      }
    }
  } catch {
    // fallback to default preset
  }
  const preset = getPresetById(PRESETS[0].id);
  return {
    presetId: preset.id,
    unit: preset.unit,
    sheet: preset.sheet,
    parts: preset.parts,
    pricing: preset.pricing,
  };
}

function persistState() {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.STATE, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

function applyTheme(theme) {
  const mode = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', mode);
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.THEME, mode);
  } catch {
    // ignore
  }
  const btn = $('#btn-theme');
  if (btn) {
    btn.textContent = mode === 'dark' ? '☀ Light' : '☾ Dark';
    btn.setAttribute('aria-label', `Switch to ${mode === 'dark' ? 'light' : 'dark'} theme`);
  }
}

function initTheme() {
  let saved = 'dark';
  try {
    saved = localStorage.getItem(CONFIG.STORAGE_KEYS.THEME) || 'dark';
  } catch {
    // ignore
  }
  applyTheme(saved);
}

function showToast(msg, variant = 'info') {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast show toast-${variant}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.className = 'toast';
  }, 3200);
}

function triggerDownload(filename, content, mimeType = 'application/octet-stream') {
  const blob =
    content instanceof Uint8Array
      ? new Blob([content], { type: mimeType })
      : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openPrintableWindow(htmlContent) {
  const win = window.open('', '_blank', 'width=880,height=760');
  if (!win) {
    showToast('Popup blocked — downloading HTML file instead.', 'warn');
    return false;
  }
  win.document.open();
  win.document.write(htmlContent);
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
  return true;
}

function requirePro(featureName, actionFn) {
  if (isProActive()) {
    actionFn();
    return true;
  }
  openLicenseModal(featureName);
  return false;
}

function recomputeAndRender() {
  packResult = packSheets(state.sheet, state.parts, state.unit);
  quoteResult = calculateShopQuote(packResult, state.pricing);

  if (uiState.activeSheetIndex >= packResult.sheets.length) {
    uiState.activeSheetIndex = Math.max(0, packResult.sheets.length - 1);
  }

  persistState();
  renderHeaderState();
  renderSheetInputs();
  renderPartsList();
  renderOptimizerWorkspace();
  renderPricingTab();
  renderExportTab();
}

function renderHeaderState() {
  const lic = getLicenseState();
  const proBtn = $('#btn-pro-status');
  if (proBtn) {
    if (lic.active) {
      proBtn.textContent = '★ Pro Active';
      proBtn.classList.add('is-pro');
    } else {
      proBtn.textContent = `Unlock Pro · $${CONFIG.PRICING.SOLO_PRICE_USD}`;
      proBtn.classList.remove('is-pro');
    }
  }

  const presetSel = $('#preset-select');
  if (presetSel && presetSel.value !== state.presetId) {
    presetSel.value = state.presetId || '';
  }

  $$('.unit-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.unit === state.unit);
  });
}

function renderSheetInputs() {
  const s = state.sheet;
  const unit = state.unit;
  setValIfNotFocused('#input-sheet-width', s.sheetWidth);
  setValIfNotFocused('#input-sheet-height', s.sheetHeight);
  setValIfNotFocused('#input-kerf', s.kerf);
  setValIfNotFocused('#input-trim', s.trimMargin);
  setValIfNotFocused('#input-material-name', s.materialName);

  $$('.unit-suffix').forEach((el) => {
    el.textContent = unit;
  });

  // Update kerf preset chips labels for unit
  const chips = [
    { id: '#kerf-chip-laser', mm: 0.2, label: unit === 'in' ? '0.008" Laser' : '0.2mm Laser' },
    { id: '#kerf-chip-saw', mm: 3.2, label: unit === 'in' ? '0.125" Saw' : '3.2mm Saw' },
    { id: '#kerf-chip-cnc', mm: 6.35, label: unit === 'in' ? '0.25" CNC' : '6.35mm CNC' },
  ];
  chips.forEach((c) => {
    const btn = $(c.id);
    if (btn) {
      btn.textContent = c.label;
      btn.dataset.val = convertValue(c.mm, 'mm', unit);
    }
  });
}

function setValIfNotFocused(selector, value) {
  const el = $(selector);
  if (!el) return;
  if (document.activeElement !== el) {
    el.value = value ?? '';
  }
}

function renderPartsList() {
  const tbody = $('#parts-tbody');
  if (!tbody) return;

  if (!state.parts.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty-row">No parts yet. Add a part below or load a preset.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.parts
    .map((p, idx) => {
      const edges = normalizeEdges(p.edges);
      return `
        <tr data-part-idx="${idx}">
          <td>
            <input type="text" class="part-in part-in-label" data-field="label" value="${escAttr(p.label)}" aria-label="Part label" />
          </td>
          <td>
            <input type="number" step="any" min="0.01" class="part-in part-in-num" data-field="width" value="${p.width}" aria-label="Width" />
          </td>
          <td>
            <input type="number" step="any" min="0.01" class="part-in part-in-num" data-field="height" value="${p.height}" aria-label="Height" />
          </td>
          <td>
            <input type="number" step="1" min="1" max="500" class="part-in part-in-qty" data-field="qty" value="${p.qty}" aria-label="Quantity" />
          </td>
          <td>
            <div class="part-flags">
              <button type="button" class="flag-btn ${p.allowRotate ? 'flag-rot' : 'flag-grain'}" data-action="toggle-rotate" title="${p.allowRotate ? 'Rotation Allowed (click to Grain-Lock)' : 'Grain-Locked (click to allow 90° rotation)'}">
                ${p.allowRotate ? '↻ Free' : '→ Lock'}
              </button>
              <input type="text" class="part-in part-in-edges" data-field="edges" value="${escAttr(edges)}" placeholder="TBLR" maxlength="4" title="Edge banding sides: T, B, L, R" aria-label="Edge banding" />
            </div>
          </td>
          <td class="part-actions">
            <button type="button" class="icon-btn danger" data-action="delete-part" title="Remove part" aria-label="Remove ${escAttr(p.label)}">×</button>
          </td>
        </tr>`;
    })
    .join('');

  $('#parts-count-badge').textContent = `${state.parts.length} types · ${state.parts.reduce((s, p) => s + (Number(p.qty) || 0), 0)} pcs`;
}

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderOptimizerWorkspace() {
  const m = packResult.metrics;
  const unit = packResult.unit;

  $('#kpi-sheets').textContent = String(m.sheetsUsed);
  $('#kpi-util').textContent = `${m.utilizationPct.toFixed(1)}%`;
  $('#kpi-util-bar').style.width = `${Math.min(100, Math.max(0, m.utilizationPct))}%`;
  $('#kpi-waste').textContent = `${m.wastePct.toFixed(1)}%`;
  $('#kpi-cutlen').textContent = formatLinearTotal(m.totalLinearCutLength, unit);
  $('#kpi-edgeband').textContent = formatLinearTotal(m.totalEdgeBandingLength, unit);
  $('#kpi-parts-placed').textContent = `${m.placedCount} parts · ${formatArea(m.totalPartArea, unit)}`;

  // Unplaced warnings
  const warnBox = $('#unplaced-warning');
  if (packResult.unplacedParts.length > 0) {
    warnBox.hidden = false;
    warnBox.innerHTML = `
      <strong>⚠ ${packResult.unplacedParts.length} part type(s) could not fit on the stock sheet:</strong>
      <ul>${packResult.unplacedParts
        .map(
          (u) =>
            `<li><strong>${escAttr(u.label)}</strong> (${formatDim(u.width, unit)}×${formatDim(u.height, unit)} ${unit}, qty ${u.qty}) — ${escAttr(u.reason)}</li>`
        )
        .join('')}</ul>`;
  } else {
    warnBox.hidden = true;
    warnBox.innerHTML = '';
  }

  // Sheet pagination
  const totalSheets = packResult.sheets.length;
  const curSheet = packResult.sheets[uiState.activeSheetIndex] || null;
  $('#sheet-counter').textContent =
    totalSheets > 0 ? `Sheet ${uiState.activeSheetIndex + 1} of ${totalSheets}` : 'No Sheets';
  $('#btn-prev-sheet').disabled = uiState.activeSheetIndex <= 0;
  $('#btn-next-sheet').disabled = uiState.activeSheetIndex >= totalSheets - 1;

  const pillsEl = $('#sheet-pills');
  pillsEl.innerHTML = packResult.sheets
    .map(
      (s, i) => `
      <button type="button" class="sheet-pill ${i === uiState.activeSheetIndex ? 'active' : ''}" data-sheet-idx="${i}">
        #${s.sheetIndex} · ${s.metrics.utilizationPct.toFixed(0)}%
      </button>`
    )
    .join('');

  $('#sheet-meta-line').textContent = curSheet
    ? `Sheet #${curSheet.sheetIndex}: ${curSheet.metrics.partCount} parts · ${curSheet.metrics.utilizationPct.toFixed(1)}% yield · Kerf ${formatDim(curSheet.kerf, unit)} ${unit} · Strategy ${packResult.strategyUsed}`
    : 'Configure sheet dimensions and add parts to generate an optimized cut map.';

  $('#zoom-level').textContent = `${Math.round(uiState.zoom * 100)}%`;

  renderSheetCanvas($('#sheet-canvas-host'), $('#canvas-tooltip'), curSheet, {
    unit,
    zoom: uiState.zoom,
    showLabels: uiState.showLabels,
    showGrain: uiState.showGrain,
    showKerfLines: uiState.showKerfLines,
    showDimensions: uiState.showDimensions,
  });
}

function renderPricingTab() {
  const p = state.pricing;
  const q = quoteResult;
  const cur = q.currency;

  setValIfNotFocused('#price-shop-name', p.shopName);
  setValIfNotFocused('#price-project-name', p.projectName);
  setValIfNotFocused('#price-quote-num', p.quoteNumber);
  setValIfNotFocused('#price-lead-time', p.leadTime);
  setValIfNotFocused('#price-currency', p.currency);
  setValIfNotFocused('#price-sheet-cost', p.costPerSheet);
  setValIfNotFocused('#price-machine-rate', p.machineRatePerHr);
  setValIfNotFocused('#price-cut-speed', p.cutSpeedMmPerMin);
  setValIfNotFocused('#price-labor-hrs', p.laborHours);
  setValIfNotFocused('#price-labor-rate', p.laborRatePerHr);
  setValIfNotFocused('#price-extras', p.extrasCost);
  setValIfNotFocused('#price-overhead', p.overheadPct);
  setValIfNotFocused('#price-margin', p.targetMarginPct);

  $('#auto-runtime-badge').textContent = `Auto runtime: ${q.machineMinutes.toFixed(1)} min (${(q.totalLinearCutLengthMm / 1000).toFixed(2)} m cut)`;

  $('#quote-hero-price').textContent = formatCurrency(q.recommendedQuote, cur);
  $('#quote-hero-margin').textContent = `${q.effectiveMarginPct.toFixed(1)}% gross margin · ${q.markupPct.toFixed(1)}% markup`;
  $('#quote-kpi-cogs').textContent = formatCurrency(q.totalCogs, cur);
  $('#quote-kpi-profit').textContent = formatCurrency(q.netProfit, cur);
  $('#quote-kpi-persheet').textContent = formatCurrency(q.profitPerSheet, cur);

  $('#bd-material').textContent = formatCurrency(q.materialCost, cur);
  $('#bd-machine').textContent = formatCurrency(q.machineCost, cur);
  $('#bd-labor').textContent = formatCurrency(q.laborCost, cur);
  $('#bd-extras').textContent = formatCurrency(q.extrasCost, cur);
  $('#bd-overhead').textContent = formatCurrency(q.overheadCost, cur);
  $('#bd-cogs').textContent = formatCurrency(q.totalCogs, cur);
  $('#bd-profit').textContent = formatCurrency(q.netProfit, cur);
  $('#bd-total').textContent = formatCurrency(q.recommendedQuote, cur);

  // Stacked cost composition bar
  const denom = Math.max(q.recommendedQuote, 0.01);
  $('#bar-seg-mat').style.width = `${(q.materialCost / denom) * 100}%`;
  $('#bar-seg-mach').style.width = `${((q.machineCost + q.laborCost) / denom) * 100}%`;
  $('#bar-seg-ovh').style.width = `${((q.extrasCost + q.overheadCost) / denom) * 100}%`;
  $('#bar-seg-prof').style.width = `${(q.netProfit / denom) * 100}%`;

  // Live preview (80mm Thermal Cut-Ticket OR Client Quote)
  $$('.doc-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.doc === uiState.previewDoc);
  });
  const previewHost = $('#doc-preview-host');
  if (previewHost) {
    if (uiState.previewDoc === 'ticket') {
      previewHost.className = 'doc-preview-host preview-thermal';
      previewHost.innerHTML = buildThermalTicketInnerHtml(packResult, q);
    } else {
      previewHost.className = 'doc-preview-host preview-quote';
      previewHost.innerHTML = buildClientQuoteInnerHtml(packResult, q);
    }
  }
}

function renderExportTab() {
  const pro = isProActive();
  const m = packResult.metrics;
  const curSheet = packResult.sheets[uiState.activeSheetIndex] || packResult.sheets[0] || null;

  $('#export-summary-sheets').textContent = String(m.sheetsUsed);
  $('#export-summary-parts').textContent = String(m.placedCount);
  $('#export-summary-kerf').textContent = `${formatDim(packResult.config.kerf, packResult.unit)} ${packResult.unit}`;
  $('#export-summary-unit').textContent = packResult.unit === 'in' ? 'Imperial (in)' : 'Metric (mm)';

  $$('.pro-lock-badge').forEach((el) => {
    el.textContent = pro ? 'PRO UNLOCKED' : 'PRO · $19';
    el.classList.toggle('unlocked', pro);
  });

  // Live SVG/DXF code inspector preview
  $$('.code-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kind === uiState.codePreviewKind);
  });
  const pre = $('#export-code-preview');
  if (pre) {
    if (!curSheet) {
      pre.textContent = '// Add parts to inspect generated Laser/CNC SVG and AutoCAD DXF R12 output.';
    } else if (uiState.codePreviewKind === 'svg') {
      const svg = exportSheetToSvg(curSheet, packResult.unit, { projectName: state.pricing.projectName });
      const lines = svg.split('\n');
      pre.textContent = lines.slice(0, 38).join('\n') + (lines.length > 38 ? `\n... (${lines.length} total lines)` : '');
    } else {
      const dxf = exportSheetToDxf(curSheet, packResult.unit);
      const lines = dxf.split(/\r?\n/);
      pre.textContent = lines.slice(0, 44).join('\n') + (lines.length > 44 ? `\n... (${lines.length} total lines)` : '');
    }
  }
}

function switchTab(tabId) {
  uiState.activeTab = tabId;
  $$('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  $$('.tab-panel').forEach((panel) => {
    panel.hidden = panel.id !== `tab-${tabId}`;
  });
  if (tabId === 'pricing') renderPricingTab();
  if (tabId === 'export') renderExportTab();
}

function switchUnit(newUnit) {
  if (newUnit === state.unit) return;
  const oldUnit = state.unit;
  state.sheet.sheetWidth = convertValue(state.sheet.sheetWidth, oldUnit, newUnit);
  state.sheet.sheetHeight = convertValue(state.sheet.sheetHeight, oldUnit, newUnit);
  state.sheet.kerf = convertValue(state.sheet.kerf, oldUnit, newUnit);
  state.sheet.trimMargin = convertValue(state.sheet.trimMargin, oldUnit, newUnit);
  state.parts = state.parts.map((p) => ({
    ...p,
    width: convertValue(p.width, oldUnit, newUnit),
    height: convertValue(p.height, oldUnit, newUnit),
  }));
  state.unit = newUnit;
  recomputeAndRender();
  showToast(`Switched workspace to ${newUnit === 'in' ? 'Imperial (inches)' : 'Metric (mm)'}`, 'info');
}

function loadPreset(presetId) {
  const preset = getPresetById(presetId);
  state = {
    presetId: preset.id,
    unit: preset.unit,
    sheet: preset.sheet,
    parts: preset.parts,
    pricing: preset.pricing,
  };
  uiState.activeSheetIndex = 0;
  uiState.zoom = 1;
  recomputeAndRender();
  showToast(`Loaded preset: ${preset.name}`, 'success');
}

function openLicenseModal(featureName = '') {
  const modal = $('#license-modal');
  if (!modal) return;
  const lic = getLicenseState();
  const reasonEl = $('#modal-feature-note');
  if (reasonEl) {
    if (featureName && !lic.active) {
      reasonEl.textContent = `"${featureName}" is included in KerfCraft Studio Pro ($${CONFIG.PRICING.SOLO_PRICE_USD} one-time, zero subscriptions).`;
      reasonEl.hidden = false;
    } else {
      reasonEl.hidden = true;
    }
  }

  $('#license-active-panel').hidden = !lic.active;
  $('#license-form-panel').hidden = lic.active;
  if (lic.active) {
    $('#active-plan-label').textContent = lic.plan;
    $('#active-key-label').textContent = lic.key;
  } else {
    $('#license-key-input').value = '';
    $('#license-error-msg').hidden = true;
    const hint = $('#demo-key-hint');
    if (hint) {
      hint.hidden = !CONFIG.ALLOW_OFFLINE_DEMO_KEY;
      hint.innerHTML = `Offline demo key enabled: <code>${CONFIG.OFFLINE_DEMO_KEY}</code>`;
    }
  }

  modal.hidden = false;
}

function closeLicenseModal() {
  const modal = $('#license-modal');
  if (modal) modal.hidden = true;
}

function openCsvModal() {
  $('#csv-textarea').value = exportPartsCsv(state.parts);
  $('#csv-errors').hidden = true;
  $('#csv-modal').hidden = false;
}

function closeCsvModal() {
  $('#csv-modal').hidden = true;
}

function slugify(str) {
  return String(str || 'kerfcraft-job')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'kerfcraft-job';
}

function wireEvents() {
  // Populate preset selector
  const presetSel = $('#preset-select');
  presetSel.innerHTML = PRESETS.map(
    (p) => `<option value="${p.id}">${p.name} (${p.unit})</option>`
  ).join('');
  presetSel.value = state.presetId;
  presetSel.addEventListener('change', (e) => loadPreset(e.target.value));

  // Unit toggle
  $$('.unit-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchUnit(btn.dataset.unit));
  });

  // Theme toggle
  $('#btn-theme').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  // Tab navigation
  $$('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // License modal controls
  $('#btn-pro-status').addEventListener('click', () => openLicenseModal());
  $('#btn-close-license').addEventListener('click', closeLicenseModal);
  $('#license-modal').addEventListener('click', (e) => {
    if (e.target.id === 'license-modal') closeLicenseModal();
  });

  $('#btn-activate-license').addEventListener('click', async () => {
    const key = $('#license-key-input').value;
    const errEl = $('#license-error-msg');
    errEl.hidden = true;
    const res = await activateLicense(key);
    if (res.ok) {
      showToast(`Activated ${res.state.plan}!`, 'success');
      renderHeaderState();
      renderExportTab();
      openLicenseModal(); // refresh to show active panel
    } else {
      errEl.textContent = res.error;
      errEl.hidden = false;
    }
  });

  $('#btn-deactivate-license').addEventListener('click', () => {
    deactivateLicense();
    showToast('License deactivated. Switched to Free tier.', 'info');
    renderHeaderState();
    renderExportTab();
    openLicenseModal();
  });

  // Sheet inputs
  const sheetBindings = [
    ['#input-sheet-width', 'sheetWidth', true],
    ['#input-sheet-height', 'sheetHeight', true],
    ['#input-kerf', 'kerf', true],
    ['#input-trim', 'trimMargin', true],
    ['#input-material-name', 'materialName', false],
  ];
  sheetBindings.forEach(([sel, key, isNum]) => {
    $(sel).addEventListener('input', (e) => {
      state.sheet[key] = isNum ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
      recomputeAndRender();
    });
  });

  // Kerf quick chips
  $$('.kerf-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sheet.kerf = Number(btn.dataset.val) || 0;
      $('#input-kerf').value = state.sheet.kerf;
      recomputeAndRender();
      showToast(`Kerf set to ${state.sheet.kerf} ${state.unit}`, 'info');
    });
  });

  // Parts table delegated edits & actions
  $('#parts-tbody').addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-part-idx]');
    if (!tr) return;
    const idx = Number(tr.dataset.partIdx);
    const field = e.target.dataset.field;
    if (!state.parts[idx] || !field) return;

    if (field === 'width' || field === 'height') {
      const val = Number(e.target.value);
      if (val > 0) state.parts[idx][field] = val;
    } else if (field === 'qty') {
      const val = Math.max(1, Math.round(Number(e.target.value) || 1));
      state.parts[idx].qty = val;
    } else if (field === 'edges') {
      state.parts[idx].edges = normalizeEdges(e.target.value);
    } else {
      state.parts[idx][field] = e.target.value;
    }
    recomputeAndRender();
  });

  $('#parts-tbody').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const tr = btn.closest('tr[data-part-idx]');
    const idx = Number(tr.dataset.partIdx);
    if (!state.parts[idx]) return;

    if (btn.dataset.action === 'delete-part') {
      const removed = state.parts.splice(idx, 1)[0];
      recomputeAndRender();
      showToast(`Removed "${removed.label}"`, 'info');
    } else if (btn.dataset.action === 'toggle-rotate') {
      state.parts[idx].allowRotate = !state.parts[idx].allowRotate;
      recomputeAndRender();
    }
  });

  // Add part form
  $('#add-part-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = $('#new-part-label').value.trim() || `Part ${state.parts.length + 1}`;
    const width = Number($('#new-part-width').value);
    const height = Number($('#new-part-height').value);
    const qty = Math.max(1, Math.round(Number($('#new-part-qty').value) || 1));
    const allowRotate = $('#new-part-rotate').checked;
    const edges = normalizeEdges($('#new-part-edges').value);

    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      showToast('Enter positive width and height values.', 'warn');
      return;
    }

    state.parts.push({
      id: `p_${Date.now()}`,
      label,
      width,
      height,
      qty,
      allowRotate,
      edges,
      materialNote: '',
    });

    $('#new-part-label').value = '';
    $('#new-part-width').value = '';
    $('#new-part-height').value = '';
    $('#new-part-qty').value = '1';
    $('#new-part-edges').value = '';
    recomputeAndRender();
    showToast(`Added "${label}" (${qty}×)`, 'success');
  });

  // CSV Modal & Export
  $('#btn-open-csv').addEventListener('click', openCsvModal);
  $('#btn-close-csv').addEventListener('click', closeCsvModal);
  $('#csv-modal').addEventListener('click', (e) => {
    if (e.target.id === 'csv-modal') closeCsvModal();
  });
  $('#btn-apply-csv').addEventListener('click', () => {
    const res = parsePartsCsv($('#csv-textarea').value);
    if (res.parts.length === 0) {
      const errEl = $('#csv-errors');
      errEl.textContent = res.errors.join(' ') || 'No valid parts found.';
      errEl.hidden = false;
      return;
    }
    state.parts = res.parts;
    closeCsvModal();
    recomputeAndRender();
    showToast(`Imported ${res.parts.length} part rows from CSV.`, 'success');
  });
  $('#csv-file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('#csv-textarea').value = String(reader.result || '');
    };
    reader.readAsText(file);
  });
  $('#btn-export-csv-quick').addEventListener('click', () => {
    triggerDownload(`${slugify(state.pricing.projectName)}-cut-list.csv`, exportPartsCsv(state.parts), 'text/csv');
    showToast('Downloaded cut-list.csv', 'success');
  });

  // Sheet Pagination & Zoom & Layer toggles
  $('#btn-prev-sheet').addEventListener('click', () => {
    if (uiState.activeSheetIndex > 0) {
      uiState.activeSheetIndex -= 1;
      renderOptimizerWorkspace();
      renderExportTab();
    }
  });
  $('#btn-next-sheet').addEventListener('click', () => {
    if (uiState.activeSheetIndex < packResult.sheets.length - 1) {
      uiState.activeSheetIndex += 1;
      renderOptimizerWorkspace();
      renderExportTab();
    }
  });
  $('#sheet-pills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-sheet-idx]');
    if (!btn) return;
    uiState.activeSheetIndex = Number(btn.dataset.sheetIdx);
    renderOptimizerWorkspace();
    renderExportTab();
  });
  $('#btn-zoom-in').addEventListener('click', () => {
    uiState.zoom = Math.min(2.5, Number((uiState.zoom + 0.2).toFixed(2)));
    renderOptimizerWorkspace();
  });
  $('#btn-zoom-out').addEventListener('click', () => {
    uiState.zoom = Math.max(0.5, Number((uiState.zoom - 0.2).toFixed(2)));
    renderOptimizerWorkspace();
  });
  $('#btn-zoom-reset').addEventListener('click', () => {
    uiState.zoom = 1;
    renderOptimizerWorkspace();
  });

  const layerChecks = [
    ['#chk-labels', 'showLabels'],
    ['#chk-grain', 'showGrain'],
    ['#chk-kerf', 'showKerfLines'],
    ['#chk-dims', 'showDimensions'],
  ];
  layerChecks.forEach(([sel, prop]) => {
    $(sel).addEventListener('change', (e) => {
      uiState[prop] = e.target.checked;
      renderOptimizerWorkspace();
    });
  });

  // Quick export buttons in Optimizer tab
  $('#btn-quick-svg').addEventListener('click', downloadCurrentSheetSvg);
  $('#btn-quick-pro-export').addEventListener('click', () => switchTab('export'));

  // Pricing inputs
  const pricingBindings = [
    ['#price-shop-name', 'shopName', false],
    ['#price-project-name', 'projectName', false],
    ['#price-quote-num', 'quoteNumber', false],
    ['#price-lead-time', 'leadTime', false],
    ['#price-currency', 'currency', false],
    ['#price-sheet-cost', 'costPerSheet', true],
    ['#price-machine-rate', 'machineRatePerHr', true],
    ['#price-cut-speed', 'cutSpeedMmPerMin', true],
    ['#price-labor-hrs', 'laborHours', true],
    ['#price-labor-rate', 'laborRatePerHr', true],
    ['#price-extras', 'extrasCost', true],
    ['#price-overhead', 'overheadPct', true],
    ['#price-margin', 'targetMarginPct', true],
  ];
  pricingBindings.forEach(([sel, key, isNum]) => {
    const evt = sel === '#price-currency' ? 'change' : 'input';
    $(sel).addEventListener(evt, (e) => {
      state.pricing[key] = isNum ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
      recomputeAndRender();
    });
  });

  // Pricing preview tabs & print/download
  $$('.doc-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.previewDoc = btn.dataset.doc;
      renderPricingTab();
    });
  });

  $('#btn-print-doc').addEventListener('click', () => {
    const label = uiState.previewDoc === 'ticket' ? '80mm Thermal Cut-Ticket Print' : 'White-Label Client Quote Print';
    requirePro(label, () => {
      const html =
        uiState.previewDoc === 'ticket'
          ? exportThermalTicketHtml(packResult, quoteResult)
          : exportClientQuoteHtml(packResult, quoteResult);
      if (!openPrintableWindow(html)) {
        triggerDownload(
          `${slugify(state.pricing.projectName)}-${uiState.previewDoc}.html`,
          html,
          'text/html'
        );
      }
    });
  });

  $('#btn-download-doc').addEventListener('click', () => {
    const label = uiState.previewDoc === 'ticket' ? '80mm Thermal Cut-Ticket HTML Export' : 'White-Label Client Quote HTML Export';
    requirePro(label, () => {
      const html =
        uiState.previewDoc === 'ticket'
          ? exportThermalTicketHtml(packResult, quoteResult)
          : exportClientQuoteHtml(packResult, quoteResult);
      const fname =
        uiState.previewDoc === 'ticket'
          ? `${slugify(state.pricing.projectName)}-thermal-ticket-80mm.html`
          : `${slugify(state.pricing.projectName)}-client-quote.html`;
      triggerDownload(fname, html, 'text/html');
      showToast(`Downloaded ${fname}`, 'success');
    });
  });

  // Export Tab actions
  $('#btn-exp-free-svg').addEventListener('click', downloadCurrentSheetSvg);
  $('#btn-exp-free-csv').addEventListener('click', () => {
    triggerDownload(`${slugify(state.pricing.projectName)}-cut-list.csv`, exportPartsCsv(state.parts), 'text/csv');
    showToast('Downloaded cut-list.csv', 'success');
  });

  $('#btn-exp-dxf').addEventListener('click', () => {
    requirePro('AutoCAD DXF R12 Export', () => {
      const curSheet = packResult.sheets[uiState.activeSheetIndex] || packResult.sheets[0];
      if (!curSheet) return showToast('No placed sheets to export.', 'warn');
      const dxf = exportSheetToDxf(curSheet, packResult.unit);
      const fname = `${slugify(state.pricing.projectName)}-sheet-${String(curSheet.sheetIndex).padStart(2, '0')}.dxf`;
      triggerDownload(fname, dxf, 'application/dxf');
      showToast(`Downloaded ${fname}`, 'success');
    });
  });

  $('#btn-exp-all-svg').addEventListener('click', () => {
    requirePro('Multi-Sheet Laser/CNC SVG Pack', () => {
      if (!packResult.sheets.length) return showToast('No placed sheets to export.', 'warn');
      packResult.sheets.forEach((sheet) => {
        const svg = exportSheetToSvg(sheet, packResult.unit, { projectName: state.pricing.projectName });
        const fname = `${slugify(state.pricing.projectName)}-sheet-${String(sheet.sheetIndex).padStart(2, '0')}.svg`;
        triggerDownload(fname, svg, 'image/svg+xml');
      });
      showToast(`Exported ${packResult.sheets.length} SVG sheet(s).`, 'success');
    });
  });

  $('#btn-exp-job-zip').addEventListener('click', () => {
    requirePro('Complete Job Pack (.ZIP)', () => {
      if (!packResult.sheets.length) return showToast('No placed sheets to bundle.', 'warn');
      const zipBytes = buildJobPackZip(packResult, state.parts, quoteResult);
      const fname = `${slugify(state.pricing.projectName)}-job-pack.zip`;
      triggerDownload(fname, zipBytes, 'application/zip');
      showToast(`Downloaded ${fname} (${(zipBytes.length / 1024).toFixed(1)} KB)`, 'success');
    });
  });

  $('#btn-exp-ticket').addEventListener('click', () => {
    requirePro('80mm Thermal Cut-Ticket HTML Export', () => {
      const html = exportThermalTicketHtml(packResult, quoteResult);
      triggerDownload(`${slugify(state.pricing.projectName)}-thermal-ticket-80mm.html`, html, 'text/html');
      showToast('Downloaded 80mm Thermal Cut-Ticket HTML', 'success');
    });
  });

  $('#btn-exp-quote').addEventListener('click', () => {
    requirePro('White-Label Client Quote HTML Export', () => {
      const html = exportClientQuoteHtml(packResult, quoteResult);
      triggerDownload(`${slugify(state.pricing.projectName)}-client-quote.html`, html, 'text/html');
      showToast('Downloaded Client Quote HTML', 'success');
    });
  });

  $$('.code-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.codePreviewKind = btn.dataset.kind;
      renderExportTab();
    });
  });

  // Keyboard shortcuts (1/2/3 tabs, [ / ] sheets, Escape closes modals)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLicenseModal();
      closeCsvModal();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === '1') switchTab('optimizer');
    else if (e.key === '2') switchTab('pricing');
    else if (e.key === '3') switchTab('export');
    else if (e.key === '[') $('#btn-prev-sheet').click();
    else if (e.key === ']') $('#btn-next-sheet').click();
  });
}

function downloadCurrentSheetSvg() {
  const curSheet = packResult.sheets[uiState.activeSheetIndex] || packResult.sheets[0];
  if (!curSheet) {
    showToast('No placed sheet to export.', 'warn');
    return;
  }
  const svg = exportSheetToSvg(curSheet, packResult.unit, { projectName: state.pricing.projectName });
  const fname = `${slugify(state.pricing.projectName)}-sheet-${String(curSheet.sheetIndex).padStart(2, '0')}.svg`;
  triggerDownload(fname, svg, 'image/svg+xml');
  showToast(`Downloaded ${fname}`, 'success');
}

const VALID_TABS = new Set(['optimizer', 'pricing', 'export']);
const VALID_UNITS = new Set(['mm', 'in']);

function applyUrlParams() {
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    return;
  }

  const presetParam = params.get('preset');
  if (presetParam && PRESETS.some((p) => p.id === presetParam)) {
    const preset = getPresetById(presetParam);
    state = {
      presetId: preset.id,
      unit: preset.unit,
      sheet: preset.sheet,
      parts: preset.parts,
      pricing: preset.pricing,
    };
    uiState.activeSheetIndex = 0;
    uiState.zoom = 1;
  }

  const unitParam = params.get('unit');
  if (unitParam && VALID_UNITS.has(unitParam) && unitParam !== state.unit) {
    const oldUnit = state.unit;
    state.sheet.sheetWidth = convertValue(state.sheet.sheetWidth, oldUnit, unitParam);
    state.sheet.sheetHeight = convertValue(state.sheet.sheetHeight, oldUnit, unitParam);
    state.sheet.kerf = convertValue(state.sheet.kerf, oldUnit, unitParam);
    state.sheet.trimMargin = convertValue(state.sheet.trimMargin, oldUnit, unitParam);
    state.parts = state.parts.map((p) => ({
      ...p,
      width: convertValue(p.width, oldUnit, unitParam),
      height: convertValue(p.height, oldUnit, unitParam),
    }));
    state.unit = unitParam;
  }

  const tabParam = params.get('tab');
  if (tabParam && VALID_TABS.has(tabParam)) {
    uiState.activeTab = tabParam;
  }
}

// Expose deterministic inspection & test API
window.__KERFCRAFT__ = {
  CONFIG,
  PRESETS,
  getState: () => JSON.parse(JSON.stringify(state)),
  getUiState: () => ({ ...uiState }),
  getPackResult: () => packResult,
  getQuoteResult: () => quoteResult,
  loadPreset,
  switchUnit,
  switchTab,
  packSheets,
  verifyPackingResult,
  calculateShopQuote,
  exportSheetToSvg,
  exportSheetToDxf,
  exportThermalTicketHtml,
  exportClientQuoteHtml,
  buildJobPackZip,
  getLicenseState,
  activateLicense,
  deactivateLicense,
};

// Boot
initTheme();
applyUrlParams();
wireEvents();
recomputeAndRender();
if (uiState.activeTab !== 'optimizer') {
  switchTab(uiState.activeTab);
}
