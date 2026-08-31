import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/yasiwang/",
  publicDir: "pwa-public",
  build: {
    outDir: "dist-pages",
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
