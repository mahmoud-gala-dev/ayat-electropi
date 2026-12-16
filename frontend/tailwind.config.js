/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        bg2: 'var(--bg-2)',
        panel: 'var(--panel)',
        panelSolid: 'var(--panel-solid)',
        line: 'var(--line)',
        ink: 'var(--text)',
        muted: 'var(--muted)',
        violet: 'var(--violet)',
        cyan: 'var(--cyan)',
        pink: 'var(--pink)',
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        bad: 'var(--bad)'
      },
      borderRadius: { xl2: '18px' },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Noto Naskh Arabic', 'system-ui', 'sans-serif'],
        arabic: ['Noto Naskh Arabic', 'Segoe UI', 'system-ui', 'sans-serif']
      },
      boxShadow: { glow: '0 18px 60px -20px rgba(124,92,255,.55)' },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        pulseRing: { '0%': { transform: 'scale(.9)', opacity: '.7' }, '70%': { transform: 'scale(1.25)', opacity: '0' }, '100%': { opacity: '0' } }
      },
      animation: { float: 'float 6s ease-in-out infinite', shimmer: 'shimmer 1.6s linear infinite', pulseRing: 'pulseRing 2.4s ease-out infinite' }
    }
  },
  plugins: []
}
