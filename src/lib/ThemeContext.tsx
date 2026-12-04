import {flushSync} from 'react-dom';
import {transitionTheme} from './theme-transition';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { recordDevInteraction } from './dev-performance';

type Theme = 'light' | 'dark';
type ThemeContextType = {
  theme: Theme;
  isDark: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: (event?:{currentTarget:HTMLElement}) => void;
};
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);
function getInitialTheme(key: string, fallback: Theme = 'dark'): Theme {
  try {
    const savedTheme = typeof window === 'undefined' ? null : window.localStorage.getItem(key);
    return savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : fallback;
  } catch { return fallback; }
}

export function ThemeProvider({ children, appearanceOwner = null, onModeApplied }: { children: ReactNode; appearanceOwner?: string|null; onModeApplied?:()=>void }) {
  // The legacy browser key now always follows the last successfully applied mode.
  const key = appearanceOwner ? appearanceOwner + '.mode' : 'horizon-theme';
  const [selection, setSelection] = useState(() => ({key, theme:getInitialTheme(key,getInitialTheme('horizon-theme'))}));
  const theme = selection.key === key ? selection.theme : appearanceOwner ? getInitialTheme(key,selection.theme) : selection.theme;
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === key) setSelection({key,theme:event.newValue === 'light' ? 'light' : 'dark'});
    };
    window.addEventListener('storage',sync);
    return () => window.removeEventListener('storage',sync);
  },[key]);

  useLayoutEffect(() => {
    if (selection.key !== key) setSelection({key,theme});
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    try { window.localStorage.setItem('horizon-theme', theme); } catch { /* Keep appearance usable without storage. */ }
    if(appearanceOwner)try { window.localStorage.getItem(key); window.localStorage.setItem(key, theme); } catch { /* Preserve scoped data on failure. */ }
    onModeApplied?.();
  }, [key, theme, selection.key, appearanceOwner, onModeApplied]);

  const value = useMemo<ThemeContextType>(() => {
    const setThemeState = (next: Theme | ((current: Theme) => Theme)) => setSelection(current => ({key,
      theme:typeof next === 'function' ? next(current.key === key ? current.theme : getInitialTheme(key)) : next,
    }));
    const setTheme = (nextTheme: Theme) => recordDevInteraction('theme-change', () => transitionTheme(()=>flushSync(()=>setThemeState(nextTheme))));
    return {
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme: (event) => recordDevInteraction('theme-change', () => transitionTheme(()=>flushSync(()=>setThemeState(current=>current==='dark'?'light':'dark')),event?.currentTarget)),
    };
  }, [theme,key]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
