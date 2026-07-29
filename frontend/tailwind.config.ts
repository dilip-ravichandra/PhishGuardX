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
      }
    }
  },
  plugins: []
};
