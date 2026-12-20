import type { ImageMetadata } from "astro";
import { getImage } from "astro:assets";

/**
 * Caché de placeholders por imagen y ancho. Una misma foto puede pedirse en el
 * listado, el detalle y la galería; así generamos la variante LQIP una sola vez.
 */
const placeholderCache = new Map<string, Promise<string>>();

async function createPlaceholder(src: ImageMetadata, width: number): Promise<string> {
  const placeholder = await getImage({
    src,
    width,
    quality: 40,
    format: "webp",
  });

  return [
    `background-image:url("${placeholder.src}")`,
    "background-size:cover",
    "background-position:center",
    "background-repeat:no-repeat",
  ].join(";");
}

/**
 * Genera un placeholder difuminado (LQIP) para usar como `background-image`
 * del propio `<img>`, mientras se descarga la versión definitiva.
 *
 * El navegador pinta ese fondo borroso en lugar del hueco blanco y del texto
 * alternativo, así la imagen aparece sin parpadeo en la primera carga.
 *
 * Devuelve una cadena de estilos CSS lista para pasar en `style`.
 *
 * @example
 *   const style = await placeholderStyle(imagen);
 *   <Image src={imagen} alt="..." style={style} />
 */
export function placeholderStyle(src: ImageMetadata, width = 24): Promise<string> {
  const key = `${src.src}::${width}`;
  const cached = placeholderCache.get(key);

  if (cached) return cached;

  const placeholder = createPlaceholder(src, width);
  placeholderCache.set(key, placeholder);
  return placeholder;
}

const imagenesSeccion = import.meta.glob<{ default: ImageMetadata }>(
  "../assets/secciones/*.{jpg,jpeg,png,webp,avif}",
  { eager: true },
);

const imagenesPorArchivo = new Map<string, ImageMetadata>();

for (const [ruta, modulo] of Object.entries(imagenesSeccion)) {
  imagenesPorArchivo.set(ruta.replace(/^.*\/secciones\//, ""), modulo.default);
}

const nombreArchivoImagen = (ruta: string) => {
  const limpia = ruta.trim().replace(/\\/g, "/");
  const marcador = "secciones/";
  const indice = limpia.lastIndexOf(marcador);

  return indice >= 0 ? limpia.slice(indice + marcador.length) : limpia.replace(/^\.?\//, "");
};

/**
 * Resuelve una imagen cargada desde Pages CMS en `src/assets/secciones`.
 *
 * El valor guardado en los JSON es relativo al archivo de datos (por ejemplo
 * `../assets/secciones/campamento.jpg`). Si el campo está vacío se usa la imagen
 * de respaldo; si apunta a un archivo inexistente, el build falla para avisar.
 */
export function imagenSeccion(ruta: string | undefined | null, respaldo: string): ImageMetadata {
  const clave = nombreArchivoImagen(ruta?.trim() ? ruta : respaldo);
  const imagen = imagenesPorArchivo.get(clave);

  if (!imagen) {
    throw new Error(
      `No se encontró la imagen "${ruta ?? respaldo}". Debe existir dentro de src/assets/secciones.`,
    );
  }

  return imagen;
}
