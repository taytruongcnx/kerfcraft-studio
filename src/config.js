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
    // Set productId once the Gumroad listing is published
    productId: '',
    productPermalink: 'kerfcraft-studio-pro',
    checkoutUrl: 'https://gumroad.com/l/kerfcraft-studio-pro',
    teamCheckoutUrl: 'https://gumroad.com/l/kerfcraft-studio-team',
    verifyEndpoint: 'https://api.gumroad.com/v2/licenses/verify',
  },
  // Flip to false for production web builds once Gumroad productId is wired
  ALLOW_OFFLINE_DEMO_KEY: true,
  OFFLINE_DEMO_KEY: 'KC-DEMO-PRO-2026',
  OFFLINE_BUNDLE_KEY: 'KC-PRO-OFFLINE-2026',
});
