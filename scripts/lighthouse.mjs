// Lighthouse CI móvil sobre dist/: rendimiento, accesibilidad, buenas prácticas y SEO.
// Uso: npm run lighthouse (requiere `npm run build` antes)
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { findChrome } from "./lib/browser.mjs";

if (!existsSync("dist")) {
  console.error("Falta dist/. Ejecutá `npm run build` o `npm run verificar`.");
  process.exit(1);
}

const result = spawnSync("npx", ["lhci", "autorun", "--config=./lighthouserc.json"], {
  stdio: "inherit",
  env: { ...process.env, CHROME_PATH: findChrome() },
});

process.exit(result.status ?? 1);
