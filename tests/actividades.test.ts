import type { ImageMetadata } from "astro";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_MODALITIES,
  ACTIVITY_TYPE_META,
  ACTIVITY_TYPES,
  formatActivityDate,
  formatActivityTime,
  getActivityPhotos,
  getActivitySlug,
  getDateBadge,
  googleCalendarUrl,
  isUpcoming,
  MODALITY_LABELS,
  sortPast,
  sortUpcoming,
} from "../src/lib/actividades";

const imagen = (src: string) => ({ src }) as ImageMetadata;

describe("fechas y orden de actividades", () => {
  it("considera próxima una actividad de hoy o posterior", () => {
    expect(isUpcoming("2026-11-05", "2026-11-05")).toBe(true);
    expect(isUpcoming("2026-11-06", "2026-11-05")).toBe(true);
    expect(isUpcoming("2026-11-04", "2026-11-05")).toBe(false);
  });

  it("formatea la fecha en español", () => {
    expect(formatActivityDate("2026-11-05")).toBe("5 de noviembre de 2026");
    expect(formatActivityDate("2026-01-01")).toBe("1 de enero de 2026");
  });

  it("arma el badge de día y mes", () => {
    expect(getDateBadge("2026-01-09")).toEqual({ day: "09", month: "ENE" });
    expect(getDateBadge("2026-12-31")).toEqual({ day: "31", month: "DIC" });
  });

  it("formatea la hora", () => {
    expect(formatActivityTime()).toBeUndefined();
    expect(formatActivityTime("18:00")).toBe("18:00 hs");
    expect(formatActivityTime("18:00", "19:30")).toBe("18:00 a 19:30 hs");
  });

  it("ordena próximas por fecha y hora y realizadas al revés", () => {
    const actividades = [
      { data: { date: "2026-11-14", time: "10:00" } },
      { data: { date: "2026-11-02", time: "10:00" } },
      { data: { date: "2026-11-02", time: "09:00" } },
    ];
    expect([...actividades].sort(sortUpcoming).map((a) => `${a.data.date} ${a.data.time}`)).toEqual(
      ["2026-11-02 09:00", "2026-11-02 10:00", "2026-11-14 10:00"],
    );
    expect([...actividades].sort(sortPast)[0].data.date).toBe("2026-11-14");
  });

  it("usa el slug editable y si falta el id del archivo", () => {
    expect(getActivitySlug({ id: "archivo", data: {} })).toBe("archivo");
    expect(getActivitySlug({ id: "archivo", data: { slug: "  mi-slug  " } })).toBe("mi-slug");
  });

  it("conoce los tipos y modalidades declarados", () => {
    for (const tipo of ACTIVITY_TYPES) {
      expect(ACTIVITY_TYPE_META[tipo].label.length).toBeGreaterThan(0);
      expect(ACTIVITY_TYPE_META[tipo].plural.length).toBeGreaterThan(0);
    }
    for (const modalidad of ACTIVITY_MODALITIES) {
      expect(MODALITY_LABELS[modalidad].length).toBeGreaterThan(0);
    }
  });
});

describe("enlace a Google Calendar", () => {
  it("arma un evento con hora y fecha de fin", () => {
    const url = new URL(
      googleCalendarUrl({
        data: {
          title: "Taller de oficios",
          date: "2026-11-05",
          time: "18:00",
          endTime: "19:30",
          location: "Sede Regénesis",
          summary: "Un taller",
        },
      }),
    );
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Taller de oficios");
    expect(url.searchParams.get("dates")).toBe("20261105T180000/20261105T193000");
    expect(url.searchParams.get("ctz")).toBe("America/Argentina/Buenos_Aires");
    expect(url.searchParams.get("location")).toBe("Sede Regénesis");
  });

  it("si falta la hora de fin calcula una hora después", () => {
    const url = new URL(
      googleCalendarUrl({ data: { title: "Charla", date: "2026-11-05", time: "23:30" } }),
    );
    expect(url.searchParams.get("dates")).toBe("20261105T233000/20261106T003000");
  });

  it("arma un evento de todo el día", () => {
    const url = new URL(googleCalendarUrl({ data: { title: "Jornada", date: "2026-11-05" } }));
    expect(url.searchParams.get("dates")).toBe("20261105/20261106");
    expect(url.searchParams.get("ctz")).toBeNull();
  });
});

describe("fotos de una actividad", () => {
  it("quita la portada repetida y respeta los textos alternativos", () => {
    const actividad = {
      data: {
        title: "Taller",
        cover: imagen("/a.jpg"),
        coverAlt: "Portada",
        gallery: [imagen("/a.jpg"), imagen("/b.jpg"), imagen("/c.jpg")],
        galleryAlts: ["  ", "Segunda foto "],
      },
    } as unknown as Parameters<typeof getActivityPhotos>[0];
    const fotos = getActivityPhotos(actividad);
    expect(fotos.map((foto) => foto.src.src)).toEqual(["/a.jpg", "/b.jpg", "/c.jpg"]);
    expect(fotos.map((foto) => foto.alt)).toEqual(["Portada", "Segunda foto", "Taller - Foto 1"]);
  });
});
