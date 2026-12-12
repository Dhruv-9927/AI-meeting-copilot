import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(
  new URL(".", import.meta.url)
);

const entries: Record<string, string> = {
  "service-worker": resolve(
    root,
    "src/background/service-worker.ts"
  ),
  offscreen: resolve(
    root,
    "src/offscreen/offscreen.html"
  ),
};

if (existsSync(resolve(root, "popup.html"))) {
  entries.popup = resolve(root, "popup.html");
}

export default defineConfig({
  plugins: [react()],

  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "chrome116",

    rollupOptions: {
      input: entries,

      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    }
  }
});