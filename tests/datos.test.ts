import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTIVITY_MODALITIES, ACTIVITY_TYPES } from "../src/lib/actividades";
import { donacion, donacionEstado } from "../src/lib/donacion";

const DATA_DIR = join(process.cwd(), "src", "data");
const CONTENT_DIR = join(process.cwd(), "src", "content", "actividades");

/** Claves cuyo valor es una ruta, URL o dato técnico y no texto visible. */
const CLAVES_TECNICAS = new Set([
  "imagen",
  "imagenAlt",
  "imagenes",
  "icono",
  "destino",
  "archivo",
  "href",
  "email",
  "logo",
  "favicon",
  "appleTouchIcon",
  "ogImage",
  "ogImageAlt",
  "colores",
  "estilo",
  "formato",
]);

function leerJson(nombre: string): unknown {
  return JSON.parse(readFileSync(join(DATA_DIR, nombre), "utf8"));
}

function textosVisibles(valor: unknown, clave = ""): string[] {
  if (typeof valor === "string") return CLAVES_TECNICAS.has(clave) ? [] : [valor];
  if (Array.isArray(valor)) return valor.flatMap((item) => textosVisibles(item, clave));
  if (valor && typeof valor === "object") {
    return Object.entries(valor).flatMap(([k, v]) => textosVisibles(v, k));
  }
  return [];
}

function frontmatter(contenido: string): { data: Record<string, string>; body: string } {
  const match = contenido.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error("Frontmatter faltante");
  const data: Record<string, string> = {};
  const lineas = match[1].split(/\r?\n/);
  for (let i = 0; i < lineas.length; i += 1) {
    const campo = lineas[i].match(/^([a-zA-Z]+):\s*(.*)$/);
    if (!campo) continue;
    const [, clave, resto] = campo;
    if (resto === ">" || resto === ">-") {
      const partes: string[] = [];
      while (i + 1 < lineas.length && /^\s+/.test(lineas[i + 1])) {
        i += 1;
        partes.push(lineas[i].trim());
      }
      data[clave] = partes.join(" ");
    } else {
      data[clave] = resto.replace(/^["']|["']$/g, "");
    }
  }
  return { data, body: match[2] };
}

describe("textos de los datos", () => {
  const archivos = ["inicio.json", "informacion.json", "quienes-somos.json", "footer.json"];

  for (const archivo of archivos) {
    it(`${archivo} no tiene espacios sobrantes ni errores de marca`, () => {
      const textos = textosVisibles(leerJson(archivo));
      expect(textos.length).toBeGreaterThan(0);
      for (const texto of textos) {
        expect(texto, `espacios al inicio o al final: "${texto}"`).toBe(texto.trim());
        expect(texto, `espacio doble: "${texto}"`).not.toMatch(/ {2,}/);
        expect(texto, `espacio antes de signo: "${texto}"`).not.toMatch(/ [.,;:!?]/);
        expect(texto, `marca sin tilde: "${texto}"`).not.toContain("Regenesis");
      }
    });
  }

  it("Inicio tiene las secciones con texto", () => {
    const inicio = leerJson("inicio.json") as Record<string, Record<string, unknown>>;
    for (const seccion of [
      "portada",
      "sobreNosotros",
      "queHacemos",
      "cambioPosible",
      "llamadoAccion",
    ]) {
      expect(inicio[seccion]).toBeDefined();
    }
    const propuestas = inicio.queHacemos.propuestas as { titulo: string; resumen: string }[];
    expect(propuestas.length).toBeGreaterThan(0);
    for (const propuesta of propuestas) {
      expect(propuesta.titulo.trim().length).toBeGreaterThan(0);
      expect(propuesta.resumen.trim().length).toBeGreaterThan(0);
    }
  });

  it("los datos de contacto y redes están completos", () => {
    const nav = leerJson("navegacion.json") as {
      contact: Record<string, string>;
      social: { label: string; href: string }[];
    };
    for (const campo of ["addressLine1", "addressLine2", "phone", "email"]) {
      expect(nav.contact[campo].trim().length).toBeGreaterThan(0);
    }
    expect(nav.contact.email).toContain("@");
    expect(nav.social.length).toBeGreaterThan(0);
    for (const red of nav.social) {
      expect(red.label.trim().length).toBeGreaterThan(0);
      expect(red.href.startsWith("https://")).toBe(true);
    }
  });
});

describe("datos de donación", () => {
  it("tiene alias, CBU y CUIT con formato válido", () => {
    expect(donacion.transferenciaAlias.length).toBeGreaterThan(0);
    expect(donacion.transferenciaCbu).toMatch(/^\d{22}$/);
    expect(donacion.transferenciaCuit).toMatch(/^\d{2}-\d{8}-\d$/);
    expect(donacion.transferenciaTitular.length).toBeGreaterThan(0);
    expect(donacionEstado.transferencia).toBe(true);
  });

  it("solo habilita Mercado Pago con una URL https", () => {
    if (donacion.activa) {
      expect(donacion.mercadoPagoUrl.startsWith("https://")).toBe(true);
    } else {
      expect(donacionEstado.mercadoPago).toBe(false);
    }
  });
});

describe("actividades en Markdown", () => {
  const archivos = readdirSync(CONTENT_DIR).filter((archivo) => archivo.endsWith(".md"));

  it("hay actividades publicadas", () => {
    expect(archivos.length).toBeGreaterThan(0);
  });

  for (const archivo of archivos) {
    it(`${archivo} tiene datos válidos y texto limpio`, () => {
      const { data, body } = frontmatter(readFileSync(join(CONTENT_DIR, archivo), "utf8"));
      expect(data.title, "título con espacios sobrantes").toBe(data.title.trim());
      expect(data.title, "título con espacio doble").not.toMatch(/ {2,}/);
      expect(data.summary ?? "").toBe((data.summary ?? "").trim());
      expect(data.summary ?? "", "resumen vacío").not.toBe("");
      expect(data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(ACTIVITY_TYPES).toContain(data.type);
      expect(ACTIVITY_MODALITIES).toContain(data.modality);
      expect(data.published === "true" || data.published === "false").toBe(true);
      expect(data.slug?.trim().length).toBeGreaterThan(0);

      for (const texto of [data.title, data.summary ?? "", data.location ?? ""]) {
        expect(texto, `marca sin tilde: "${texto}"`).not.toContain("Regenesis");
        expect(texto, `espacio doble: "${texto}"`).not.toMatch(/ {2,}/);
      }

      const primeraLinea = body.split(/\r?\n/).find((linea) => linea.trim().length > 0) ?? "";
      expect(primeraLinea, "el cuerpo empieza con espacio").toBe(primeraLinea.trimStart());
      expect(body, `marca sin tilde en ${archivo}`).not.toContain("Regenesis");
      expect(body, `falta un espacio después de un punto en ${archivo}`).not.toMatch(
        /\.[A-ZÁÉÍÓÚÑ]/,
      );
    });
  }
});
