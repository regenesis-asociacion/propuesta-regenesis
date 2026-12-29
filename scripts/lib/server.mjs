// Servidor estático mínimo para QA y Lighthouse: sirve dist/ con gzip, como
// GitHub Pages en producción, para medir el peso y la velocidad reales.
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import { gzipSync } from "node:zlib";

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

const COMPRESSIBLE = /^(?:text\/|application\/(?:json|xml|javascript)|image\/svg)/;

async function resolveFile(root, pathname) {
  const relative = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
  const file = normalize(join(root, relative));
  if (!file.startsWith(normalize(root) + sep)) return null;

  const info = await stat(file).catch(() => null);
  if (!info) return null;
  if (info.isDirectory()) {
    const index = join(file, "index.html");
    return (await stat(index).catch(() => null)) ? index : null;
  }
  return file;
}

/** Levanta dist/ en 127.0.0.1 y devuelve el servidor. */
export function serveDist({ port, root = "dist" }) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://localhost");
      const pathname = decodeURIComponent(url.pathname);
      const file = await resolveFile(root, pathname);

      if (!file) {
        const notFound = await readFile(join(root, "404.html")).catch(() =>
          Buffer.from("No encontrado"),
        );
        response.writeHead(404, { "Content-Type": TYPES[".html"] });
        response.end(notFound);
        return;
      }

      let body = await readFile(file);
      const type = TYPES[extname(file)] ?? "application/octet-stream";
      const headers = {
        "Content-Type": type,
        "Cache-Control": "no-store",
        Vary: "Accept-Encoding",
      };

      if (COMPRESSIBLE.test(type) && /\bgzip\b/.test(request.headers["accept-encoding"] ?? "")) {
        body = gzipSync(body);
        headers["Content-Encoding"] = "gzip";
      }

      response.writeHead(200, headers);
      response.end(body);
    } catch {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Error interno del servidor de QA");
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}
