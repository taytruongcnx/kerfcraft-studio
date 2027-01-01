// Shop Pricing, Machine Runtime & Profit Margin Simulator
import { toMm, roundNum } from '../core/units.js';

export function calculateShopQuote(packResult, pricingInput) {
  const unit = packResult?.unit || 'mm';
  const sheetsUsed = packResult?.metrics?.sheetsUsed || 0;
  const totalLinearCutLength = packResult?.metrics?.totalLinearCutLength || 0;
  const totalLinearCutLengthMm = toMm(totalLinearCutLength, unit);

  const costPerSheet = Math.max(0, Number(pricingInput.costPerSheet) || 0);
  const machineRatePerHr = Math.max(0, Number(pricingInput.machineRatePerHr) || 0);
  const cutSpeedMmPerMin = Math.max(1, Number(pricingInput.cutSpeedMmPerMin) || 1200);
  const laborHours = Math.max(0, Number(pricingInput.laborHours) || 0);
  const laborRatePerHr = Math.max(0, Number(pricingInput.laborRatePerHr) || 0);
  const extrasCost = Math.max(0, Number(pricingInput.extrasCost) || 0);
  const overheadPct = Math.max(0, Math.min(200, Number(pricingInput.overheadPct) || 0));
  const targetMarginPct = Math.max(0, Math.min(95, Number(pricingInput.targetMarginPct) || 0));

  const materialCost = sheetsUsed * costPerSheet;
  const machineMinutes = totalLinearCutLengthMm > 0 ? totalLinearCutLengthMm / cutSpeedMmPerMin : 0;
  const machineHours = machineMinutes / 60;
  const machineCost = machineHours * machineRatePerHr;
  const laborCost = laborHours * laborRatePerHr;

  const directCost = materialCost + machineCost + laborCost + extrasCost;
  const overheadCost = directCost * (overheadPct / 100);
  const totalCogs = directCost + overheadCost;

  const marginFraction = targetMarginPct / 100;
  const recommendedQuote = marginFraction >= 0.95 ? totalCogs / 0.05 : totalCogs / (1 - marginFraction);
  const netProfit = recommendedQuote - totalCogs;
  const effectiveMarginPct = recommendedQuote > 0 ? (netProfit / recommendedQuote) * 100 : 0;
  const markupPct = totalCogs > 0 ? (netProfit / totalCogs) * 100 : 0;
  const profitPerSheet = sheetsUsed > 0 ? netProfit / sheetsUsed : 0;
  const cogsPerSheet = sheetsUsed > 0 ? totalCogs / sheetsUsed : 0;

  return {
    currency: pricingInput.currency || '$',
    shopName: pricingInput.shopName || 'KerfCraft Workshop',
    projectName: pricingInput.projectName || 'Custom Sheet-Goods Job',
    quoteNumber: pricingInput.quoteNumber || 'KC-2026-001',
    leadTime: pricingInput.leadTime || '5–7 business days',
    sheetsUsed,
    totalLinearCutLengthMm: roundNum(totalLinearCutLengthMm, 1),
    cutSpeedMmPerMin,
    machineMinutes: roundNum(machineMinutes, 2),
    machineHours: roundNum(machineHours, 4),
    laborHours,
    overheadPct,
    targetMarginPct,
    materialCost: roundNum(materialCost, 2),
    machineCost: roundNum(machineCost, 2),
    laborCost: roundNum(laborCost, 2),
    extrasCost: roundNum(extrasCost, 2),
    directCost: roundNum(directCost, 2),
    overheadCost: roundNum(overheadCost, 2),
    totalCogs: roundNum(totalCogs, 2),
    recommendedQuote: roundNum(recommendedQuote, 2),
    netProfit: roundNum(netProfit, 2),
    effectiveMarginPct: roundNum(effectiveMarginPct, 2),
    markupPct: roundNum(markupPct, 2),
    profitPerSheet: roundNum(profitPerSheet, 2),
    cogsPerSheet: roundNum(cogsPerSheet, 2),
  };
}
