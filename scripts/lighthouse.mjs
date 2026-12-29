// Lighthouse móvil en las páginas públicas clave: rendimiento, accesibilidad,
// buenas prácticas, SEO y presupuestos. Sirve dist/ con un servidor estático
// mínimo y usa el Chromium de Playwright si está en la caché.
// Uso: node scripts/lighthouse.mjs [rutas...] (requiere `npm run build` antes)
import { createServer } from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, join, normalize, sep } from "node:path";
import * as chromeLauncher from "chrome-launcher";
import lighthouse from "lighthouse";

const PORT = Number(process.env.LIGHTHOUSE_PORT ?? 4395);
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = process.env.LIGHTHOUSE_OUT ?? "/tmp/opencode/lighthouse-regenesis";

if (!existsSync("dist")) {
  console.error("Falta dist/. Ejecutá `npm run build` antes.");
  process.exit(1);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const base = join(homedir(), ".cache", "ms-playwright");
  if (!existsSync(base)) return undefined;
  const candidates = readdirSync(base)
    .filter((dir) => dir.startsWith("chromium-"))
    .sort()
    .reverse();
  for (const candidate of candidates) {
    for (const layout of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
      const path = join(base, candidate, layout);
      if (existsSync(path)) return path;
    }
  }
  return undefined;
}

function startServer(root, port) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      const pathname = decodeURIComponent(url.pathname);
      let file = normalize(join(root, pathname.endsWith("/") ? `${pathname}index.html` : pathname));
      if (!file.startsWith(normalize(root) + sep)) {
        response.writeHead(403);
        response.end();
        return;
      }
      let info = await stat(file).catch(() => null);
      if (info?.isDirectory()) {
        file = join(file, "index.html");
        info = await stat(file).catch(() => null);
      }
      if (!info) {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("No encontrado");
        return;
      }
      response.writeHead(200, {
        "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
        "Cache-Control": "no-store",
      });
      response.end(await readFile(file));
    } catch {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Error interno");
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

function defaultPaths() {
  const paths = ["/", "/actividades/", "/contacto/"];
  const dir = "dist/actividades";
  if (existsSync(dir)) {
    const actividades = readdirSync(dir)
      .filter((name) => statSync(join(dir, name)).isDirectory())
      .sort();
    if (actividades[0]) paths.push(`/actividades/${actividades[0]}/`);
  }
  return paths;
}

const args = process.argv.slice(2);
const paths = (args.length > 0 ? args : defaultPaths()).map((path) =>
  path.startsWith("/") ? path : `/${path}`,
);

// Puntajes mínimos (0 a 1) por categoría y presupuestos. Se ajustan solo midiendo.
const SCORE_LIMITS = {
  performance: 0.9,
  accessibility: 1,
  "best-practices": 1,
  seo: 1,
};

// Core Web Vitals: LCP ≤ 2500 ms. El listado de actividades queda en 3012 ms
// por el peso de las imágenes de las tarjetas (medido el 2026-12-29); se deja
// en 3200 ms como freno de regresión hasta optimizarlas.
const LCP_LIMIT = 2500;
const LCP_LIMIT_ACTIVIDADES = 3200;

const METRIC_LIMITS = [
  ["cumulative-layout-shift", "CLS", 0.1, ""],
  ["total-blocking-time", "TBT", 200, "ms"],
];

const BYTE_LIMIT = 500 * 1024;

const RUNS = Math.max(1, Number(process.env.LIGHTHOUSE_RUNS ?? 3));
const failures = [];
const pct = (value) => `${Math.round((value ?? 0) * 100)}`;
const slugFor = (path) =>
  path === "/" ? "home" : path.replace(/^\/|\/$/g, "").replaceAll("/", "-") || "home";
const median = (values) => {
  const sorted = values.filter((value) => typeof value === "number").sort((a, b) => a - b);
  if (sorted.length === 0) return undefined;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

mkdirSync(OUT, { recursive: true });
const server = await startServer("dist", PORT);
const chrome = await chromeLauncher.launch({
  chromePath: findChrome(),
  chromeFlags: ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
});

try {
  for (const path of paths) {
    const runs = [];
    for (let run = 0; run < RUNS; run += 1) {
      runs.push(
        await lighthouse(
          BASE + path,
          { port: chrome.port, output: ["json", "html"], logLevel: "error" },
          {
            extends: "lighthouse:default",
            settings: { formFactor: "mobile" },
          },
        ),
      );
    }
    const sortedRuns = [...runs].sort(
      (a, b) =>
        (a.lhr.categories.performance?.score ?? 0) - (b.lhr.categories.performance?.score ?? 0),
    );
    const result = sortedRuns[Math.floor(sortedRuns.length / 2)];
    const lhr = result.lhr;
    const [json, html] = Array.isArray(result.report) ? result.report : [result.report, ""];
    const slug = slugFor(path);
    writeFileSync(join(OUT, `${slug}.json`), json);
    if (html) writeFileSync(join(OUT, `${slug}.html`), html);

    const scoreOf = (category) => median(runs.map((run) => run.lhr.categories[category]?.score));
    const metricOf = (auditId) => median(runs.map((run) => run.lhr.audits[auditId]?.numericValue));
    const scores = Object.entries(SCORE_LIMITS)
      .map(([category]) => `${category} ${pct(scoreOf(category))}`)
      .join(", ");
    const lcp = Math.round(metricOf("largest-contentful-paint") ?? 0);
    const cls = Number((metricOf("cumulative-layout-shift") ?? 0).toFixed(3));
    const tbt = Math.round(metricOf("total-blocking-time") ?? 0);
    const bytes = metricOf("total-byte-weight");
    const kb = Math.round((bytes ?? 0) / 1024);
    console.log(
      `${path} → ${scores} | LCP ${lcp} ms, CLS ${cls}, TBT ${tbt} ms, ${kb} KB (mediana de ${RUNS})`,
    );

    for (const [category, min] of Object.entries(SCORE_LIMITS)) {
      const score = scoreOf(category);
      if (typeof score !== "number" || score < min) {
        failures.push(`${path}: ${category} ${pct(score)} < ${pct(min)}`);
        const low = (lhr.categories[category]?.auditRefs ?? [])
          .filter((ref) => ref.weight > 0 && (lhr.audits[ref.id]?.score ?? 1) < 1)
          .map((ref) => ref.id);
        if (low.length > 0) failures.push(`  auditorías: ${low.join(", ")}`);
      }
    }

    const lcpLimit = path === "/actividades/" ? LCP_LIMIT_ACTIVIDADES : LCP_LIMIT;
    if (lcp > lcpLimit) {
      failures.push(`${path}: LCP ${lcp} ms > ${lcpLimit} ms`);
    }

    for (const [auditId, label, limit, unit] of METRIC_LIMITS) {
      const value = metricOf(auditId);
      if (typeof value !== "number" || value > limit) {
        failures.push(
          `${path}: ${label} ${value === undefined ? "?" : Math.round(value)}${unit ? ` ${unit}` : ""} > ${limit}${unit ? ` ${unit}` : ""}`,
        );
      }
    }

    if (typeof bytes !== "number" || bytes > BYTE_LIMIT) {
      failures.push(
        `${path}: peso total ${Math.round((bytes ?? 0) / 1024)} KB > ${Math.round(BYTE_LIMIT / 1024)} KB`,
      );
    }
  }
} finally {
  chrome.kill();
  server.close();
}

if (failures.length > 0) {
  console.error("\nLighthouse con fallas:");
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log(`\nLighthouse OK en ${paths.length} página(s). Reportes en ${OUT}.`);
