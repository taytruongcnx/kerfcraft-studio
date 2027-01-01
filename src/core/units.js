// Unit conversion & formatting utilities for mm and in

export const MM_PER_INCH = 25.4;

export function roundNum(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

export function toMm(value, unit) {
  const n = Number(value) || 0;
  return unit === 'in' ? n * MM_PER_INCH : n;
}

export function fromMm(mmValue, targetUnit) {
  const n = Number(mmValue) || 0;
  return targetUnit === 'in' ? n / MM_PER_INCH : n;
}

export function convertValue(value, fromUnit, toUnit) {
  if (fromUnit === toUnit) return Number(value) || 0;
  const mm = toMm(value, fromUnit);
  const converted = fromMm(mm, toUnit);
  return roundNum(converted, toUnit === 'in' ? 3 : 1);
}

export function formatDim(value, unit) {
  const n = Number(value) || 0;
  const decimals = unit === 'in' ? 3 : 1;
  const rounded = roundNum(n, decimals);
  // Strip unnecessary trailing zeros
  return `${Number(rounded.toFixed(decimals))}`;
}

export function formatDimWithUnit(value, unit) {
  return `${formatDim(value, unit)} ${unit}`;
}

export function formatLinearTotal(lengthInUnit, unit) {
  if (unit === 'in') {
    const feet = lengthInUnit / 12;
    return `${roundNum(feet, 2)} ft (${roundNum(lengthInUnit, 1)} in)`;
  }
  const meters = lengthInUnit / 1000;
  return `${roundNum(meters, 2)} m (${roundNum(lengthInUnit, 0)} mm)`;
}

export function formatArea(areaInUnitSq, unit) {
  if (unit === 'in') {
    const sqft = areaInUnitSq / 144;
    return `${roundNum(sqft, 2)} sq ft`;
  }
  const sqm = areaInUnitSq / 1_000_000;
  return `${roundNum(sqm, 2)} m²`;
}

export function formatCurrency(amount, currency = '$') {
  const n = Number(amount) || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}${currency}${Math.abs(n).toFixed(2)}`;
}
