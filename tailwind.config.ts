import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          50: "#f4f6fb",
          100: "#e4e9f5",
          200: "#c8d2ea",
          300: "#a5b7d8",
          400: "#7a92bc",
          500: "#5870a1",
          600: "#435781",
          700: "#364665",
          800: "#283449",
          900: "#1b2231"
        },
        coral: {
          500: "#e76f51",
          600: "#d95b3f"
        },
        moss: {
          500: "#4f8a6f",
          600: "#3c6e58"
        }
      },
      boxShadow: {
        card: "0 20px 60px rgba(27, 34, 49, 0.12)"
      }
    }
  },
  plugins: []
} satisfies Config;
