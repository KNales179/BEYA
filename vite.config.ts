import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// The API is reached at /api on the app's own address: in development Vite passes it to the backend on
// port 5000 (npm run dev in backend/), and on Vercel a rewrite in vercel.json passes it to Render.
const api = { "/api": { target: "http://localhost:5000", changeOrigin: true } };

export default defineConfig({
  server: { proxy: api },
  preview: { proxy: api },
  plugins: [
    react(),
    tailwindcss(),
    // The installable app (Plan/02 §11): a manifest, and a service worker that keeps the app on the
    // device so it opens offline. A new version waits for the teacher to say "Update", never a surprise
    // reload while scores are being typed.
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "BEYA — Your Everyday Teaching Companion",
        short_name: "BEYA",
        description: "Gradebook, attendance, assessments and lesson plans for Philippine teachers.",
        lang: "en-PH",
        theme_color: "#FFF7FA",
        background_color: "#FFF7FA",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
