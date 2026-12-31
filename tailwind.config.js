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
          DEFAULT: 'rgb(var(--surface-rgb) / <alpha-value>)',
          low: 'rgb(var(--surface-low-rgb) / <alpha-value>)',
          container: 'rgb(var(--surface-container-rgb) / <alpha-value>)',
          elevated: 'rgb(var(--surface-elevated-rgb) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--on-surface-rgb) / <alpha-value>)',
          muted: 'rgb(var(--secondary-rgb) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'rgb(var(--primary-rgb) / <alpha-value>)',
          hover: 'rgb(var(--primary-hover-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--on-primary-rgb) / <alpha-value>)',
          soft: 'rgb(var(--primary-soft-rgb) / <alpha-value>)',
        },
        featured: {
          DEFAULT: 'rgb(var(--featured-bg-rgb) / <alpha-value>)',
          border: 'rgb(var(--featured-border-rgb) / <alpha-value>)',
          inner: 'rgb(var(--featured-inner-rgb) / <alpha-value>)',
          foreground: 'rgb(var(--featured-text-rgb) / <alpha-value>)',
          muted: 'rgb(var(--featured-muted-rgb) / <alpha-value>)',
        },
        outline: {
          DEFAULT: 'rgb(var(--outline-rgb) / <alpha-value>)',
          variant: 'rgb(var(--outline-variant-rgb) / <alpha-value>)',
        },
        status: {
          success: 'rgb(var(--success-rgb) / <alpha-value>)',
          'success-bg': 'rgb(var(--success-bg-rgb) / <alpha-value>)',
          warning: 'rgb(var(--warning-rgb) / <alpha-value>)',
          'warning-bg': 'rgb(var(--warning-bg-rgb) / <alpha-value>)',
          error: 'rgb(var(--error-rgb) / <alpha-value>)',
          'error-bg': 'rgb(var(--error-bg-rgb) / <alpha-value>)',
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
