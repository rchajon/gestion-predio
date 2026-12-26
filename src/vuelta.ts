/**
 * La vuelta al carro en un solo archivo: todos los cuadros del video, para girarlo al bajar por la página.
 * Lleva 8 letras fijas, el largo del encabezado, el encabezado y los cuadros. Los cuadros van en un orden que permite girar desde
 * que llegan los primeros: uno de cada 16, después uno de cada 8… Un solo archivo es una sola petición de las que regala Cloudflare.
 */
const FIRMA = 'VUELTA1\n'

export interface Encabezado {
  /** Tamaño de cada cuadro */
  ancho: number
  alto: number
  /** Dónde va el techo y dónde pisan las llantas en cada cuadro: con eso el carro llena la pantalla sin salirse */
  caja: [techo: number, piso: number][]
  /** Qué cuadro es cada uno, en el orden en que vienen */
  orden: number[]
  /** Cuánto pesa cada uno, en el mismo orden */
  pesos: number[]
}

export const esPaquete = (datos: ArrayBufferLike) =>
  datos.byteLength >= FIRMA.length + 4 && String.fromCharCode(...new Uint8Array(datos, 0, FIRMA.length)) === FIRMA

/** De lo general al detalle: 0, 16, 32… después 8, 24, 40… */
export function ordenDeCuadros(n: number): number[] {
  const orden = new Set<number>()
  for (const salto of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += salto) orden.add(i)
  return [...orden]
}

export function empaquetar(cuadros: Blob[], datos: Pick<Encabezado, 'ancho' | 'alto' | 'caja'>): Blob {
  const orden = ordenDeCuadros(cuadros.length)
  const encabezado: Encabezado = { ...datos, orden, pesos: orden.map((i) => cuadros[i].size) }
  const texto = new TextEncoder().encode(JSON.stringify(encabezado))
  const largo = new DataView(new ArrayBuffer(4))
  largo.setUint32(0, texto.byteLength)
  return new Blob([FIRMA, largo.buffer, texto, ...orden.map((i) => cuadros[i])])
}

/** Lee el archivo mientras baja y entrega cada cuadro en cuanto llega completo. */
export async function* desempaquetar(cuerpo: ReadableStream<Uint8Array>): AsyncGenerator<{ encabezado: Encabezado; cuadro: number; imagen: Blob }> {
  const lector = cuerpo.getReader()
  let parte: Uint8Array = new Uint8Array(0)
  /** Los siguientes n bytes, o null si el archivo se cortó. */
  async function tomar(n: number): Promise<Uint8Array<ArrayBuffer> | null> {
    const todo = new Uint8Array(n)
    let van = 0
    while (van < n) {
      if (!parte.length) {
        const { done, value } = await lector.read()
        if (done) return null
        parte = value
      }
      const trozo = parte.subarray(0, n - van)
      todo.set(trozo, van)
      van += trozo.length
      parte = parte.subarray(trozo.length)
    }
    return todo
  }

  const inicio = await tomar(FIRMA.length + 4)
  if (!inicio || !esPaquete(inicio.buffer)) return
  const texto = await tomar(new DataView(inicio.buffer).getUint32(FIRMA.length))
  if (!texto) return
  const encabezado = JSON.parse(new TextDecoder().decode(texto)) as Encabezado
  for (const [i, cuadro] of encabezado.orden.entries()) {
    const datos = await tomar(encabezado.pesos[i])
    if (!datos) return
    yield { encabezado, cuadro, imagen: new Blob([datos]) }
  }
}
