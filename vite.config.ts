import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";
const proxy = { "/api": "http://127.0.0.1:5271" };
export default defineConfig({
  server: {
    proxy,
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.{crt,pem,key}",
        "**/.git/**",
        "**/.npm-cache/**",
        "**/supabase/**",
        "**/server/**",
      ],
    },
  },
  preview: { proxy },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      manifest: {
        name: "AGROPECUÁRIA VALE DAS ARARAS",
        short_name: "Vale das Araras",
        lang: "pt-BR",
        start_url: "/",
        display: "standalone",
        background_color: "#F4F0E7",
        theme_color: "#121411",
        icons: [
          ...[192, 512].map((size) => ({
            src: "/icon-" + size + ".png",
            sizes: size + "x" + size,
            type: "image/png",
          })),
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,svg,png,webp}"],
        navigateFallbackDenylist: [/^\/(api|auth|storage|rest)(?:\/|$)/],
      },
    }),
  ],
});
