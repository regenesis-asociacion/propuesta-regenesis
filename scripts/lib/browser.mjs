// Utilidades compartidas por el QA y Lighthouse: buscan Chromium y lo lanzan.
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

export const PORT = Number(process.env.QA_PORT ?? process.env.PORT ?? 4399);
export const BASE = process.env.BASE_URL ?? `http://127.0.0.1:${PORT}`;

/** Busca Chromium en CHROME_PATH, la caché de Playwright o el sistema. */
export function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const cache = join(homedir(), ".cache", "ms-playwright");
  if (existsSync(cache)) {
    const candidates = readdirSync(cache)
      .filter((dir) => dir.startsWith("chromium-"))
      .sort()
      .reverse();

    for (const candidate of candidates) {
      for (const layout of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
        const path = join(cache, candidate, layout);
        if (existsSync(path)) return path;
      }
    }
  }

  for (const path of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"]) {
    if (existsSync(path)) return path;
  }

  throw new Error("No se encontró Chromium. Definí CHROME_PATH.");
}

export function launchBrowser() {
  return chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
}
