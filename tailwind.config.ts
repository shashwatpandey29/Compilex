import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ["Geist Sans", "Inter", "Avenir Next", "Segoe UI", "sans-serif"],
      },
      colors: {
        charcoal: {
          950: "#000000",
          900: "#0A0A0A",
          800: "#121212",
        },
      },
      backgroundImage: {
        "galaxy-grid":
          "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)",
      },
      keyframes: {
        revealUp: {
          "0%": { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        auroraDrift: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(2%, -3%, 0) scale(1.04)" },
        },
        shimmerSweep: {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(120%)" },
        },
        orbitalSpin: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.86)", opacity: "0.32" },
          "100%": { transform: "scale(1.22)", opacity: "0.04" },
        },
      },
      animation: {
        "reveal-up": "revealUp 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards",
        "aurora-drift": "auroraDrift 12s ease-in-out infinite",
        "shimmer-sweep": "shimmerSweep 2.6s ease-in-out infinite",
        "orbital-spin": "orbitalSpin 24s linear infinite",
        "pulse-ring": "pulseRing 1.8s ease-in-out infinite alternate",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(125,211,252,0.2), 0 12px 36px rgba(56,189,248,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
