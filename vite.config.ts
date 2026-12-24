/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { lingui } from "@lingui/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { parseChangelog } from "./scripts/release/changelog.js";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
// Only the running version's notes go into the app, for Settings > About. The full history stays in CHANGELOG.md.
const release = parseChangelog(readFileSync(new URL("./CHANGELOG.md", import.meta.url), "utf8")).find(
  (item) => item.version === version,
);
export default defineConfig({
  base: "./",
  clearScreen: false,
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_RELEASE_NOTES__: JSON.stringify(release?.items ?? []),
    __APP_RELEASE_DATE__: JSON.stringify(release?.date ?? null),
  },
  // Flags stay separate files, so only the ones on screen load, rather than all of them inside the app's code.
  build: { assetsInlineLimit: (file) => (file.includes("country-flag-icons") ? false : undefined) },
  plugins: [react(), lingui({ macroTransform: true, failOnCompileError: true }), tailwindcss()],
  // Both desktop WebViews support WOFF2. Keep every script and weight, omit the legacy fallback.
  css: {
    postcss: {
      plugins: [
        {
          postcssPlugin: "woff2-only",
          Declaration(decl) {
            if (decl.prop === "src" && decl.value.includes(".woff2")) {
              decl.value = decl.value.replace(/,\s*url\([^)]+\.woff['"]?\)\s*format\(['"]woff['"]\)/g, "");
            }
          },
        },
      ],
    },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    watch: { ignored: ["**/src-tauri/**"] },
  },
  test: { setupFiles: ["src/test-setup.ts"] },
});
