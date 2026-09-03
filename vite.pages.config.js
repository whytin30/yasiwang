import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { AUDIO_CACHE_NAME } from "./src/audio-cache-name.js";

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
      runtimeCaching: [{
        urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.includes("/audio/words/") && url.pathname.endsWith(".mp3"),
        handler: "CacheFirst",
        options: { cacheName: AUDIO_CACHE_NAME },
      }],
    },
  })],
});
