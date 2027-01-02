import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api } from './api';
import { BrandAccent, BrandingConfig } from '../types';

export const DEFAULT_BRANDING: BrandingConfig = {
  appName: 'CompWorld',
  tagline: 'Competitive Quiz Arena',
  logoUrl: '',
  accent: 'indigo',
  contactNote: '',
};

export const BRAND_ACCENT_STYLES: Record<
  BrandAccent,
  {
    label: string;
    hero: string;
    logoBg: string;
    swatch: string;
    button: string;
  }
> = {
  indigo: {
    label: 'Indigo',
    hero: 'from-indigo-600 via-violet-600 to-fuchsia-600',
    logoBg: 'from-indigo-600 to-violet-600',
    swatch: 'bg-indigo-600',
    button: 'from-indigo-600 to-violet-600',
  },
  emerald: {
    label: 'Emerald',
    hero: 'from-emerald-600 via-teal-600 to-cyan-600',
    logoBg: 'from-emerald-600 to-teal-600',
    swatch: 'bg-emerald-600',
    button: 'from-emerald-600 to-teal-600',
  },
  rose: {
    label: 'Rose',
    hero: 'from-rose-600 via-pink-600 to-orange-500',
    logoBg: 'from-rose-600 to-pink-600',
    swatch: 'bg-rose-600',
    button: 'from-rose-600 to-pink-600',
  },
  amber: {
    label: 'Amber',
    hero: 'from-amber-500 via-orange-500 to-rose-500',
    logoBg: 'from-amber-500 to-orange-600',
    swatch: 'bg-amber-500',
    button: 'from-amber-500 to-orange-600',
  },
  sky: {
    label: 'Sky',
    hero: 'from-sky-600 via-blue-600 to-indigo-600',
    logoBg: 'from-sky-600 to-blue-600',
    swatch: 'bg-sky-600',
    button: 'from-sky-600 to-blue-600',
  },
  violet: {
    label: 'Violet',
    hero: 'from-violet-600 via-purple-600 to-fuchsia-600',
    logoBg: 'from-violet-600 to-purple-600',
    swatch: 'bg-violet-600',
    button: 'from-violet-600 to-purple-600',
  },
};

interface BrandingContextValue {
  branding: BrandingConfig;
  accentStyle: (typeof BRAND_ACCENT_STYLES)[BrandAccent];
  setBrandingLocal: (next: BrandingConfig) => void;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  accentStyle: BRAND_ACCENT_STYLES.indigo,
  setBrandingLocal: () => {},
  refreshBranding: async () => {},
});

function applyDocumentBranding(b: BrandingConfig) {
  document.title = b.tagline ? `${b.appName} — ${b.tagline}` : b.appName;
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

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<BrandingConfig>(DEFAULT_BRANDING);

  const refreshBranding = async () => {
    try {
      const res = await api.getBranding();
      setBranding(res.branding);
      applyDocumentBranding(res.branding);
    } catch {
      // keep defaults silently
    }
  };

  useEffect(() => {
    void refreshBranding();
  }, []);

  const setBrandingLocal = (next: BrandingConfig) => {
    setBranding(next);
    applyDocumentBranding(next);
  };

  const accentStyle = BRAND_ACCENT_STYLES[branding.accent] ?? BRAND_ACCENT_STYLES.indigo;

  return (
    <BrandingContext.Provider
      value={{ branding, accentStyle, setBrandingLocal, refreshBranding }}
    >
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
