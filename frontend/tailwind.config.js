/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "var(--border)",
        background: "var(--bg-body)",
        card: "var(--bg-card)",
        accent: "var(--accent)",
        neo: {
          bg: '#FAF8F5',
          border: '#000000',
          yellow: '#FACC15',
          yellowLight: '#FEF9C3',
          pink: '#FB7185',
          pinkLight: '#FFE4E6',
          purple: '#A855F7',
          purpleLight: '#F3E8FF',
          blue: '#38BDF8',
          blueLight: '#E0F2FE',
          green: '#22C55E',
          greenLight: '#DCFCE7',
          orange: '#FB923C',
          orangeLight: '#FFEDD5',
        },
      },
      boxShadow: {
        'neo-sm': '2px 2px 0px #000000',
        'neo': '3px 3px 0px #000000',
        'neo-md': '4px 4px 0px #000000',
        'neo-lg': '6px 6px 0px #000000',
      },
      fontFamily: {
        sans: ['Outfit', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
