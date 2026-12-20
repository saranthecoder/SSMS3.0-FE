/**
 * Applies or clears dynamic Festival / Custom Shop theme CSS variables on <html>.
 * Drives body gradients, header/sidebar glass surfaces, buttons, dock hover, glow shadows,
 * and scrollbars strictly from each festival's exact primary, accent, and surfaceTint palette.
 */

const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));

const hexToRgb = (hex = '#9333ea') => {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return { r: 147, g: 51, b: 234 };
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  };
};

export const hexToRgba = (hex = '#9333ea', alpha = 0.25) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const mixHex = (hexA, hexB, weightB = 0.5) => {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const wA = 1 - weightB;
  const r = clampByte(a.r * wA + b.r * weightB);
  const g = clampByte(a.g * wA + b.g * weightB);
  const bl = clampByte(a.b * wA + b.b * weightB);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * Returns '#0f172a' (slate-900) for bright/light accents (e.g. yellow, white, soft cyan)
 * and '#ffffff' for rich/dark colors so badges & buttons always stay crisp and legible.
 */
export const getReadableTextColor = (hex = '#9333ea') => {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.64 ? '#0f172a' : '#ffffff';
};

const MANAGED_VARS = [
  '--color-theme-primary',
  '--color-theme-accent',
  '--color-primary-50',
  '--color-primary-100',
  '--color-primary-200',
  '--color-primary-300',
  '--color-primary-400',
  '--color-primary-500',
  '--color-primary-600',
  '--color-primary-700',
  '--color-primary-800',
  '--color-primary-900',
  '--bg-gradient-start',
  '--bg-gradient-middle',
  '--bg-gradient-end',
  '--dark-bg-gradient-start',
  '--dark-bg-gradient-middle',
  '--dark-bg-gradient-end',
  '--theme-header-light',
  '--theme-header-dark',
  '--theme-sidebar-light',
  '--theme-sidebar-dark',
  '--theme-glow-shadow'
];

export const applyCustomThemeVars = (slug, palette) => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!palette?.primary) return;

  const primary = palette.primary;
  const accent = palette.accent || primary;
  const tint = palette.surfaceTint || mixHex(primary, '#ffffff', 0.92);

  root.setAttribute('data-theme', slug || 'festival-custom');
  root.setAttribute('data-theme-kind', 'festival');
  root.style.setProperty('--color-theme-primary', primary);
  root.style.setProperty('--color-theme-accent', accent);

  // Default to Dark Mode for Christmas Ruby Frost (users can still toggle manually afterwards)
  if (String(slug || '').toLowerCase().includes('christmas')) {
    try {
      const manualChoice = sessionStorage.getItem('ssms_christmas_mode_override');
      if (manualChoice !== 'light') {
        root.classList.add('dark');
      }
    } catch {
      root.classList.add('dark');
    }
  }

  // Reset any personal theme font/radius overrides so old student themes never leak through
  root.style.setProperty('--font-family-theme', "'Inter', sans-serif");
  root.style.setProperty('--theme-font-size-adjust', '100%');
  root.style.setProperty('--theme-border-radius', '24px');
  root.style.setProperty('--theme-button-border-radius', '12px');
  root.style.setProperty('--theme-speed-multiplier', '1.0');

  // Full shade ramp so Tailwind primary-* utilities follow the exact festival color
  root.style.setProperty('--color-primary-50', mixHex(primary, '#ffffff', 0.94));
  root.style.setProperty('--color-primary-100', mixHex(primary, '#ffffff', 0.86));
  root.style.setProperty('--color-primary-200', mixHex(primary, '#ffffff', 0.7));
  root.style.setProperty('--color-primary-300', mixHex(primary, '#ffffff', 0.5));
  root.style.setProperty('--color-primary-400', mixHex(primary, '#ffffff', 0.25));
  root.style.setProperty('--color-primary-500', primary);
  root.style.setProperty('--color-primary-600', mixHex(primary, '#000000', 0.16));
  root.style.setProperty('--color-primary-700', mixHex(primary, '#000000', 0.32));
  root.style.setProperty('--color-primary-800', mixHex(primary, '#000000', 0.48));
  root.style.setProperty('--color-primary-900', mixHex(primary, '#000000', 0.64));

  // Harmonious palette-driven Light & Dark glass surfaces for ALL 28 festivals
  const lightStart = mixHex(primary, '#ffffff', 0.87);
  const lightMid = mixHex(tint, mixHex(accent, '#ffffff', 0.9), 0.5);
  const lightEnd = '#ffffff';

  const darkStart = mixHex(primary, '#09090f', 0.8);
  const darkMid = mixHex(accent, '#040910', 0.86);
  const darkEnd = '#04060c';

  root.style.setProperty('--bg-gradient-start', lightStart);
  root.style.setProperty('--bg-gradient-middle', lightMid);
  root.style.setProperty('--bg-gradient-end', lightEnd);

  root.style.setProperty('--dark-bg-gradient-start', darkStart);
  root.style.setProperty('--dark-bg-gradient-middle', darkMid);
  root.style.setProperty('--dark-bg-gradient-end', darkEnd);

  root.style.setProperty('--theme-header-light', hexToRgba(lightStart, 0.88));
  root.style.setProperty('--theme-header-dark', hexToRgba(darkStart, 0.9));
  root.style.setProperty(
    '--theme-sidebar-light',
    `linear-gradient(180deg, ${hexToRgba(lightStart, 0.94)} 0%, ${hexToRgba(mixHex(accent, '#ffffff', 0.88), 0.9)} 100%)`
  );
  root.style.setProperty(
    '--theme-sidebar-dark',
    `linear-gradient(180deg, ${hexToRgba(darkStart, 0.95)} 0%, ${hexToRgba(darkMid, 0.96)} 100%)`
  );
  root.style.setProperty(
    '--theme-glow-shadow',
    `0 8px 28px ${hexToRgba(primary, 0.24)}, 0 4px 16px ${hexToRgba(accent, 0.16)}`
  );
};

export const clearCustomThemeVars = (fallbackTheme = 'Emerald') => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  for (const name of MANAGED_VARS) {
    root.style.removeProperty(name);
  }
  root.removeAttribute('data-theme-kind');
  root.setAttribute('data-theme', fallbackTheme || 'Emerald');
};
