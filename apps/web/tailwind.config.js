import { themeBase, themeColors } from "./theme.palette.js";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Tokens da marca (docs/Apliquefy_Identidade_Visual/06_Tokens), usados pelo funil /lp.
      colors: {
        ...themeColors,
        ap: {
          ink: "#14121C",
          purple: "#7A3BFF",
          "purple-hover": "#6527DC",
          "purple-active": "#5420BF",
          orange: "#FF7A00",
          green: "#22D36A",
          surface: "#F6F4FA",
          "surface-purple": "#F0E9FF",
          border: "#D8D4E2",
          muted: "#625D6C",
          success: "#08773A",
          "success-surface": "#EAF8EF",
          warning: "#A64500",
          "warning-surface": "#FFF2E6",
          error: "#B42318",
          "error-surface": "#FFF0EE",
        },
      },
      fontFamily: {
        "ap-display": ["var(--font-ap-display)", "system-ui", "sans-serif"],
        "ap-body": ["var(--font-ap-body)", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      borderRadius: { "ap-tag": "6px", "ap-control": "10px", "ap-card": "16px" },
      // Motion: tokens em globals.css (:root). Mesma curva do SidePanel (ease-in-out padrão do Tailwind).
      transitionDuration: { fast: "var(--motion-fast)", base: "var(--motion-base)", slow: "var(--motion-slow)" },
      transitionTimingFunction: { motion: "var(--ease-motion)" },
      keyframes: {
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "fade-out": { from: { opacity: "1" }, to: { opacity: "0" } },
        "slide-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "slide-down": { from: { opacity: "1", transform: "translateY(0)" }, to: { opacity: "0", transform: "translateY(8px)" } },
        "scale-in": { from: { opacity: "0", transform: "scale(0.96)" }, to: { opacity: "1", transform: "scale(1)" } },
        "scale-out": { from: { opacity: "1", transform: "scale(1)" }, to: { opacity: "0", transform: "scale(0.96)" } },
        "sheet-in": { from: { transform: "translateY(100%)" }, to: { transform: "translateY(0)" } },
        "sheet-out": { from: { transform: "translateY(0)" }, to: { transform: "translateY(100%)" } },
        pop: { "0%": { opacity: "0", transform: "scale(0.7)" }, "60%": { opacity: "1", transform: "scale(1.08)" }, "100%": { transform: "scale(1)" } },
        "grow-y": { from: { transform: "scaleY(0)" }, to: { transform: "scaleY(1)" } },
        "grow-x": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        float: { from: { transform: "translateY(0)" }, to: { transform: "translateY(-8px)" } },
      },
      // Entradas usam `both` + delay opcional (stagger); saídas usam `forwards` (seguram o estado final até desmontar).
      animation: {
        "fade-in": "fade-in var(--motion-base) var(--ease-motion) calc(var(--i, 0) * var(--motion-stagger)) both",
        "fade-out": "fade-out var(--motion-base) var(--ease-motion) forwards",
        "slide-up": "slide-up var(--motion-base) var(--ease-motion) calc(var(--i, 0) * var(--motion-stagger)) both",
        "slide-down": "slide-down var(--motion-fast) var(--ease-motion) forwards",
        "scale-in": "scale-in var(--motion-base) var(--ease-motion) both",
        "scale-out": "scale-out var(--motion-fast) var(--ease-motion) forwards",
        "sheet-in": "sheet-in var(--motion-slow) var(--ease-motion) both",
        "sheet-out": "sheet-out var(--motion-slow) var(--ease-motion) forwards",
        pop: "pop var(--motion-slow) var(--ease-motion) both",
        "grow-y": "grow-y var(--motion-slow) var(--ease-motion) calc(var(--i, 0) * var(--motion-stagger)) both",
        "grow-x": "grow-x var(--motion-slow) var(--ease-motion) both",
        // Decorativa (chips da tela de login): vai e volta devagar; o reduced-motion global a congela.
        float: "float 6s ease-in-out infinite alternate",
      },
    },
  },
  plugins: [({ addBase }) => addBase(themeBase)],
};