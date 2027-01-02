import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { BrandAccent, BrandingConfig } from '../types';

export const DEFAULT_BRANDING: BrandingConfig = {
  appName: 'CompWorld',
  tagline: 'Competitive Quiz Arena',
  logoUrl: '',
  accent: 'indigo',
  customHex: '#4f46e5',
  contactNote: '',
};

export interface BrandPalette {
  primary: string;
  secondary: string;
  contrast: string;
  glow1: string;
  glow2: string;
}

export const BRAND_ACCENT_STYLES: Record<
  BrandAccent,
  {
    label: string;
    primary: string;
    secondary: string;
    swatch: string;
  }
> = {
  indigo: {
    label: 'Indigo',
    primary: '#4f46e5',
    secondary: '#7c3aed',
    swatch: 'bg-indigo-600',
  },
  emerald: {
    label: 'Emerald',
    primary: '#059669',
    secondary: '#0d9488',
    swatch: 'bg-emerald-600',
  },
  rose: {
    label: 'Rose',
    primary: '#e11d48',
    secondary: '#db2777',
    swatch: 'bg-rose-600',
  },
  amber: {
    label: 'Amber',
    primary: '#d97706',
    secondary: '#ea580c',
    swatch: 'bg-amber-500',
  },
  sky: {
    label: 'Sky',
    primary: '#0284c7',
    secondary: '#2563eb',
    swatch: 'bg-sky-600',
  },
  violet: {
    label: 'Violet',
    primary: '#7c3aed',
    secondary: '#c026d3',
    swatch: 'bg-violet-600',
  },
  monochrome: {
    label: 'B&W',
    primary: '#111827',
    secondary: '#374151',
    swatch: 'bg-slate-900 ring-1 ring-slate-400',
  },
  custom: {
    label: 'Custom',
    primary: '#4f46e5',
    secondary: '#6366f1',
    swatch: 'bg-gradient-to-br from-rose-500 via-amber-400 to-sky-500',
  },
};

function normalizeHex(hex: string | undefined, fallback = '#4f46e5'): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
  );
}

function shiftColor(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const dir = lum < 0.35 ? 1 : -1;
  return rgbToHex(r + amount * dir, g + amount * dir, b + amount * dir);
}

function getContrastText(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#0f172a' : '#ffffff';
}

export function getBrandPalette(accent: BrandAccent, customHex?: string): BrandPalette {
  const safeAccent = BRAND_ACCENT_STYLES[accent] ? accent : 'indigo';
  const primary =
    safeAccent === 'custom'
      ? normalizeHex(customHex, '#4f46e5')
      : BRAND_ACCENT_STYLES[safeAccent].primary;
  const secondary =
    safeAccent === 'custom'
      ? shiftColor(primary, 38)
      : BRAND_ACCENT_STYLES[safeAccent].secondary;
  const p = hexToRgb(primary);
  const s = hexToRgb(secondary);
  const glowOpacity1 = safeAccent === 'monochrome' ? 0.16 : 0.13;
  const glowOpacity2 = safeAccent === 'monochrome' ? 0.1 : 0.09;

  return {
    primary,
    secondary,
    contrast: getContrastText(primary),
    glow1: `rgba(${p.r}, ${p.g}, ${p.b}, ${glowOpacity1})`,
    glow2: `rgba(${s.r}, ${s.g}, ${s.b}, ${glowOpacity2})`,
  };
}

export function applyBrandCssVars(b: Pick<BrandingConfig, 'accent' | 'customHex'>) {
  const palette = getBrandPalette(b.accent, b.customHex);
  const root = document.documentElement.style;
  root.setProperty('--brand-primary', palette.primary);
  root.setProperty('--brand-secondary', palette.secondary);
  root.setProperty('--brand-contrast', palette.contrast);
  root.setProperty('--brand-glow-1', palette.glow1);
  root.setProperty('--brand-glow-2', palette.glow2);
}

/**
 * Attempts to detect the dominant brand color of a logo URL via an offscreen canvas.
 * Returns { hex, isMonochrome } on success, or null if CORS / loading prevents pixel reading.
 */
export async function extractDominantColorFromImage(
  url: string
): Promise<{ hex: string; isMonochrome: boolean } | null> {
  const trimmed = url.trim();
  if (!trimmed) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    const timeout = window.setTimeout(() => resolve(null), 6000);
    const done = (result: { hex: string; isMonochrome: boolean } | null) => {
      window.clearTimeout(timeout);
      resolve(result);
    };

    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return done(null);

        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<string, { weight: number; r: number; g: number; b: number }>();
        let colorfulPixels = 0;
        let visiblePixels = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 140) continue;

          // Ignore near-white logo backgrounds
          if (r > 238 && g > 238 && b > 238) continue;

          visiblePixels++;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;

          if (sat >= 0.2) {
            colorfulPixels++;
            const qr = Math.floor(r / 24) * 24;
            const qg = Math.floor(g / 24) * 24;
            const qb = Math.floor(b / 24) * 24;
            const key = `${qr},${qg},${qb}`;
            const weight = 1 + sat * 2;
            const cur = buckets.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
            cur.weight += weight;
            cur.r += r * weight;
            cur.g += g * weight;
            cur.b += b * weight;
            buckets.set(key, cur);
          }
        }

        if (visiblePixels === 0 || colorfulPixels / visiblePixels < 0.14 || buckets.size === 0) {
          return done({ hex: '#111827', isMonochrome: true });
        }

        let best = { weight: 0, r: 17, g: 24, b: 39 };
        for (const bucket of buckets.values()) {
          if (bucket.weight > best.weight) best = bucket;
        }
        done({
          hex: rgbToHex(best.r / best.weight, best.g / best.weight, best.b / best.weight),
          isMonochrome: false,
        });
      } catch {
        // Canvas tainted by CORS
        done(null);
      }
    };

    img.onerror = () => done(null);
    img.src = trimmed;
  });
}

function applyDocumentBranding(b: BrandingConfig) {
  document.title = b.tagline ? `${b.appName} — ${b.tagline}` : b.appName;
  applyBrandCssVars(b);
  if (b.logoUrl) {
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.appendChild(icon);
    }
    icon.href = b.logoUrl;
  }
}

interface BrandingContextValue {
  branding: BrandingConfig;
  palette: BrandPalette;
  setBrandingLocal: (next: BrandingConfig) => void;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  palette: getBrandPalette('indigo'),
  setBrandingLocal: () => {},
  refreshBranding: async () => {},
});

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);

  const refreshBranding = async () => {
    try {
      const res = await api.getBranding();
      setBranding(res.branding);
      applyDocumentBranding(res.branding);
    } catch {
      applyBrandCssVars(DEFAULT_BRANDING);
    }
  };

  useEffect(() => {
    applyBrandCssVars(DEFAULT_BRANDING);
    void refreshBranding();
  }, []);

  const setBrandingLocal = (next: BrandingConfig) => {
    setBranding(next);
    applyDocumentBranding(next);
  };

  const palette = getBrandPalette(branding.accent, branding.customHex);

  return (
    <BrandingContext.Provider
      value={{ branding, palette, setBrandingLocal, refreshBranding }}
    >
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
