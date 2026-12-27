/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        display: ['"Newsreader"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          DEFAULT: 'var(--surface)',
          low: 'var(--surface-low)',
          container: 'var(--surface-container)',
          elevated: 'var(--surface-elevated)',
        },
        ink: {
          DEFAULT: 'var(--on-surface)',
          muted: 'var(--secondary)',
        },
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          foreground: 'var(--on-primary)',
          soft: 'var(--primary-soft)',
        },
        featured: {
          DEFAULT: 'var(--featured-bg)',
          border: 'var(--featured-border)',
          inner: 'var(--featured-inner)',
          foreground: 'var(--featured-text)',
          muted: 'var(--featured-muted)',
        },
        outline: {
          DEFAULT: 'var(--outline)',
          variant: 'var(--outline-variant)',
        },
        status: {
          success: 'var(--success)',
          'success-bg': 'var(--success-bg)',
          warning: 'var(--warning)',
          'warning-bg': 'var(--warning-bg)',
          error: 'var(--error)',
          'error-bg': 'var(--error-bg)',
        },
      },
      borderRadius: {
        card: '16px',
        input: '12px',
      },
    },
  },
  plugins: [],
};
