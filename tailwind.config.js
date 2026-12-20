/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        orv: {
          bg: '#040814',
          panel: '#081228',
          cyan: '#00d2ff',
          sky: '#38bdf8',
          gold: '#fbbf24',
          crimson: '#f43f5e',
        },
        parchment: {
          50: '#faf6ec',
          100: '#f3ebd7',
          200: '#e6d6b5',
          300: '#d5bd8c',
          400: '#bfa065',
          500: '#a68548',
        },
        ink: {
          900: '#16110d',
          800: '#241c15',
          700: '#3a2e23',
        },
      },
      fontFamily: {
        display: ['Rajdhani', 'sans-serif'],
        stele: ['Cinzel', 'serif'],
        cinzel: ['Cinzel', 'Georgia', 'serif'],
        system: ["'Chakra Petch'", "'Rajdhani'", 'Inter', 'system-ui', 'sans-serif'],
        hud: ["'Rajdhani'", "'Chakra Petch'", 'Inter', 'system-ui', 'sans-serif'],
        'comic-display': ['Bangers', "'Barlow Condensed'", 'sans-serif'],
        'comic-title': ["'Barlow Condensed'", 'Inter', 'sans-serif'],
        'comic-body': ["'Comic Neue'", 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        inter: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        newsreader: ['Newsreader', 'Georgia', 'serif'],
        garamond: ["'EB Garamond'", 'Georgia', 'serif'],
        atkinson: ["'Atkinson Hyperlegible'", 'Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      keyframes: {
        'orv-open': {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'orv-pulse': {
          '0%, 100%': { opacity: '0.65' },
          '50%': { opacity: '1' },
        },
        'orv-scan': {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' },
        },
      },
      animation: {
        'orv-open': 'orv-open 0.28s cubic-bezier(0.16, 1, 0.3, 1) both',
        'orv-pulse': 'orv-pulse 2.6s ease-in-out infinite',
        'orv-scan': 'orv-scan 6s linear infinite',
      },
    },
  },
  plugins: [],
};
