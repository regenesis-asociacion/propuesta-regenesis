import { describe, expect, it } from "vitest";
import { acciones } from "../src/lib/acciones";
import { contacto, whatsappUrl } from "../src/lib/contacto";
import { marca, marcaEstilos, ogImageType } from "../src/lib/marca";
import { rutas } from "../src/lib/rutas";
import { isExternalHref, withBase } from "../src/lib/url";

describe("rutas internas", () => {
  it("agrega la barra final a las páginas", () => {
    expect(withBase("/")).toBe("/");
    expect(withBase("/quienes-somos")).toBe("/quienes-somos/");
    expect(withBase("/quienes-somos/")).toBe("/quienes-somos/");
  });

  it("no toca archivos, anclas, esquemas ni enlaces externos", () => {
    expect(withBase("/favicon.png")).toBe("/favicon.png");
    expect(withBase("/materiales/guia.pdf")).toBe("/materiales/guia.pdf");
    expect(withBase("#contacto")).toBe("#contacto");
    expect(withBase("mailto:hola@ejemplo.com")).toBe("mailto:hola@ejemplo.com");
    expect(withBase("tel:141")).toBe("tel:141");
    expect(withBase("https://ejemplo.com/algo")).toBe("https://ejemplo.com/algo");
    expect(withBase("//cdn.ejemplo.com/a.js")).toBe("//cdn.ejemplo.com/a.js");
    expect(withBase("")).toBe("");
    expect(withBase(null)).toBe("");
  });

  it("conserva la consulta y el hash", () => {
    expect(withBase("/actividades?tipo=taller")).toBe("/actividades/?tipo=taller");
    expect(withBase("/contacto#form")).toBe("/contacto/#form");
  });

  it("reconoce enlaces externos http y https", () => {
    expect(isExternalHref("https://wa.me/5493412005190")).toBe(true);
    expect(isExternalHref("http://ejemplo.com")).toBe(true);
    expect(isExternalHref("/donar")).toBe(false);
    expect(isExternalHref("mailto:hola@ejemplo.com")).toBe(false);
    expect(isExternalHref(undefined)).toBe(false);
  });
});

describe("marca y contacto", () => {
  it("expone la marca con colores válidos y estilos aplicables", () => {
    expect(marca.nombre).toBe("Regénesis");
    for (const color of Object.values(marca.colores)) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(marcaEstilos).toContain("--marca-principal:");
    expect(["image/png", "image/jpeg", "image/webp", "image/avif"]).toContain(ogImageType);
    expect(marca.logo.src.startsWith("/")).toBe(true);
  });

  it("arma el enlace de WhatsApp con y sin mensaje", () => {
    expect(whatsappUrl()).toBe(`https://wa.me/${contacto.whatsappPhone}`);
    expect(whatsappUrl("Hola mundo")).toBe(
      `https://wa.me/${contacto.whatsappPhone}?text=Hola%20mundo`,
    );
    expect(contacto.whatsappPhone).toMatch(/^\d+$/);
    expect(contacto.email).toContain("@");
  });

  it("todas las acciones tienen etiqueta y ruta interna válida", () => {
    for (const accion of Object.values(acciones)) {
      expect(accion.label.trim().length).toBeGreaterThan(0);
      expect(accion.href.startsWith("/")).toBe(true);
    }
    expect(acciones.donar.href).toBe(rutas.donar);
    expect(acciones.donar.shortLabel).toBe("Donar");
  });
});
