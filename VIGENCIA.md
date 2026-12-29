# VIGENCIA — Regénesis

## 2026-12-29 — Diagnóstico previo a la corrección de textos y mejoras en Donar

- **Stack y peso:** Astro 7 estático + Tailwind CSS 4, sin framework de UI; JS propio 2,4 KB en total. OK.
- **Rendimiento (Lighthouse móvil, mediana de 3):** Inicio 99 (LCP 2,0 s), Donar 99 (LCP 2,0 s), Quiénes somos 100 (LCP 1,7 s), Actividades 94 (LCP 3,0 s), Contacto 99 (LCP 1,7 s), Campamento terapéutico 100 (LCP 1,4 s). CLS 0 y TBT 0 ms en todas; peso máximo 484 KB (presupuesto ≤ 500 KB). INP de campo: sin RUM, no medido.
- **Accesibilidad:** axe sin violaciones en Inicio, Donar y Quiénes somos.
- **Contenido:** textos revisados en Inicio, Información, Quiénes somos, Contacto, pie y actividades (ortografía y puntuación corregidas).
- **Verificación:** `astro check` 0 errores, build OK, 495 enlaces internos OK. `npm run format:check` falla solo por el archivo local sin versionar `.openchamber/workflows/triage-github.js`.
- **Tests:** sin suite propia; el build y los scripts de enlaces y Lighthouse cumplen esa función.

**Recomendación elegida:** parche mínimo, sin tocar la arquitectura. Descartadas por ahora: modernización por partes y reconstrucción.

**Quedó afuera:** rediseño, optimización de las imágenes de Actividades (LCP 3,0 s, dentro del límite transitorio de 3,2 s), datos de donación, medición de campo (RUM/INP) y el archivo local de `.openchamber`.
