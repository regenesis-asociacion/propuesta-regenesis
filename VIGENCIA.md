# VIGENCIA — Regénesis

## 2026-12-29 — Actualizado tras aplicar estándares y optimizar imágenes

- **Stack y peso:** Astro 7 estático + Tailwind CSS 4, sin framework de UI; JS inicial 2,9–4,1 KB comprimido por página; peso total de 68 a 245 KB (antes hasta 484 KB).
- **Rendimiento (Lighthouse CI móvil, mediana de 3 con gzip):** 100/100/100/100 en las 8 rutas medidas: Inicio (LCP 1,5 s, 297 KB), Donar (LCP 1,3 s, 127 KB), Quiénes somos (1,2 s), Información (1,2 s), Actividades (LCP 1,9 s, 225 KB), Contacto (1,3 s), Privacidad (0,75 s) y una actividad (0,75 s); CLS 0 y TBT 0 ms en todas. INP de campo: sin RUM, no medido.
- **Accesibilidad:** axe-core (WCAG 2.2 AA) sin violaciones en las 17 páginas públicas, en claro y en oscuro. Se corrigió el nombre accesible de las tarjetas de redes sociales en Actividades.
- **Contenido:** ortografía y puntuación corregidas en Inicio, Información y actividades; los tests de `src/data` y Markdown vigilan espacios sobrantes y la tilde de Regénesis.
- **Verificación:** `npm run verificar` = Biome (57 archivos), `astro check` 0 errores, Vitest 37 pruebas, build con AVIF en ~23 s, QA 225 comprobaciones en verde y Lighthouse CI 24 corridas en verde. `npm audit --audit-level=high` sin vulnerabilidades (con overrides temporales documentados en `DECISIONES.md`).
- **Tests:** Vitest cubre la lógica pura y los datos; Playwright + axe-core cubren todas las páginas y los flujos de tema, menú móvil, copiar en Donar, formulario de contacto y filtros de Actividades.

**Recomendación vigente:** mantener el parche y el portón automático (`npm run verificar` + CI). Descartadas: modernización por partes y reconstrucción, sin motivo nuevo.

**Quedó afuera:** CSP con hashes y HSTS (GitHub Pages no permite headers propios), RUM/INP de campo (requiere backend), regeneración de las fotos originales de 28 MB en `src/assets/actividades/` (Astro las optimiza en build; el peso del repo no afecta al visitante) y la prueba manual con lector de pantalla.
