# AGENTS.md — Regénesis

Sitio institucional de Regénesis (asociación civil de Rosario). Astro 7 + Tailwind CSS 4 + TypeScript, contenido en Markdown y Pages CMS. Node `>=22.23.4`, npm.

## Comandos

```bash
npm install
npm run dev       # http://localhost:4321
npm run lint      # Biome: lint, formato e imports (sin escribir archivos)
npm run format    # Aplica el formato de Biome
npm run check     # astro check, 0 errores
npm run test      # Vitest: lógica de actividades, sitio y datos
npm run build     # Build estático en dist/
npm run preview
npm run qa        # Playwright + axe WCAG 2.2 AA (claro y oscuro), enlaces, peso, JS, LCP, móvil y flujos
npm run lighthouse # Lighthouse CI móvil (3 corridas por página, requiere build)
npm run verificar # lint + check + test + build + qa + lighthouse
npm run monitor   # Revisa el sitio publicado y el certificado (requiere red)
```

## Estructura

- `src/pages/` rutas; `src/pages/actividades/` colección.
- `src/content/actividades/` Markdown que edita Pages CMS; no renombrar campos sin actualizar `.pages.yml`.
- `src/components/`, `src/layouts/`, `src/styles/`, `src/data/`.
- `src/assets/actividades/` fotos; Pages CMS las sube y Astro las convierte a AVIF en build.
- `tests/` Vitest; `scripts/qa.mjs` y `scripts/lib/` servidor y navegador de QA/Lighthouse; `scripts/serve-dist.mjs` sirve `dist/` con gzip para Lighthouse CI.

## Reglas

- Todo el texto visible en español rioplatense, claro y sin jerga. Tono institucional y respetuoso.
- Mantené la accesibilidad: landmarks, un solo `h1`, foco visible, contraste, `alt`, navegación por teclado y objetivos táctiles de 44×44 px. El nombre accesible de un control contiene su texto visible (sin `aria-label` que lo reemplace).
- No hardcodear datos de contacto, precios o fechas: salen de `src/data` o del contenido.
- Tailwind 4 con tokens; no agregues otro framework de CSS ni de UI.
- Las actividades se editan desde Pages CMS. Si cambiás el esquema, actualizá `.pages.yml` en el mismo cambio.
- Los textos de Inicio, Quiénes somos, Información y el pie de página salen de `src/data/inicio.json`, `quienes-somos.json`, `informacion.json` y `footer.json`. Si cambiás su esquema, actualizá `.pages.yml` en el mismo cambio.
- Lint y formato: Biome (MIT) hace de linter y formateador; `npm run lint` corre `biome check .`. `biome.json` ignora markdown, `src/content`, `src/data`, `public` y `.github` (los edita Pages CMS o los maneja GitHub). En `.astro` usa el soporte experimental de Biome; si una versión futura lo rompe, actualizá antes de aflojar el portón. El CSS usa funciones de Tailwind (`theme()`, `!important`), por eso esas reglas están apagadas solo para CSS.
- Tests: Vitest cubre la lógica pura de `src/lib/` y las reglas de los datos y actividades (sin copiar listas ni conteos). El QA recorre todas las páginas de `dist/` con Playwright y axe-core con las etiquetas de WCAG 2.2 AA en claro y en oscuro.
- Lighthouse: `npm run lighthouse` exige 100 en rendimiento, accesibilidad, buenas prácticas y SEO en las 8 rutas que mide (incluidas Inicio, Donar y Actividades), con LCP ≤ 2,5 s, CLS ≤ 0,1 y TBT ≤ 200 ms (mediana de 3 corridas móviles). Los puntajes son de laboratorio: si un cambio real (fotos nuevas, más fuentes) los baja, se corrige el sitio y no se afloja el número; si el runner de CI tiene una corrida floja, se repite antes de tocar la configuración. El servidor local comprime con gzip, igual que GitHub Pages; sin compresión la medición da 99 aunque el sitio esté bien.
- Dependencias: mantené Dependabot (no se usa Renovate en este repo). `npm audit --audit-level=high` es bloqueante en CI; los `overrides` temporales de seguridad y su motivo están en `DECISIONES.md`.
- No pushees ni despliegues sin pedirlo. El sitio publica desde `regenesis-asociacion/propuesta-regenesis`.

## Antes de terminar

1. `npm run verificar` en verde (lint, check, test, build, qa y lighthouse).
2. Revisar la página afectada en móvil (375 px) y escritorio (1280 px), clara y oscura si aplica.
