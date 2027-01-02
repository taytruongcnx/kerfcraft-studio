// KerfCraft Studio — Application Configuration & Licensing Constants
export const CONFIG = Object.freeze({
  APP_NAME: 'KerfCraft Studio',
  TAGLINE: 'Local-First 2D Sheet Cut-List Optimizer, Kerf-Aware Laser/CNC Exporter & Shop Quote Simulator',
  VERSION: '1.0.0',
  STORAGE_KEYS: {
    STATE: 'kerfcraft_state_v1',
    LICENSE: 'kerfcraft_license_v1',
    THEME: 'kerfcraft_theme_v1',
  },
  PRICING: {
    SOLO_PRICE_USD: 19,
    TEAM_PRICE_USD: 49,
  },
  GUMROAD: {
    // Live Gumroad Product ID for KerfCraft Studio Pro
    productId: 'qJ5xGKk7sAXvpeaOMhsMbw==',
    productPermalink: 'kerfcraft-studio-pro',
    checkoutUrl: 'https://taytruong.gumroad.com/l/kerfcraft-studio-pro/LAUNCH40',
    teamCheckoutUrl: 'https://taytruong.gumroad.com/l/kerfcraft-studio-pro/LAUNCH40',
    verifyEndpoint: 'https://api.gumroad.com/v2/licenses/verify',
  },
  // Production web build enforces real Gumroad license verification
  ALLOW_OFFLINE_DEMO_KEY: false,
  OFFLINE_DEMO_KEY: 'KC-DEMO-PRO-2026',
  OFFLINE_BUNDLE_KEY: 'KC-PRO-OFFLINE-2026',
});
