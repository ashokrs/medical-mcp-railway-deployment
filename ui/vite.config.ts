import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Builds the MedEvidence page into ../public, which Express serves locally and Vercel serves from its CDN.
// The classic dashboard lives in public/classic and is left alone (emptyOutDir: false).
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss()],
  build: { outDir: "../public", emptyOutDir: false, assetsDir: "assets", sourcemap: false },
  server: { port: 5173, proxy: { "/api": "http://localhost:3000", "/health": "http://localhost:3000" } },
});
