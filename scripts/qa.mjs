// Revisión antes de entregar: accesibilidad WCAG 2.2 AA, enlaces, peso, JS,
// LCP, móvil, SEO y flujos críticos. Uso: npm run qa (requiere `npm run build`).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { BASE, launchBrowser, PORT } from "./lib/browser.mjs";
import { serveDist } from "./lib/server.mjs";

if (!existsSync("dist")) {
  console.error("Falta dist/. Ejecutá `npm run build` o `npm run verificar`.");
  process.exit(1);
}

const results = [];
const JS_BUDGET_BYTES = 50 * 1024;
const WEIGHT_BUDGET_BYTES = 500 * 1024;
const LCP_BUDGET_MS = 2500;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
function measureLcp() {
  return new Promise((resolve) => {
    let value = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) value = Math.max(value, entry.startTime);
    });
    observer.observe({ type: "largest-contentful-paint", buffered: true });
    setTimeout(() => {
      observer.disconnect();
      resolve(Math.round(value));
    }, 150);
  });
}

function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "OK   " : "FALLA"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function axeViolations(page) {
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  return page.evaluate(async (tags) => {
    const report = await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: tags,
      },
    });
    return report.violations.map((violation) => `${violation.id} (${violation.nodes.length})`);
  }, WCAG_TAGS);
}

/** Archivo HTML de dist/ que corresponde a una ruta pública. */
function htmlFile(route) {
  if (route === "/") return join("dist", "index.html");
  if (route.endsWith("/")) return join("dist", route.slice(1), "index.html");
  return join("dist", route.slice(1));
}

/** JS inicial de la ruta (scripts inline y archivos locales), comprimido con gzip. */
function initialJsBytes(route) {
  const html = readFileSync(htmlFile(route), "utf8");
  let bytes = 0;
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = match[1] ?? "";
    if (/type=["']application\/ld\+json["']/i.test(attrs)) continue;
    const src = attrs.match(/src=["']([^"']+)["']/i);
    if (src?.[1]?.startsWith("/")) {
      const file = join("dist", src[1]);
      if (existsSync(file)) bytes += gzipSync(readFileSync(file)).length;
    } else {
      bytes += gzipSync(Buffer.from(match[2] ?? "")).length;
    }
  }
  return bytes;
}

/** Rutas de todas las páginas HTML de dist/, sin importar cuántas haya. */
function discoverPages(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...discoverPages(path));
    } else if (entry.name.endsWith(".html")) {
      const rel = relative("dist", path).split(sep).join("/");
      const route =
        rel === "index.html"
          ? "/"
          : rel.endsWith("/index.html")
            ? `/${rel.slice(0, -"index.html".length)}`
            : `/${rel}`;
      found.push(route);
    }
  }
  return found;
}

const allRoutes = discoverPages("dist");
const publicPages = allRoutes
  .filter((route) => route !== "/404.html" && route !== "/404/")
  .sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));

const server = await serveDist({ port: PORT });
let browser;

try {
  browser = await launchBrowser();
  const internalLinks = new Set();

  // 1. Recorrido de todas las páginas públicas: estructura, axe, peso, LCP y móvil.
  for (const route of publicPages) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });

    check(`${route} tiene un solo h1`, (await page.locator("h1").count()) === 1);
    check(
      `sin errores de consola en ${route}`,
      errors.length === 0,
      errors.slice(0, 2).join(" | "),
    );

    const weight = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      let total = nav?.transferSize || 0;
      for (const resource of performance.getEntriesByType("resource")) {
        total += resource.transferSize || 0;
      }
      return total;
    });
    check(
      `${route} pesa menos de ${Math.round(WEIGHT_BUDGET_BYTES / 1024)} KB`,
      weight <= WEIGHT_BUDGET_BYTES,
      `${Math.round(weight / 1024)} KB`,
    );

    const jsBytes = initialJsBytes(route);
    check(`${route} descarga ≤ 50 KB de JS inicial`, jsBytes <= JS_BUDGET_BYTES, `${jsBytes} B`);

    const lcp = await page.evaluate(measureLcp);
    check(`${route} LCP < 2,5 s`, lcp > 0 && lcp < LCP_BUDGET_MS, `${lcp} ms`);

    const violations = await axeViolations(page);
    check(
      `axe sin violaciones WCAG 2.2 AA en ${route}`,
      violations.length === 0,
      violations.join(", "),
    );

    const links = await page.evaluate(() =>
      [...document.querySelectorAll('a[href^="/"]')]
        .map((anchor) => anchor.getAttribute("href"))
        .filter((href) => href && !href.startsWith("//") && !href.startsWith("/#")),
    );
    for (const href of links) internalLinks.add(href);

    // Anchos chicos reales: 390, 360 y 320 en todas las páginas.
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      check(`${route}: sin desborde horizontal a ${width} px`, !overflow);
    }

    // Modo oscuro en todas las páginas.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => localStorage.setItem("regenesis-theme", "dark"));
    await page.reload({ waitUntil: "networkidle" });
    check(
      `${route}: el tema oscuro se aplica`,
      (await page.getAttribute("html", "data-theme")) === "dark",
    );
    const darkViolations = await axeViolations(page);
    check(
      `${route}: axe sin violaciones WCAG 2.2 AA en oscuro`,
      darkViolations.length === 0,
      darkViolations.join(", "),
    );

    await page.close();
  }

  // Todos los enlaces internos de cualquier página responden 200.
  let broken = 0;
  for (const href of internalLinks) {
    const response = await fetch(new URL(href, BASE));
    if (!response.ok) {
      broken += 1;
      console.log(`      enlace roto: ${href} → ${response.status}`);
    }
  }
  check(`enlaces internos responden 200 (${internalLinks.size})`, broken === 0);

  // 2. Tema en la home: tres estados y persistencia.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.evaluate(() => localStorage.removeItem("regenesis-theme"));
    await page.reload({ waitUntil: "networkidle" });

    check("arranca en automático", (await page.getAttribute("html", "data-theme-mode")) === "auto");

    const toggle = page.locator("[data-theme-toggle]:visible").first();
    check("el botón de tema está visible", await toggle.isVisible());
    await toggle.click();
    check("primer toque: claro", (await page.getAttribute("html", "data-theme-mode")) === "light");
    check(
      "la etiqueta anuncia el próximo estado",
      ((await toggle.getAttribute("aria-label")) ?? "").includes("oscuro"),
    );
    await toggle.click();
    check("segundo toque: oscuro", (await page.getAttribute("html", "data-theme-mode")) === "dark");
    await toggle.click();
    check(
      "tercer toque: automático",
      (await page.getAttribute("html", "data-theme-mode")) === "auto",
    );
    await toggle.click();
    await page.reload({ waitUntil: "networkidle" });
    check(
      "la elección persiste al recargar",
      (await page.getAttribute("html", "data-theme-mode")) === "light",
    );
    await page.evaluate(() => localStorage.removeItem("regenesis-theme"));
    await page.close();
  }

  // 3. Menú móvil: abre, cierra con Escape y devuelve el foco.
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const toggle = page.locator("[data-menu-toggle]");
    const menu = page.locator("[data-mobile-menu]");
    check("el menú móvil arranca cerrado", !(await menu.isVisible()));
    await toggle.click();
    check("el menú móvil abre", await menu.isVisible());
    check(
      "el botón anuncia el menú abierto",
      (await toggle.getAttribute("aria-expanded")) === "true",
    );
    await page.keyboard.press("Escape");
    check("el menú se cierra con Escape", !(await menu.isVisible()));
    check(
      "el foco vuelve al botón del menú",
      await toggle.evaluate((element) => element === document.activeElement),
    );
    await page.close();
  }

  // 4. Donar: copiar muestra el estado en el botón y restaura el valor.
  {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/donar/`, { waitUntil: "networkidle" });
    const button = page.locator("[data-copy-value]").first();
    check("Donar tiene botones de copiar", (await page.locator("[data-copy-value]").count()) === 3);

    const before = await button.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { text: element.textContent ?? "", width: rect.width, height: rect.height };
    });
    check(
      "el botón de copiar mide al menos 44 px de alto",
      before.height >= 44,
      `${before.height} px`,
    );

    await button.click();
    await page.waitForTimeout(100);
    const copied = await button.evaluate((element) => ({
      state: element.dataset.copyState,
      text: (element.textContent ?? "").trim(),
      width: element.getBoundingClientRect().width,
      status: document.getElementById("copy-status")?.textContent ?? "",
    }));
    check(
      "al copiar el botón dice ¡Copiado!",
      copied.state === "copied" && copied.text.includes("¡Copiado!"),
    );
    check(
      "al copiar no cambia el ancho del botón",
      Math.abs(copied.width - before.width) < 1,
      `${before.width} → ${copied.width}`,
    );
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    check("el portapapeles recibe el alias", clipboard.length > 0, clipboard);
    check("el aviso accesible anuncia la copia", copied.status.includes("copiado"));

    await page.waitForTimeout(2200);
    check(
      "el botón vuelve a Copiar a los 2 s",
      (await button.evaluate((element) => element.dataset.copyState)) === "idle",
    );

    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("sin permiso"));
    });
    await button.click();
    await page.waitForTimeout(100);
    const failed = await button.evaluate((element) => ({
      state: element.dataset.copyState,
      text: (element.textContent ?? "").trim(),
      status: document.getElementById("copy-status")?.textContent ?? "",
    }));
    check(
      "si falla, el botón muestra No se pudo copiar",
      failed.state === "error" && failed.text.includes("No se pudo copiar"),
    );
    check("el aviso accesible anuncia el error", failed.status.includes("No pudimos"));
    await context.close();
  }

  // 5. Formulario de contacto: correo inválido y envío a WhatsApp.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.addInitScript(() => {
      window.__opened = [];
      window.open = (url) => {
        window.__opened?.push(String(url));
        return null;
      };
    });
    await page.goto(`${BASE}/contacto/`, { waitUntil: "networkidle" });
    await page.fill("#name", "Prueba");
    await page.fill("#email", "no-es-correo");
    await page.fill("#message", "Hola");
    await page.click('#contactForm button[type="submit"]');
    check(
      "el correo inválido muestra el error junto al campo",
      await page.locator("#emailError").isVisible(),
    );
    check(
      "el campo inválido se marca con aria-invalid",
      (await page.getAttribute("#email", "aria-invalid")) === "true",
    );

    await page.fill("#email", "prueba@correo.com");
    await page.click('#contactForm button[type="submit"]');
    const opened = await page.evaluate(() => window.__opened ?? []);
    check(
      "el envío abre WhatsApp con el mensaje",
      opened.length === 1 &&
        opened[0].startsWith("https://wa.me/") &&
        opened[0].includes("Prueba") &&
        opened[0].includes("prueba%40correo.com"),
    );
    check(
      "el estado anuncia que abre WhatsApp",
      ((await page.locator("#contactFormStatus").textContent()) ?? "").includes(
        "Abriendo WhatsApp",
      ),
    );
    await page.close();
  }

  // 6. Actividades: los filtros son botones reales y filtran las tarjetas.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/actividades/`, { waitUntil: "networkidle" });
    const filters = page.locator("[data-activity-filter]");
    check("Actividades tiene filtros por tipo", (await filters.count()) >= 4);

    const taller = page.locator('[data-activity-filter="taller"]');
    await taller.click();
    check(
      "el filtro elegido queda presionado",
      (await taller.getAttribute("aria-pressed")) === "true",
    );
    const visibleTypes = await page.evaluate(() =>
      [...document.querySelectorAll("[data-activity-card]")]
        .filter((card) => !card.hidden)
        .map((card) => card.dataset.activityType),
    );
    check(
      "al filtrar por taller solo quedan tarjetas de taller",
      visibleTypes.length > 0 && visibleTypes.every((type) => type === "taller"),
      visibleTypes.join(", "),
    );
    const sectionState = await page.evaluate(() =>
      [...document.querySelectorAll("[data-activity-section]")].map((section) => ({
        hidden: section.hidden,
        visibleCards: section.querySelectorAll("[data-activity-card]:not([hidden])").length,
      })),
    );
    check(
      "las secciones sin resultados se ocultan",
      sectionState.every((section) => section.hidden === (section.visibleCards === 0)),
    );

    await page.locator('[data-activity-filter="all"]').click();
    check(
      "el filtro Todas vuelve a mostrar tarjetas",
      (await page.locator("[data-activity-card]:not([hidden])").count()) > 0,
    );
    await page.close();
  }

  // 6b. Actividad: toda la tarjeta abre el detalle con un enlace estirado.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/actividades/`, { waitUntil: "networkidle" });
    const card = page.locator("[data-activity-card]:not([hidden])").first();
    const href = await card.locator("h3 a").getAttribute("href");
    check(
      "cada tarjeta de actividad tiene un solo enlace al detalle",
      (await card.locator(`a[href="${href}"]`).count()) === 1,
    );
    await card.scrollIntoViewIfNeeded();
    const summary = await card.locator("p").first().boundingBox();
    if (summary) {
      await page.mouse.click(summary.x + summary.width / 2, summary.y + summary.height / 2);
    }
    await page.waitForURL((url) => url.pathname === href);
    check(
      "tocar cualquier parte de la tarjeta de actividad abre el detalle",
      new URL(page.url()).pathname === href,
      new URL(page.url()).pathname,
    );
    await page.close();
  }

  // 6c. Preguntas frecuentes: toda la tarjeta abre y cierra la respuesta.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(`${BASE}/donar/`, { waitUntil: "networkidle" });
    const details = page.locator("main details").first();
    check(
      "la primera pregunta frecuente arranca cerrada",
      !(await details.evaluate((element) => element.open)),
    );
    await details.scrollIntoViewIfNeeded();
    const closed = await details.boundingBox();
    if (closed) {
      await page.mouse.click(closed.x + closed.width - 14, closed.y + closed.height - 10);
    }
    await page.waitForTimeout(100);
    check(
      "tocar el borde de la tarjeta abre la pregunta frecuente",
      await details.evaluate((element) => element.open),
    );
    const answer = await details.locator("p").first().boundingBox();
    if (answer) {
      await page.mouse.click(answer.x + answer.width / 2, answer.y + answer.height / 2);
    }
    await page.waitForTimeout(100);
    check(
      "tocar la respuesta vuelve a cerrar la pregunta frecuente",
      !(await details.evaluate((element) => element.open)),
    );
    await details.locator("summary").focus();
    await page.keyboard.press("Enter");
    check(
      "el teclado sigue abriendo la pregunta frecuente",
      await details.evaluate((element) => element.open),
    );
    await page.keyboard.press("Enter");
    await page.close();
  }

  // 6d. Botón Volver arriba: aparece al bajar, contrasta y vuelve al inicio.
  {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    const button = page.locator("[data-back-to-top]");
    check(
      "el botón Volver arriba arranca oculto",
      (await button.getAttribute("aria-hidden")) === "true",
    );
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(200);
    const style = await button.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        hidden: element.getAttribute("aria-hidden"),
        background: computed.backgroundColor,
        color: computed.color,
        opacity: computed.opacity,
      };
    });
    check(
      "el botón Volver arriba aparece al bajar",
      style.hidden === "false" && style.opacity === "1",
    );
    check(
      "el botón Volver arriba usa fondo de marca con ícono blanco",
      style.background.startsWith("rgb(") &&
        style.background !== "rgb(255, 255, 255)" &&
        style.color === "rgb(255, 255, 255)",
      `${style.background} / ${style.color}`,
    );
    await button.click();
    await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 3000 });
    check(
      "Volver arriba lleva al inicio de la página",
      (await page.evaluate(() => window.scrollY)) === 0,
    );
    check(
      "Volver arriba devuelve el foco al contenido",
      (await page.evaluate(() => document.activeElement?.id)) === "contenido",
    );
    await page.close();
  }

  // 7. 404, robots, sitemap y datos estructurados.
  {
    const notFound = await fetch(`${BASE}/pagina-que-no-existe/`);
    check("una ruta inexistente responde 404", notFound.status === 404);
    const notFoundBody = await notFound.text();
    check("la página 404 conserva el diseño", notFoundBody.includes("Página no encontrada"));

    const robots = await fetch(`${BASE}/robots.txt`);
    const body = await robots.text();
    check("robots.txt responde 200", robots.ok);
    check("robots.txt apunta al sitemap", body.includes("Sitemap: http"));

    const sitemap = await fetch(`${BASE}/sitemap-index.xml`);
    check("sitemap responde 200", sitemap.ok);
    const sitemaps = readdirSync("dist").filter((file) => /^sitemap-\d+\.xml$/.test(file));
    const sitemapXml = sitemaps.map((file) => readFileSync(join("dist", file), "utf8")).join("\n");
    const locs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => new URL(match[1]).pathname,
    );
    const missing = publicPages.filter((route) => !locs.includes(route));
    check(
      `el sitemap incluye las ${publicPages.length} páginas públicas`,
      missing.length === 0,
      missing.join(", "),
    );

    const page = await browser.newPage();
    await page.goto(`${BASE}/donar/`, { waitUntil: "networkidle" });
    const jsonLd = await page.evaluate(() => {
      const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
      return scripts.map((script) => {
        try {
          return JSON.parse(script.textContent ?? "")?.["@type"];
        } catch {
          return null;
        }
      });
    });
    check("Donar tiene datos estructurados válidos", jsonLd.includes("FAQPage"));
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}

const failed = results.filter((result) => !result.ok);
console.log(
  failed.length === 0
    ? `\n${results.length} comprobaciones en verde.`
    : `\n${failed.length} de ${results.length} comprobaciones fallaron.`,
);
process.exit(failed.length === 0 ? 0 : 1);
