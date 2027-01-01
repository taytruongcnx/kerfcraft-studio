// CSV Part List parser and exporter
// Columns: label,width,height,qty,rotate,edges,note

export function normalizeEdges(raw) {
  if (!raw) return '';
  const up = String(raw).toUpperCase();
  let out = '';
  for (const ch of ['T', 'B', 'L', 'R']) {
    if (up.includes(ch)) out += ch;
  }
  return out;
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parsePartsCsv(csvText) {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    return { parts: [], errors: ['CSV is empty.'] };
  }

  const parts = [];
  const errors = [];
  let startIdx = 0;

  // Detect header row
  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  if (
    firstCells[0]?.includes('label') ||
    firstCells[0]?.includes('name') ||
    firstCells[0]?.includes('part') ||
    firstCells[1]?.includes('width')
  ) {
    startIdx = 1;
  }

  for (let i = startIdx; i < lines.length; i += 1) {
    const row = parseCsvLine(lines[i]);
    if (row.length < 3) {
      errors.push(`Row ${i + 1}: expected at least label,width,height`);
      continue;
    }
    const label = row[0] || `Part ${i + 1}`;
    const width = Number(row[1]);
    const height = Number(row[2]);
    const qty = row[3] !== undefined && row[3] !== '' ? Math.max(1, Math.round(Number(row[3]))) : 1;
    const rotRaw = (row[4] ?? 'true').toLowerCase();
    const allowRotate = !['false', '0', 'no', 'n', 'lock', 'locked', 'grain'].includes(rotRaw);
    const edges = normalizeEdges(row[5] || '');
    const materialNote = row[6] || '';

    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      errors.push(`Row ${i + 1} (${label}): width and height must be positive numbers.`);
      continue;
    }

    parts.push({
      id: `csv_${Date.now()}_${i}`,
      label,
      width,
      height,
      qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
      allowRotate,
      edges,
      materialNote,
    });
  }

  return { parts, errors };
}

export function exportPartsCsv(parts) {
  const header = 'label,width,height,qty,rotate,edges,note';
  const rows = (parts || []).map((p) =>
    [
      escapeCsvCell(p.label),
      p.width,
      p.height,
      p.qty,
      p.allowRotate ? 'true' : 'false',
      escapeCsvCell(normalizeEdges(p.edges)),
      escapeCsvCell(p.materialNote || ''),
    ].join(',')
  );
  return [header, ...rows].join('\r\n');
}
