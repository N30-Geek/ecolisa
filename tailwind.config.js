/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    borderRadius: {
      none: '0px',
      sm: 'var(--radius-sm, 2px)',
      DEFAULT: 'var(--radius-md, 4px)',
      md: 'var(--radius-md, 4px)',
      lg: 'var(--radius-lg, 6px)',
      xl: 'var(--radius-xl, 8px)',
      '2xl': 'var(--radius-2xl, 12px)',
      '3xl': 'var(--radius-3xl, 16px)',
      full: 'var(--radius-full, 9999px)',
    },
    extend: {
      colors: {
        brand: {
          50: 'var(--brand-50, #eef2ff)',
          100: 'var(--brand-100, #e0e7ff)',
          200: 'var(--brand-200, #c7d2fe)',
          300: 'var(--brand-300, #a5b4fc)',
          400: 'var(--brand-400, #818cf8)',
          500: 'var(--brand-500, #6366f1)',
          600: 'var(--brand-600, #4f46e5)',
          700: 'var(--brand-700, #4338ca)',
          800: 'var(--brand-800, #3730a3)',
          900: 'var(--brand-900, #312e81)',
          950: 'var(--brand-950, #1e1b4b)',
        },
        indigo: {
          50: 'var(--brand-50, #eef2ff)',
          100: 'var(--brand-100, #e0e7ff)',
          200: 'var(--brand-200, #c7d2fe)',
          300: 'var(--brand-300, #a5b4fc)',
          400: 'var(--brand-400, #818cf8)',
          500: 'var(--brand-500, #6366f1)',
          600: 'var(--brand-600, #4f46e5)',
          700: 'var(--brand-700, #4338ca)',
          800: 'var(--brand-800, #3730a3)',
          900: 'var(--brand-900, #312e81)',
          950: 'var(--brand-950, #1e1b4b)',
        },
        academia: {
          bg: '#f4f6fb',
          sidebar: '#ffffff',
          card: '#ffffff',
          accent: '#5570f1',
          text: '#1c1d22',
          muted: '#6b7280',
          border: '#e5e7eb',
        }
      },
      fontFamily: {
        sans: ['var(--font-sans)', '"Segoe UI Variable Text"', '"Segoe UI Variable"', '"Segoe UI"', '-apple-system', 'BlinkMacSystemFont', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'Consolas', '"Courier New"', 'monospace'],
        document: ['var(--font-document)', 'Cambria', '"Times New Roman"', 'Times', 'Georgia', 'serif'],
        documentSans: ['var(--font-document-sans)', 'Calibri', 'Arial', '"Segoe UI"', 'sans-serif'],
      },
      fontSize: {
        '3xs': ['0.625rem', { lineHeight: '0.85rem' }],   // 10px
        '2xs': ['0.6875rem', { lineHeight: '0.95rem' }],  // 11px
        'xs': ['0.75rem', { lineHeight: '1.05rem' }],     // 12px
        'sm': ['0.8125rem', { lineHeight: '1.15rem' }],   // 13px
        'base': ['0.875rem', { lineHeight: '1.25rem' }],  // 14px (standard desktop ERP)
        'md': ['0.9375rem', { lineHeight: '1.35rem' }],   // 15px
        'lg': ['1rem', { lineHeight: '1.4rem' }],         // 16px
        'xl': ['1.125rem', { lineHeight: '1.5rem' }],     // 18px
        '2xl': ['1.25rem', { lineHeight: '1.65rem' }],    // 20px
        '3xl': ['1.5rem', { lineHeight: '1.9rem' }],      // 24px
        '4xl': ['1.75rem', { lineHeight: '2.15rem' }],    // 28px
      },
      screens: {
        'compact': '1200px',
        'laptop': '1366px',
        'fhd': '1920px',
        'qhd': '2560px',
        '4k': '3840px',
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(0, 0, 0, 0.05)',
        'glass': '0 8px 32px 0 rgba(31, 38, 135, 0.07)',
      },
      spacing: {
        '4.5': '1.125rem',
        '8.5': '2.125rem',
      },
    },
  },
  plugins: [],
}
