/** @type {import('tailwindcss').Config} */
// Austurspil design tokens. Values live as CSS variables in src/index.css.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: v('ink-950'), 900: v('ink-900'), 850: v('ink-850'), 800: v('ink-800'), 700: v('ink-700'), 600: v('ink-600') },
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        fg: { DEFAULT: v('fg'), muted: v('fg-muted'), faint: v('fg-faint') },
        crimson: { DEFAULT: v('crimson'), deep: v('crimson-deep'), fg: v('crimson-fg') },
        steel: { DEFAULT: v('steel'), deep: v('steel-deep') },
        silver: { DEFAULT: v('silver'), deep: v('silver-deep') },
        aurora: { DEFAULT: v('aurora'), deep: v('aurora-deep') },
        // accent = primary action colour (crimson by default; cosmetic themes may shift it)
        accent: { DEFAULT: v('accent'), ink: v('accent-ink'), fg: v('accent-fg') },
        ok: v('ok'),
        warn: v('warn'),
      },
      fontFamily: {
        display: ['"Exo 2"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }],
      },
      // Sharp, mountain-cut geometry: small radii everywhere
      borderRadius: { sm: '2px', DEFAULT: '3px', md: '4px', lg: '4px', xl: '6px', '2xl': '8px' },
      boxShadow: {
        card: '0 1px 0 0 rgb(255 255 255 / 0.05) inset, 0 18px 40px -24px rgb(0 0 0 / 0.9)',
        lift: '0 30px 60px -30px rgb(0 0 0 / 0.95)',
        crimson: '0 10px 30px -12px rgb(var(--crimson) / 0.55)',
      },
      transitionTimingFunction: { brand: 'cubic-bezier(.2,.7,.2,1)' },
      transitionDuration: { fast: '120ms', base: '200ms', slow: '420ms' },
      screens: { xs: '400px', '3xl': '1920px' },
    },
  },
  plugins: [],
};
