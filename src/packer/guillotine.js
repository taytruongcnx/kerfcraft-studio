// Kerf-Aware 2D Guillotine / Best-Short-Side-Fit (BSSF) Multi-Sheet Bin-Packing Engine
// Guarantees:
// 1. Every placed part lies strictly inside [trimMargin, sheetWidth - trimMargin] x [trimMargin, sheetHeight - trimMargin]
// 2. Every pair of placed parts on the same sheet has >= kerf clearance along at least one axis (X or Y)
// 3. Grain-locked parts (allowRotate === false) strictly preserve their original (width, height) orientation

import { normalizeEdges } from '../core/csv.js';

const EPS = 1e-7;

// Deterministic workshop-friendly part palette
const PART_COLORS = [
  '#f59e0b', // warm amber
  '#10b981', // emerald
  '#38bdf8', // sky blueprint
  '#a78bfa', // soft violet
  '#fb7185', // coral rose
  '#2dd4bf', // teal
  '#fb923c', // workshop orange
  '#60a5fa', // cobalt
  '#34d399', // mint
  '#e879f9', // orchid
  '#facc15', // brass yellow
  '#4ade80', // spruce green
];

function colorForPartKey(key, index) {
  let hash = 0;
  const s = String(key || index);
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return PART_COLORS[hash % PART_COLORS.length];
}

function calcEdgeBandingLength(origW, origH, edgesStr) {
  const e = normalizeEdges(edgesStr);
  let len = 0;
  if (e.includes('T')) len += origW;
  if (e.includes('B')) len += origW;
  if (e.includes('L')) len += origH;
  if (e.includes('R')) len += origH;
  return len;
}

/**
 * Split a free rectangle around a placed part of size (pw, ph) placed at (rect.x, rect.y),
 * deducting `kerf` along the cut line(s) so all resulting free rectangles are guaranteed to
 * maintain >= kerf clearance from the placed part AND from each other.
 */
function splitFreeRect(rect, pw, ph, kerf, splitRule) {
  const remW = rect.w - pw - kerf;
  const remH = rect.h - ph - kerf;

  // Choose horizontal vs vertical guillotine split
  let splitHorizontal;
  if (splitRule === 'LAS') {
    // Longer Leftover Axis Split: cut along the shorter leftover so the longer leftover stays unified
    splitHorizontal = remW <= remH;
  } else if (splitRule === 'SAS') {
    // Shorter Leftover Axis Split
    splitHorizontal = remW > remH;
  } else {
    // Maximize larger single remnant area
    const horizMax = Math.max(
      remW > EPS ? remW * ph : 0,
      remH > EPS ? rect.w * remH : 0
    );
    const vertMax = Math.max(
      remW > EPS ? remW * rect.h : 0,
      remH > EPS ? pw * remH : 0
    );
    splitHorizontal = horizMax >= vertMax;
  }

  const children = [];
  const cuts = [];

  if (splitHorizontal) {
    // Horizontal cut across full rect.w at y = rect.y + ph + kerf/2
    if (remH > EPS) {
      cuts.push({
        x1: rect.x,
        y1: rect.y + ph + kerf / 2,
        x2: rect.x + rect.w,
        y2: rect.y + ph + kerf / 2,
        orientation: 'H',
      });
      children.push({
        x: rect.x,
        y: rect.y + ph + kerf,
        w: rect.w,
        h: remH,
      });
    }
    if (remW > EPS) {
      cuts.push({
        x1: rect.x + pw + kerf / 2,
        y1: rect.y,
        x2: rect.x + pw + kerf / 2,
        y2: rect.y + ph,
        orientation: 'V',
      });
      children.push({
        x: rect.x + pw + kerf,
        y: rect.y,
        w: remW,
        h: ph,
      });
    }
  } else {
    // Vertical cut across full rect.h at x = rect.x + pw + kerf/2
    if (remW > EPS) {
      cuts.push({
        x1: rect.x + pw + kerf / 2,
        y1: rect.y,
        x2: rect.x + pw + kerf / 2,
        y2: rect.y + rect.h,
        orientation: 'V',
      });
      children.push({
        x: rect.x + pw + kerf,
        y: rect.y,
        w: remW,
        h: rect.h,
      });
    }
    if (remH > EPS) {
      cuts.push({
        x1: rect.x,
        y1: rect.y + ph + kerf / 2,
        x2: rect.x + pw,
        y2: rect.y + ph + kerf / 2,
        orientation: 'H',
      });
      children.push({
        x: rect.x,
        y: rect.y + ph + kerf,
        w: pw,
        h: remH,
      });
    }
  }

  return { children, cuts };
}

function findBestRectInSheet(sheet, item, heuristic) {
  let best = null;

  for (let i = 0; i < sheet.freeRects.length; i += 1) {
    const r = sheet.freeRects[i];

    // Orientation 1: unrotated
    if (item.width <= r.w + EPS && item.height <= r.h + EPS) {
      const leftoverX = Math.max(0, r.w - item.width);
      const leftoverY = Math.max(0, r.h - item.height);
      const shortSide = Math.min(leftoverX, leftoverY);
      const longSide = Math.max(leftoverX, leftoverY);
      const areaFit = r.w * r.h - item.width * item.height;
      const primary = heuristic === 'BAF' ? areaFit : shortSide;
      const secondary = heuristic === 'BAF' ? shortSide : longSide;

      if (
        !best ||
        primary < best.primary - EPS ||
        (Math.abs(primary - best.primary) <= EPS && secondary < best.secondary - EPS)
      ) {
        best = {
          rectIndex: i,
          rect: r,
          pw: item.width,
          ph: item.height,
          rotated: false,
          primary,
          secondary,
        };
      }
    }

    // Orientation 2: rotated 90° (only if allowed and non-square)
    if (
      item.allowRotate &&
      Math.abs(item.width - item.height) > EPS &&
      item.height <= r.w + EPS &&
      item.width <= r.h + EPS
    ) {
      const leftoverX = Math.max(0, r.w - item.height);
      const leftoverY = Math.max(0, r.h - item.width);
      const shortSide = Math.min(leftoverX, leftoverY);
      const longSide = Math.max(leftoverX, leftoverY);
      const areaFit = r.w * r.h - item.width * item.height;
      const primary = heuristic === 'BAF' ? areaFit : shortSide;
      const secondary = heuristic === 'BAF' ? shortSide : longSide;

      if (
        !best ||
        primary < best.primary - EPS ||
        (Math.abs(primary - best.primary) <= EPS && secondary < best.secondary - EPS)
      ) {
        best = {
          rectIndex: i,
          rect: r,
          pw: item.height,
          ph: item.width,
          rotated: true,
          primary,
          secondary,
        };
      }
    }
  }

  return best;
}

function runSingleStrategy(items, sheetCfg, comparator, splitRule, heuristic) {
  const { sheetWidth, sheetHeight, kerf, trimMargin } = sheetCfg;
  const usableW = sheetWidth - 2 * trimMargin;
  const usableH = sheetHeight - 2 * trimMargin;

  const sorted = [...items].sort(comparator);
  const sheets = [];

  const createSheet = (index) => ({
    sheetIndex: index,
    sheetWidth,
    sheetHeight,
    trimMargin,
    kerf,
    usableWidth: usableW,
    usableHeight: usableH,
    freeRects: [{ x: trimMargin, y: trimMargin, w: usableW, h: usableH }],
    placements: [],
    cuts: [],
  });

  for (const item of sorted) {
    let bestSheetIdx = -1;
    let bestFit = null;

    // Best-fit across all existing open sheets
    for (let sIdx = 0; sIdx < sheets.length; sIdx += 1) {
      const fit = findBestRectInSheet(sheets[sIdx], item, heuristic);
      if (fit) {
        if (
          !bestFit ||
          fit.primary < bestFit.primary - EPS ||
          (Math.abs(fit.primary - bestFit.primary) <= EPS && fit.secondary < bestFit.secondary - EPS)
        ) {
          bestFit = fit;
          bestSheetIdx = sIdx;
        }
      }
    }

    // Open a new sheet if it doesn't fit in any existing sheet
    if (bestSheetIdx === -1) {
      const newSheet = createSheet(sheets.length + 1);
      sheets.push(newSheet);
      bestSheetIdx = sheets.length - 1;
      bestFit = findBestRectInSheet(newSheet, item, heuristic);
    }

    if (!bestFit) {
      // Should already be filtered out as unplaceable, but guard defensively
      continue;
    }

    const sheet = sheets[bestSheetIdx];
    const chosenRect = sheet.freeRects.splice(bestFit.rectIndex, 1)[0];

    const placement = {
      uid: item.uid,
      partId: item.partId,
      label: item.label,
      instanceNum: item.instanceNum,
      totalQty: item.totalQty,
      x: chosenRect.x,
      y: chosenRect.y,
      width: bestFit.pw,
      height: bestFit.ph,
      origWidth: item.width,
      origHeight: item.height,
      rotated: bestFit.rotated,
      allowRotate: item.allowRotate,
      edges: item.edges,
      edgeBandingLength: item.edgeBandingLength,
      materialNote: item.materialNote,
      color: item.color,
    };

    sheet.placements.push(placement);

    const { children, cuts } = splitFreeRect(chosenRect, bestFit.pw, bestFit.ph, kerf, splitRule);
    for (const c of children) {
      sheet.freeRects.push(c);
    }
    for (const cut of cuts) {
      sheet.cuts.push(cut);
    }
  }

  // Score strategy: fewer sheets wins; tie-breaker = higher compactness on the last sheet (more unused largest free rect)
  const lastSheet = sheets[sheets.length - 1];
  const maxRemnantLast = lastSheet
    ? lastSheet.freeRects.reduce((m, r) => Math.max(m, r.w * r.h), 0)
    : 0;
  const totalUsedArea = sheets.reduce(
    (sum, s) => sum + s.placements.reduce((a, p) => a + p.width * p.height, 0),
    0
  );

  return {
    sheets,
    sheetsUsed: sheets.length,
    maxRemnantLast,
    totalUsedArea,
  };
}

/**
 * Verifies packing invariants mathematically:
 * - No out-of-bounds placement
 * - No overlap and >= kerf clearance between every pair on the same sheet
 * - Grain-lock strictly preserved
 */
export function verifyPackingResult(result) {
  const violations = [];
  const { sheetWidth, sheetHeight, trimMargin, kerf } = result.config;

  for (const sheet of result.sheets) {
    const parts = sheet.placements;
    for (let i = 0; i < parts.length; i += 1) {
      const a = parts[i];
      if (a.x < trimMargin - EPS || a.y < trimMargin - EPS) {
        violations.push(`Sheet ${sheet.sheetIndex} ${a.label}: violates min trim bound (${a.x}, ${a.y})`);
      }
      if (a.x + a.width > sheetWidth - trimMargin + EPS || a.y + a.height > sheetHeight - trimMargin + EPS) {
        violations.push(`Sheet ${sheet.sheetIndex} ${a.label}: violates max trim bound`);
      }
      if (!a.allowRotate && a.rotated) {
        violations.push(`Sheet ${sheet.sheetIndex} ${a.label}: grain-locked part was rotated`);
      }
      for (let j = i + 1; j < parts.length; j += 1) {
        const b = parts[j];
        const sepRight = b.x - (a.x + a.width);
        const sepLeft = a.x - (b.x + b.width);
        const sepDown = b.y - (a.y + a.height);
        const sepUp = a.y - (b.y + b.height);
        const maxSep = Math.max(sepRight, sepLeft, sepDown, sepUp);
        if (maxSep < kerf - 1e-5) {
          violations.push(
            `Sheet ${sheet.sheetIndex} overlap/kerf violation between ${a.label} and ${b.label}: clearance=${maxSep.toFixed(4)} < kerf=${kerf}`
          );
        }
      }
    }
  }

  return { valid: violations.length === 0, violations };
}

/**
 * Main entry point: packs arbitrary list of parts onto stock sheets with kerf & trim margin.
 */
export function packSheets(sheetConfig, partsList, unit = 'mm') {
  const sheetWidth = Math.max(1, Number(sheetConfig.sheetWidth) || 1220);
  const sheetHeight = Math.max(1, Number(sheetConfig.sheetHeight) || 2440);
  const kerf = Math.max(0, Number(sheetConfig.kerf) || 0);
  const trimMargin = Math.max(0, Number(sheetConfig.trimMargin) || 0);
  const usableW = sheetWidth - 2 * trimMargin;
  const usableH = sheetHeight - 2 * trimMargin;

  const normalizedCfg = {
    sheetWidth,
    sheetHeight,
    kerf,
    trimMargin,
    usableWidth: usableW,
    usableHeight: usableH,
    materialName: sheetConfig.materialName || 'Sheet Goods',
    unit,
  };

  const expandedItems = [];
  const unplacedParts = [];

  (partsList || []).forEach((part, idx) => {
    const w = Number(part.width) || 0;
    const h = Number(part.height) || 0;
    const qty = Math.max(0, Math.round(Number(part.qty) || 0));
    const allowRotate = part.allowRotate !== false;
    const edges = normalizeEdges(part.edges || '');
    const color = colorForPartKey(part.label || part.id, idx);

    if (w <= 0 || h <= 0 || qty <= 0) return;

    const fitsNormal = w <= usableW + EPS && h <= usableH + EPS;
    const fitsRotated = allowRotate && h <= usableW + EPS && w <= usableH + EPS;

    if (usableW <= EPS || usableH <= EPS || (!fitsNormal && !fitsRotated)) {
      unplacedParts.push({
        partId: part.id || `p_${idx}`,
        label: part.label || `Part ${idx + 1}`,
        width: w,
        height: h,
        qty,
        allowRotate,
        reason:
          usableW <= EPS || usableH <= EPS
            ? 'Trim margin exceeds sheet dimensions'
            : `Exceeds usable sheet area (${usableW.toFixed(1)} × ${usableH.toFixed(1)} ${unit})${!allowRotate ? ' with grain lock' : ''}`,
      });
      return;
    }

    const edgeLen = calcEdgeBandingLength(w, h, edges);

    for (let q = 1; q <= qty; q += 1) {
      expandedItems.push({
        uid: `${part.id || idx}_${q}`,
        partId: part.id || `p_${idx}`,
        label: part.label || `Part ${idx + 1}`,
        instanceNum: q,
        totalQty: qty,
        width: w,
        height: h,
        area: w * h,
        maxSide: Math.max(w, h),
        perimeter: 2 * (w + h),
        allowRotate,
        edges,
        edgeBandingLength: edgeLen,
        materialNote: part.materialNote || '',
        color,
      });
    }
  });

  if (expandedItems.length === 0) {
    return {
      config: normalizedCfg,
      unit,
      sheets: [],
      unplacedParts,
      metrics: {
        sheetsUsed: 0,
        placedCount: 0,
        unplacedCount: unplacedParts.reduce((s, p) => s + p.qty, 0),
        totalSheetArea: 0,
        totalUsableArea: 0,
        totalPartArea: 0,
        totalWasteArea: 0,
        utilizationPct: 0,
        wastePct: 0,
        totalLinearCutLength: 0,
        totalGuillotineCutLength: 0,
        totalEdgeBandingLength: 0,
      },
      strategyUsed: 'none',
    };
  }

  // Evaluate multiple ordering & split heuristics and keep the tightest packing
  const comparators = [
    { name: 'AREA', fn: (a, b) => b.area - a.area || b.maxSide - a.maxSide },
    { name: 'MAXSIDE', fn: (a, b) => b.maxSide - a.maxSide || b.area - a.area },
    { name: 'HEIGHT', fn: (a, b) => b.height - a.height || b.width - a.width },
    { name: 'PERIM', fn: (a, b) => b.perimeter - a.perimeter || b.area - a.area },
  ];
  const splitRules = ['LAS', 'MAXAREA'];
  const heuristics = ['BSSF', 'BAF'];

  let winner = null;
  let winnerName = '';

  for (const comp of comparators) {
    for (const splitRule of splitRules) {
      for (const heuristic of heuristics) {
        const candidate = runSingleStrategy(expandedItems, normalizedCfg, comp.fn, splitRule, heuristic);
        if (
          !winner ||
          candidate.sheetsUsed < winner.sheetsUsed ||
          (candidate.sheetsUsed === winner.sheetsUsed && candidate.maxRemnantLast > winner.maxRemnantLast + EPS)
        ) {
          winner = candidate;
          winnerName = `${comp.name}+${heuristic}+${splitRule}`;
        }
      }
    }
  }

  const singleSheetArea = sheetWidth * sheetHeight;
  const singleUsableArea = Math.max(0, usableW * usableH);

  let totalPartArea = 0;
  let totalLinearCutLength = 0;
  let totalGuillotineCutLength = 0;
  let totalEdgeBandingLength = 0;
  let placedCount = 0;

  const sheets = winner.sheets.map((s) => {
    const partArea = s.placements.reduce((sum, p) => sum + p.width * p.height, 0);
    const perimeterCutLen = s.placements.reduce((sum, p) => sum + 2 * (p.width + p.height), 0);
    const trimCutLen = trimMargin > EPS ? 2 * (usableW + usableH) : 0;
    const guillotineCutLen =
      trimCutLen +
      s.cuts.reduce((sum, c) => sum + Math.hypot(c.x2 - c.x1, c.y2 - c.y1), 0);
    const edgeBandLen = s.placements.reduce((sum, p) => sum + p.edgeBandingLength, 0);
    const utilizationPct = singleSheetArea > 0 ? (partArea / singleSheetArea) * 100 : 0;
    const wastePct = Math.max(0, 100 - utilizationPct);

    totalPartArea += partArea;
    totalLinearCutLength += perimeterCutLen;
    totalGuillotineCutLength += guillotineCutLen;
    totalEdgeBandingLength += edgeBandLen;
    placedCount += s.placements.length;

    return {
      sheetIndex: s.sheetIndex,
      sheetWidth,
      sheetHeight,
      trimMargin,
      kerf,
      usableWidth: usableW,
      usableHeight: usableH,
      placements: s.placements,
      cuts: s.cuts,
      freeRects: s.freeRects,
      metrics: {
        partCount: s.placements.length,
        partArea,
        sheetArea: singleSheetArea,
        wasteArea: Math.max(0, singleSheetArea - partArea),
        utilizationPct,
        wastePct,
        linearCutLength: perimeterCutLen,
        guillotineCutLength: guillotineCutLen,
        edgeBandingLength: edgeBandLen,
      },
    };
  });

  const sheetsUsed = sheets.length;
  const totalSheetArea = sheetsUsed * singleSheetArea;
  const totalUsableArea = sheetsUsed * singleUsableArea;
  const utilizationPct = totalSheetArea > 0 ? (totalPartArea / totalSheetArea) * 100 : 0;
  const wastePct = Math.max(0, 100 - utilizationPct);

  return {
    config: normalizedCfg,
    unit,
    sheets,
    unplacedParts,
    strategyUsed: winnerName,
    metrics: {
      sheetsUsed,
      placedCount,
      unplacedCount: unplacedParts.reduce((s, p) => s + p.qty, 0),
      totalSheetArea,
      totalUsableArea,
      totalPartArea,
      totalWasteArea: Math.max(0, totalSheetArea - totalPartArea),
      utilizationPct,
      wastePct,
      totalLinearCutLength,
      totalGuillotineCutLength,
      totalEdgeBandingLength,
    },
  };
}
