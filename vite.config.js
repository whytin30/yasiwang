import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { sites } from "@openai/sites-vite-plugin";

export default defineConfig({
  server: { host: "0.0.0.0" },
  build: { chunkSizeWarningLimit: 1100 },
  plugins: [sites(), VitePWA({
    registerType: "autoUpdate",
    injectRegister: "auto",
    manifest: false,
    workbox: {
      globPatterns: ["**/*.{html,js,css,json,png,svg,webmanifest}"],
      cleanupOutdatedCaches: true,
    },
  })],
});
