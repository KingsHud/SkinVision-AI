import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { usePreferences } from '../../contexts/PreferencesContext';

interface ThemeToggleProps {
  className?: string;
}

// Switch in the top-right corner. Shows the theme you will switch to.
const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { resolvedTheme, toggleTheme } = usePreferences();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={isDark}
      aria-label="Dark mode"
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative inline-flex h-11 w-[4.75rem] flex-shrink-0 items-center rounded-full border border-white/15 bg-white/10 p-1 transition-colors duration-200 hover:bg-white/15 ${className}`}
    >
      <span className="sr-only">{isDark ? 'Dark mode on' : 'Dark mode off'}</span>
      <Sun size={16} className="absolute left-3 text-amber-200" aria-hidden="true" />
      <Moon size={16} className="absolute right-3 text-emerald-100" aria-hidden="true" />
      <span
        aria-hidden="true"
        className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full shadow-md transition-transform duration-300 ${
          isDark ? 'translate-x-[2.25rem] bg-[#0f2a24] text-emerald-200' : 'translate-x-0 bg-white text-amber-500'
        }`}
      >
        {isDark ? <Moon size={16} /> : <Sun size={16} />}
      </span>
    </button>
  );
};

export default ThemeToggle;
