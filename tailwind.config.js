/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: token('primary'),
          light: token('primary-light'),
          dark: token('primary-dark'),
        },
        'on-primary': token('on-primary'),
        secondary: {
          DEFAULT: token('secondary'),
          light: token('secondary-light'),
          dark: token('secondary-dark'),
        },
        accent: token('accent'),
        success: token('success'),
        warning: token('warning'),
        error: token('error'),
        text: {
          DEFAULT: token('text'),
          light: token('text-light'),
          lighter: token('text-lighter'),
        },
        background: token('background'),
        surface: token('surface'),
        muted: token('muted'),
        line: token('line'),
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['Sora', '"Atkinson Hyperlegible"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        panel: '1.75rem',
        tile: '1rem',
      },
      boxShadow: {
        soft: '0 2px 15px -3px rgb(var(--color-shadow) / 0.12), 0 10px 20px -2px rgb(var(--color-shadow) / 0.06)',
        glass: '0 1px 0 0 rgb(255 255 255 / var(--glass-edge)) inset, 0 18px 40px -18px rgb(var(--color-shadow) / 0.35)',
        glow: '0 10px 30px -10px rgb(var(--color-primary) / 0.55)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
