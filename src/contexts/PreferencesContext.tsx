import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

// Everything here is a display preference saved in this browser (localStorage).
// Nothing is sent to the backend.

export type ThemeChoice = 'light' | 'dark' | 'system';
export type TextSize = 'normal' | 'large' | 'xlarge';
export type EducationTab = 'prevention' | 'detection' | 'treatment';
export type LandingPage = 'dashboard' | 'home';

export interface Preferences {
  // Appearance
  textSize: TextSize;
  reduceMotion: boolean;
  waterEffects: boolean;
  showChat: boolean;
  // Dashboard
  showRiskScores: boolean;
  historyLimit: number; // 0 = show all
  showResources: boolean;
  // Education
  educationTab: EducationTab;
  openFirstFaq: boolean;
  // Home
  showHomeFeatures: boolean;
  showTestimonials: boolean;
  landingAfterLogin: LandingPage;
}

export const DEFAULT_PREFERENCES: Preferences = {
  textSize: 'normal',
  reduceMotion: false,
  waterEffects: true,
  showChat: true,
  showRiskScores: true,
  historyLimit: 0,
  showResources: true,
  educationTab: 'prevention',
  openFirstFaq: false,
  showHomeFeatures: true,
  showTestimonials: true,
  landingAfterLogin: 'dashboard',
};

const THEME_KEY = 'sv-theme';
const PREFS_KEY = 'sv-prefs';

interface PreferencesContextType {
  theme: ThemeChoice;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeChoice) => void;
  toggleTheme: () => void;
  prefs: Preferences;
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  resetPrefs: () => void;
}

const PreferencesContext = createContext<PreferencesContextType | null>(null);

const readTheme = (): ThemeChoice => {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'system' || saved === 'light' ? saved : 'light';
  } catch {
    return 'light';
  }
};

const readPrefs = (): Preferences => {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return { ...DEFAULT_PREFERENCES, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
};

const systemPrefersDark = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const PreferencesProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeChoice>(readTheme);
  const [prefs, setPrefs] = useState<Preferences>(readPrefs);
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark);

  // Follow the operating system when the theme is "system"
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  // Apply theme and display settings to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedTheme === 'dark' ? '#091411' : '#E6F7EF');
  }, [resolvedTheme]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-text-size', prefs.textSize);
    root.classList.toggle('reduce-motion', prefs.reduceMotion);
    root.classList.toggle('no-water', !prefs.waterEffects);
  }, [prefs.textSize, prefs.reduceMotion, prefs.waterEffects]);

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* storage unavailable: the choice still applies until the page reloads */
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  const setPref = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const resetPrefs = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(DEFAULT_PREFERENCES));
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme, prefs, setPref, resetPrefs }),
    [theme, resolvedTheme, setTheme, toggleTheme, prefs, setPref, resetPrefs]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export const usePreferences = () => {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside PreferencesProvider');
  return ctx;
};
