/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Design tokens for the UI Development Standard (dark security-console
        // theme). Kept as semantic names so future milestones (Analysis
        // Center, Scan History, Threat Intelligence, etc.) reuse the same
        // palette instead of hardcoding slate/emerald shades ad hoc.
        surface: {
          DEFAULT: '#0a0d0b', // page background
          raised: '#121613', // cards, sidebar, topbar
          hover: '#181d19'
        },
        border: {
          DEFAULT: '#1f2622'
        },
        brand: {
          DEFAULT: '#22c55e', // primary accent green
          hover: '#16a34a',
          muted: '#14532d'
        },
        risk: {
          high: '#ef4444', // High risk / phishing / malicious
          medium: '#f59e0b', // Medium risk / suspicious
          low: '#22c55e' // Low risk / safe
        }
      },
      keyframes: {
        blob: {
          '0%, 100%': { transform: 'translate(0px, 0px) scale(1)' },
          '33%': { transform: 'translate(30px, -40px) scale(1.1)' },
          '66%': { transform: 'translate(-20px, 20px) scale(0.95)' }
        },
        'blob-slow': {
          '0%, 100%': { transform: 'translate(0px, 0px) scale(1)' },
          '50%': { transform: 'translate(-30px, 30px) scale(1.08)' }
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' }
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(34, 197, 94, 0.4)' },
          '70%': { boxShadow: '0 0 0 10px rgba(34, 197, 94, 0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(34, 197, 94, 0)' }
        },
        shimmer: {
          '0%': { backgroundPosition: '-500px 0' },
          '100%': { backgroundPosition: '500px 0' }
        },
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        'grid-pan': {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '48px 48px' }
        }
      },
      animation: {
        blob: 'blob 14s infinite ease-in-out',
        'blob-slow': 'blob-slow 18s infinite ease-in-out',
        float: 'float 5s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 2.2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 2.5s linear infinite',
        'fade-in-up': 'fade-in-up 0.5s ease-out both',
        'grid-pan': 'grid-pan 6s linear infinite'
      }
    }
  },
  plugins: []
};
