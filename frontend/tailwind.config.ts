import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#163D33' },
        gold: { DEFAULT: '#DDC48D' },
        secondary: { DEFAULT: '#367A60' },
        surface: { DEFAULT: '#F7F6F0' },
      },
      fontFamily: {
        arabic: ['Cairo', 'Tahoma', 'sans-serif'],
        latin: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        // Elderly-accessible voter text and headings (see master file "Design and scaffolding").
        voter: ['1.25rem', { lineHeight: '1.9' }],
        'voter-sm': ['1.125rem', { lineHeight: '1.8' }],
        heading: ['2rem', { lineHeight: '1.4' }],
        'heading-sm': ['1.625rem', { lineHeight: '1.4' }],
      },
      minHeight: { touch: '3.5rem', 'touch-lg': '4rem' },
    },
  },
  plugins: [],
} satisfies Config;
