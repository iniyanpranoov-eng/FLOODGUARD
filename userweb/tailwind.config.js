/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#142B45',
          dark: '#0E1F33',
        },
        brand: {
          DEFAULT: '#2563EB',
          dark: '#1D4ED8',
          tint: '#EFF6FF',
        },
        canvas: '#F4F7FB',
        ink: {
          DEFAULT: '#1E293B',
          muted: '#64748B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
