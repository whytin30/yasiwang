import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/pwa/",
  publicDir: "pwa-public",
  server: { host: "0.0.0.0" },
  build: {
    outDir: "public/pwa",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1100,
  },
  plugins: [VitePWA({
    registerType: "autoUpdate",
    injectRegister: "auto",
    manifest: false,
    workbox: {
      globPatterns: ["**/*.{html,js,css,json,png,svg,webmanifest}"],
      cleanupOutdatedCaches: true,
    },
  })],
});
