/**
 * Читает CSS-переменную темы (@theme в src/index.css) для WebGL/MapLibre-слоёв,
 * которые не поддерживают `var(--color-...)` напрямую.
 */
function readCssColor(token: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return value || fallback;
}

export const MAP_THEME_COLORS = {
  get accent() {
    return readCssColor('--color-accent', '#2C6466');
  },
  get card() {
    return readCssColor('--color-card', '#FDFBF7');
  },
  get teal() {
    return readCssColor('--color-teal', '#4F8A8B');
  },
  get planned() {
    return readCssColor('--color-planned', '#C0825A');
  },
  get ink() {
    return readCssColor('--color-ink', '#1F1E1D');
  },
  get inkSoft() {
    return readCssColor('--color-ink-soft', '#2B2A28');
  },
  get borderHighlight() {
    return readCssColor('--color-border-highlight', '#1A1918');
  },
  get borderSecondary() {
    return readCssColor('--color-border-secondary', '#3E342B');
  },
  get neighbor() {
    return readCssColor('--color-neighbor', '#D4E2D4');
  },
  get neighborBorder() {
    return readCssColor('--color-neighbor-border', '#8C8275');
  },
  get debug() {
    return readCssColor('--color-debug', '#EF4444');
  },
} as const;

export const PLACE_INTERACTIVE_LAYERS = [
  'places-capital',
  'places-city',
  'places-monument',
  'places-labels',
] as const;
