/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          900: '#0a1628',
          800: '#0f1d32',
          700: '#152642',
          600: '#1a2f52',
        },
        gold: {
          50: '#fdf9ef',
          500: '#d4a853',
          400: '#e0b968',
          300: '#e8c882',
          600: '#b8912e',
          700: '#9a7720',
        },
        cream: {
          100: '#fdfbf7',
          200: '#f8f4eb',
          300: '#f0e9db',
        }
      },
      fontFamily: {
        display: ['Playfair Display', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
