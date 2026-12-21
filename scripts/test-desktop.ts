import { spawnSync } from "node:child_process";

// Embed the production build. A distinct identifier and private webview keep launcher state isolated.
const result = spawnSync("cargo", ["run", "--manifest-path", "src-tauri/Cargo.toml", "--example", "desktop"], {
  stdio: "inherit",
  env: {
    ...process.env,
    TAURI_CONFIG: JSON.stringify({
      identifier: "dev.flare.desktop-fixture",
      build: { devUrl: null },
      bundle: { resources: [] },
    }),
  },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
