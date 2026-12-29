import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import './newYear.css';

const CONFIG_KEY = 'ssms_ny2027_config_v2';
const SEEN_PREFIX = 'ssms_ny2027_seen_';
const SHOP_THEME_VALUE = 'new-year-2027-royal-gala';

export const DEFAULT_NY_CONFIG = {
  enabled: true,
  fireworks: true,
  confetti: true,
  welcomePopup: true,
  yearTransition: true,
  ambientPanelEffects: true,
  intensity: 'medium', // 'low' | 'medium' | 'high'
  startDate: '2026-12-28',
  endDate: '2027-01-03'
};

const readStoredConfig = () => {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_NY_CONFIG;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_NY_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return DEFAULT_NY_CONFIG;
  }
};

const getTodayDateStr = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const NewYearThemeContext = createContext(null);

export const NewYearThemeProvider = ({ children }) => {
  const [config, setConfig] = useState(readStoredConfig);
  const [showOverlay, setShowOverlay] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isTabActive, setIsTabActive] = useState(true);
  const [ambientBurst, setAmbientBurst] = useState(0);
  const [equippedTheme, setEquippedTheme] = useState(() => {
    try {
      return localStorage.getItem('theme-color') || '';
    } catch {
      return '';
    }
  });
  const prevDarkRef = useRef(null);

  useEffect(() => {
    const syncTheme = (e) => {
      if (e?.type === 'ssms-theme-changed') {
        setEquippedTheme(String(e.detail || ''));
      } else {
        try {
          setEquippedTheme(localStorage.getItem('theme-color') || '');
        } catch {}
      }
    };
    window.addEventListener('ssms-theme-changed', syncTheme);
    window.addEventListener('storage', syncTheme);
    return () => {
      window.removeEventListener('ssms-theme-changed', syncTheme);
      window.removeEventListener('storage', syncTheme);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(Boolean(mq.matches));
    const onChange = (e) => setPrefersReducedMotion(Boolean(e.matches));
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setIsTabActive(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const isWithinWindow = useMemo(() => {
    const today = getTodayDateStr();
    const start = String(config.startDate || '2026-12-28');
    const end = String(config.endDate || '2027-01-03');
    return today >= start && today <= end;
  }, [config.startDate, config.endDate]);

  // Free & active globally until Jan 3, 2027 IST; after Jan 3, stays active ONLY
  // for users who purchase & equip "New Year 2027 Royal Gala" (1,00,000 Coins) in Theme Shop!
  const isEquippedShopTheme = equippedTheme === SHOP_THEME_VALUE;
  const isActive = Boolean((config.enabled && isWithinWindow) || isEquippedShopTheme);

  // Apply the FULL DARK CELEBRATING 2027 THEME globally on <html> while active
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    if (isActive) {
      if (prevDarkRef.current === null) {
        prevDarkRef.current = root.classList.contains('dark');
      }
      root.classList.add('ny2027-active');
      root.classList.add('dark');
    } else {
      root.classList.remove('ny2027-active');
      if (prevDarkRef.current === false) {
        root.classList.remove('dark');
      }
      prevDarkRef.current = null;
    }
    return () => {
      root.classList.remove('ny2027-active');
    };
  }, [isActive]);

  const updateConfig = useCallback((partial) => {
    setConfig((prev) => {
      const next = { ...prev, ...(typeof partial === 'function' ? partial(prev) : partial) };
      try {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const seenKeyFor = useCallback((userId) => `${SEEN_PREFIX}${userId || 'guest'}_2027`, []);

  const hasSeenForUser = useCallback((userId) => {
    try {
      return localStorage.getItem(seenKeyFor(userId)) === '1';
    } catch {
      return true;
    }
  }, [seenKeyFor]);

  const markSeenForUser = useCallback((userId) => {
    try {
      localStorage.setItem(seenKeyFor(userId), '1');
    } catch {}
  }, [seenKeyFor]);

  const triggerWelcomeIfNeeded = useCallback((userId) => {
    if (!isActive || prefersReducedMotion) return;
    if (hasSeenForUser(userId)) return;
    markSeenForUser(userId);
    // Launch the dramatic GOODBYE 2026 -> 2027 transition right on first visit!
    if (config.yearTransition) {
      setShowOverlay(true);
    } else if (config.welcomePopup) {
      setShowWelcome(true);
    }
  }, [isActive, config.yearTransition, config.welcomePopup, prefersReducedMotion, hasSeenForUser, markSeenForUser]);

  const resetSeenForUser = useCallback((userId) => {
    try {
      localStorage.removeItem(seenKeyFor(userId));
    } catch {}
  }, [seenKeyFor]);

  const replayTransition = useCallback(() => {
    setShowWelcome(false);
    setShowOverlay(true);
  }, []);

  const triggerCrackersBurst = useCallback(() => {
    setAmbientBurst((n) => n + 1);
  }, []);

  const closeOverlay = useCallback(() => {
    setShowOverlay(false);
    // Fire a joyful cracker burst right onto the dark celebrating panel as overlay closes!
    setAmbientBurst((n) => n + 1);
  }, []);
  const openWelcome = useCallback(() => setShowWelcome(true), []);
  const closeWelcome = useCallback(() => setShowWelcome(false), []);
  const openSettings = useCallback(() => setShowSettings(true), []);
  const closeSettings = useCallback(() => setShowSettings(false), []);

  const value = useMemo(() => ({
    config,
    isActive,
    isWithinWindow,
    prefersReducedMotion,
    isTabActive,
    showOverlay,
    showWelcome,
    showSettings,
    ambientBurst,
    updateConfig,
    triggerWelcomeIfNeeded,
    resetSeenForUser,
    replayTransition,
    triggerCrackersBurst,
    closeOverlay,
    openWelcome,
    closeWelcome,
    openSettings,
    closeSettings
  }), [
    config,
    isActive,
    isWithinWindow,
    prefersReducedMotion,
    isTabActive,
    showOverlay,
    showWelcome,
    showSettings,
    ambientBurst,
    updateConfig,
    triggerWelcomeIfNeeded,
    resetSeenForUser,
    replayTransition,
    triggerCrackersBurst,
    closeOverlay,
    openWelcome,
    closeWelcome,
    openSettings,
    closeSettings
  ]);

  return (
    <NewYearThemeContext.Provider value={value}>
      {children}
    </NewYearThemeContext.Provider>
  );
};

export const useNewYearTheme = () => {
  const ctx = useContext(NewYearThemeContext);
  if (!ctx) {
    return {
      config: DEFAULT_NY_CONFIG,
      isActive: false,
      isWithinWindow: false,
      prefersReducedMotion: false,
      isTabActive: true,
      showOverlay: false,
      showWelcome: false,
      showSettings: false,
      ambientBurst: 0,
      updateConfig: () => {},
      triggerWelcomeIfNeeded: () => {},
      resetSeenForUser: () => {},
      replayTransition: () => {},
      triggerCrackersBurst: () => {},
      closeOverlay: () => {},
      openWelcome: () => {},
      closeWelcome: () => {},
      openSettings: () => {},
      closeSettings: () => {}
    };
  }
  return ctx;
};
