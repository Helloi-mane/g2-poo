import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // Com VITE_USAR_MOCK=false o app chama /api e /uploads no próprio endereço do Vite,
  // e o Vite repassa para a API (main.ts) na porta 3000. Assim o cookie de sessão
  // funciona e o celular na mesma rede só precisa acessar o Vite.
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/uploads": "http://localhost:3000",
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icone.svg"],
      manifest: {
        name: "Unifood — Marketplace do campus",
        short_name: "Unifood",
        description: "Compre e venda comidas e desapegos dentro do campus.",
        lang: "pt-BR",
        theme_color: "#EA1D2C",
        background_color: "#FFFFFF",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        icons: [
          { src: "icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "icone-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
        ],
      },
    }),
  ],
});
