/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FFF6E8', paper: '#FFFCF6', red: { DEFAULT: '#B9232F', deep: '#8C1721', soft: '#F8E1DC' },
        char: '#241B18', brown: '#66534A', amber: '#E5A64B', line: '#E6D8CA', focus: '#155B9A', leaf: '#2F7D4B',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        num: ['Oswald', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      boxShadow: { card: '0 1px 0 rgba(36,27,24,.04), 0 10px 30px -12px rgba(140,23,33,.18)', lift: '0 20px 40px -18px rgba(140,23,33,.45)' },
    },
  },
  plugins: [],
};
