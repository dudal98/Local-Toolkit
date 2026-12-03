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
        // Neutros: fundos quentes (sem cinzas lavados) e preto #0F0F0F do NeoBrutalism.
        slate: {
          50: '#FFFEF0',
          100: '#F7F4DC',
          200: '#D6D3BE',
          300: '#B5B2A0',
          400: '#8A8880',
          500: '#666666',
          600: '#4A4A4A',
          700: '#333333',
          800: '#262626',
          900: '#0F0F0F',
          950: '#141414',
        },
        // Destaque principal: verde-limão.
        lime: { DEFAULT: '#B9FF66', soft: '#E6FFCC' },
        ink: { DEFAULT: '#0F0F0F', soft: '#262626' },
        paper: '#FFFEF0',
      },
      // Regra 1: raio máximo de 4px em tudo que é estrutural (círculos usam rounded-full).
      borderRadius: {
        sm: '2px',
        DEFAULT: '4px',
        md: '4px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
        '3xl': '4px',
      },
      borderWidth: {
        2: '3px',
      },
      // Regra 2: sombra dura deslocada, sem desfoque e sempre preta 100%.
      boxShadow: {
        sm: '2px 2px 0 0 #0F0F0F',
        DEFAULT: '3px 3px 0 0 #0F0F0F',
        md: '4px 4px 0 0 #0F0F0F',
        lg: '5px 5px 0 0 #0F0F0F',
        xl: '8px 8px 0 0 #0F0F0F',
        '2xl': '8px 8px 0 0 #0F0F0F',
        hard: '5px 5px 0 0 #0F0F0F',
        'hard-sm': '3px 3px 0 0 #0F0F0F',
        'hard-lg': '8px 8px 0 0 #0F0F0F',
        'hard-lime': '5px 5px 0 0 #B9FF66',
        'hard-light': '5px 5px 0 0 #F7F4DC',
        'hard-light-sm': '3px 3px 0 0 #F7F4DC',
      },
    },
  },
  plugins: [],
};
