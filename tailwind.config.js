/** @type {import('tailwindcss').Config} */

/** Escala "indigo" redirecionada para os tokens Positivus (variáveis trocadas no tema escuro). */
const accent = Object.fromEntries(
  ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'].map((k) => [
    k,
    `rgb(var(--accent-${k}) / <alpha-value>)`,
  ]),
);

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        indigo: accent,
        // Neutros do Positivus (cinza #F3F3F3 e escuro #191A23) no lugar do slate azulado.
        slate: {
          50: '#F3F3F3',
          100: '#EAEAEB',
          200: '#D9D9DC',
          300: '#BDBDC3',
          400: '#8E8F99',
          500: '#6B6C76',
          600: '#4E4F5A',
          700: '#393A45',
          800: '#2A2B36',
          900: '#191A23',
          950: '#101117',
        },
        lime: { DEFAULT: '#B9FF66', soft: '#E6FFCC' },
        ink: { DEFAULT: '#191A23', soft: '#2A2B36' },
        paper: '#FFF8E8',
      },
      borderRadius: {
        lg: '0.5rem',
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        // Neobrutalismo: sombra sólida deslocada na diagonal, sem desfoque.
        hard: '5px 5px 0 0 #191A23',
        'hard-sm': '3px 3px 0 0 #191A23',
        'hard-lg': '8px 8px 0 0 #191A23',
        'hard-lime': '5px 5px 0 0 #B9FF66',
        'hard-light': '5px 5px 0 0 #F3F3F3',
        'hard-light-sm': '3px 3px 0 0 #F3F3F3',
      },
    },
  },
  plugins: [],
};
