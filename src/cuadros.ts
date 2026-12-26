/** Los cuadros de una vuelta (ver vuelta.ts) como imágenes listas para dibujar. */
import { desempaquetar, type Encabezado } from './vuelta.ts'

interface Cuadro {
  encabezado: Encabezado
  cuadro: number
  imagen: HTMLImageElement
}

/**
 * Se usan <img> y no ImageBitmap: el navegador puede soltar de la memoria los que no está enseñando.
 * Con 72 cuadros a pantalla completa, eso es la diferencia entre 40 y 480 MB.
 */
async function imagenDe(direccion: string): Promise<HTMLImageElement | null> {
  const imagen = new Image()
  imagen.src = direccion
  // Un cuadro dañado se salta: se enseña el de al lado.
  return imagen.decode().then(() => imagen, () => null)
}

export async function* cuadrosDe(cuerpo: ReadableStream<Uint8Array>): AsyncGenerator<Cuadro> {
  for await (const { encabezado, cuadro, imagen: datos } of desempaquetar(cuerpo)) {
    const imagen = await imagenDe(URL.createObjectURL(datos))
    if (imagen) yield { encabezado, cuadro, imagen }
  }
}

/** Lo mismo cuando cada cuadro es un archivo aparte, como en una copia suelta de la página (scripts/suelta.ts). `prefijo`: con qué empiezan sus nombres, a partir de donde está la lista. */
export async function* cuadrosSueltos(lista: string): AsyncGenerator<Cuadro> {
  const encabezado = (await (await fetch(lista)).json()) as Encabezado & { prefijo: string }
  const { orden } = encabezado
  const inicio = lista.slice(0, lista.lastIndexOf('/') + 1) + encabezado.prefijo
  for (let k = 0; k < orden.length; k += 6) {
    const grupo = await Promise.all(orden.slice(k, k + 6).map(async (cuadro) => ({ cuadro, imagen: await imagenDe(`${inicio}${String(cuadro).padStart(2, '0')}.webp`) })))
    for (const { cuadro, imagen } of grupo) if (imagen) yield { encabezado, cuadro, imagen }
  }
}
