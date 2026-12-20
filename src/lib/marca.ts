import marcaData from "../data/marca.json";
import { withBase } from "./url";

interface MarcaConfig {
  nombre?: string;
  descripcion?: string;
  logo?: string;
  logoAlt?: string;
  favicon?: string;
  appleTouchIcon?: string;
  ogImage?: string;
  ogImageAlt?: string;
  colores?: {
    principal?: string;
    oscuro?: string;
    masOscuro?: string;
    claro?: string;
    acento?: string;
  };
  estilo?: {
    bordes?: string;
    tipografia?: string;
  };
}

const config = marcaData as MarcaConfig;

const HEX = /^#[0-9a-fA-F]{6}$/;

const color = (valor: string | undefined, respaldo: string) =>
  valor && HEX.test(valor.trim()) ? valor.trim() : respaldo;

const estilosBordes = {
  redondeados: { botones: "9999px", tarjetas: "1rem" },
  suaves: { botones: "0.75rem", tarjetas: "0.75rem" },
  rectos: { botones: "0.25rem", tarjetas: "0.25rem" },
} as const;

const fuentes = {
  sistema:
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
} as const;

const archivoPublico = (ruta: string | undefined, respaldo: string) => {
  const valor = ruta?.trim();
  return withBase(valor && valor.startsWith("/") ? valor : respaldo);
};

const nombre = config.nombre?.trim() || "Regénesis";
const descripcion =
  config.descripcion?.trim() ||
  "Regénesis es una asociación civil de Rosario que acompaña a personas que atraviesan situaciones de consumo problemático y a sus familias.";

const colores = {
  principal: color(config.colores?.principal, "#1b3b6f"),
  oscuro: color(config.colores?.oscuro, "#21295c"),
  masOscuro: color(config.colores?.masOscuro, "#181f4a"),
  claro: color(config.colores?.claro, "#9eb3c2"),
  acento: color(config.colores?.acento, "#fb923c"),
};

const tipoBordes: keyof typeof estilosBordes =
  config.estilo?.bordes === "suaves" || config.estilo?.bordes === "rectos"
    ? config.estilo.bordes
    : "redondeados";
const tipoFuente: keyof typeof fuentes =
  config.estilo?.tipografia === "serif" ? "serif" : "sistema";

const ogImage = archivoPublico(config.ogImage, "/marca/og-image.jpg");
const extensionOg = ogImage.split("?")[0].split(".").pop()?.toLowerCase();

export const marca = {
  nombre,
  descripcion,
  logo: {
    src: archivoPublico(config.logo, "/marca/reg-logo.png"),
    alt: config.logoAlt?.trim() || `Logo ${nombre}`,
  },
  favicon: archivoPublico(config.favicon, "/marca/favicon.png"),
  appleTouchIcon: archivoPublico(config.appleTouchIcon, "/marca/apple-touch-icon.png"),
  ogImage,
  ogImageAlt: config.ogImageAlt?.trim() || `Comunidad de ${nombre} en un encuentro`,
  colores,
  estilo: { bordes: tipoBordes, tipografia: tipoFuente },
};

/** Tipo MIME de la imagen para redes sociales, según la extensión del archivo. */
export const ogImageType =
  extensionOg === "png"
    ? "image/png"
    : extensionOg === "webp"
      ? "image/webp"
      : extensionOg === "avif"
        ? "image/avif"
        : "image/jpeg";

/** Variables CSS que aplican la marca (colores y estilos) definida en Pages CMS. */
export const marcaEstilos = [
  `--marca-principal:${colores.principal}`,
  `--marca-oscuro:${colores.oscuro}`,
  `--marca-mas-oscuro:${colores.masOscuro}`,
  `--marca-claro:${colores.claro}`,
  `--marca-acento:${colores.acento}`,
  `--marca-fuente:${fuentes[tipoFuente]}`,
  `--marca-radio-botones:${estilosBordes[tipoBordes].botones}`,
  `--marca-radio-tarjetas:${estilosBordes[tipoBordes].tarjetas}`,
].join(";");
