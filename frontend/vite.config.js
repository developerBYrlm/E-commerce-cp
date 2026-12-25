import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootPkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");
const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version || "2.4.35"),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("/leaflet/") || id.includes("/react-leaflet/")) return "maps";
          if (id.includes("/framer-motion/")) return "motion";
          if (id.includes("/@tanstack/")) return "query";
          return undefined;
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:3320",
      "/uploads": "http://localhost:3320",
      "/socket.io": { target: "http://localhost:3320", ws: true },
    },
  },
});
