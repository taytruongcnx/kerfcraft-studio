// KerfCraft Studio Licensing & Gumroad v2 Verification
import { CONFIG } from '../config.js';

export function getLicenseState() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.LICENSE);
    if (!raw) return { active: false, plan: 'Free', key: '', activatedAt: null };
    const parsed = JSON.parse(raw);
    if (parsed && parsed.active === true) {
      return parsed;
    }
  } catch {
    // Ignore corrupt storage
  }
  return { active: false, plan: 'Free', key: '', activatedAt: null };
}

export function isProActive() {
  return getLicenseState().active === true;
}

export function deactivateLicense() {
  try {
    localStorage.removeItem(CONFIG.STORAGE_KEYS.LICENSE);
  } catch {
    // Ignore storage error
  }
  return getLicenseState();
}

function saveLicense(record) {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEYS.LICENSE, JSON.stringify(record));
  } catch {
    // Ignore storage error
  }
  return record;
}

export async function activateLicense(rawKey) {
  const key = String(rawKey || '').trim().toUpperCase();
  if (!key) {
    return { ok: false, error: 'Please enter a license key.' };
  }

  // Offline bundle key & demo key support
  if (CONFIG.ALLOW_OFFLINE_DEMO_KEY && (key === CONFIG.OFFLINE_DEMO_KEY || key === CONFIG.OFFLINE_BUNDLE_KEY)) {
    const plan =
      key === CONFIG.OFFLINE_BUNDLE_KEY ? 'Solo Shop Pro (Offline Bundle)' : 'Solo Shop Pro (Demo)';
    const state = saveLicense({
      active: true,
      plan,
      key,
      source: 'offline',
      activatedAt: new Date().toISOString(),
    });
    return { ok: true, state };
  }

  // Gumroad v2 online license verification
  if (CONFIG.GUMROAD.productId) {
    try {
      const body = new URLSearchParams({
        product_id: CONFIG.GUMROAD.productId,
        license_key: key,
        increment_uses_count: 'true',
      });
      const resp = await fetch(CONFIG.GUMROAD.verifyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const data = await resp.json();
      if (data && data.success && !data.purchase?.refunded && !data.purchase?.chargebacked) {
        const variant = data.purchase?.variants || 'Solo Shop Pro';
        const state = saveLicense({
          active: true,
          plan: variant,
          key,
          source: 'gumroad',
          email: data.purchase?.email || '',
          activatedAt: new Date().toISOString(),
        });
        return { ok: true, state };
      }
      return {
        ok: false,
        error: data?.message || 'License key was not recognized or has been refunded.',
      };
    } catch {
      return {
        ok: false,
        error: 'Could not reach Gumroad verification server. Check your internet connection or use your offline bundle key.',
      };
    }
  }

  return {
    ok: false,
    error: CONFIG.ALLOW_OFFLINE_DEMO_KEY
      ? `Invalid license key. Try demo key ${CONFIG.OFFLINE_DEMO_KEY} or purchase Pro on Gumroad.`
      : 'Invalid license key. Please double-check your Gumroad receipt key.',
  };
}
