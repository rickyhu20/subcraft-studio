/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        film: {
          rail: '#12100E',
          stage: '#1B1815',
          inspector: '#151310',
          card: '#24201C',
          hover: '#2E2924',
          canvas: '#0A0908',
          text: '#F5F0EB',
          muted: '#A39A8E',
          subtle: '#787066',
          amber: '#F59E0B',
          amberText: '#FCD34D',
          amberFg: '#17120A',
        },
      },
    },
  },
  plugins: [],
};
