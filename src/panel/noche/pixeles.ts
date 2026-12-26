/** Cuentas sobre imágenes de un solo canal (Float32Array) que usan los demás archivos de esta carpeta. */

export const limitar = (x: number, min = 0, max = 1) => (x < min ? min : x > max ? max : x)

/** Pasa de 0 a 1 entre a y b, sin esquinas. */
export function suave(a: number, b: number, x: number) {
  const t = limitar((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** De los 256 tonos de la pantalla a luz de verdad: las mezclas de luz solo salen bien así. */
export const A_LUZ = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
const TONOS = 8192
const A_PANTALLA = Float32Array.from({ length: TONOS + 1 }, (_, i) => {
  const l = i / TONOS
  return 255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)
})
export const aPantalla = (l: number) => A_PANTALLA[(limitar(l) * TONOS + 0.5) | 0]
export const luzDe = (hex: string) => [0, 2, 4].map((i) => A_LUZ[parseInt(hex.slice(i, i + 2), 16)]) as [number, number, number]

/** Promedio de cada punto con sus vecinos a distancia r. Tarda lo mismo con cualquier r. */
export function promediar(e: Float32Array, w: number, h: number, r: number): Float32Array {
  const medio = new Float32Array(e.length)
  const s = new Float32Array(e.length)
  for (let y = 0; y < h; y++) {
    const f = y * w
    let suma = 0
    for (let x = 0; x < Math.min(r, w); x++) suma += e[f + x]
    for (let x = 0; x < w; x++) {
      if (x + r < w) suma += e[f + x + r]
      if (x > r) suma -= e[f + x - r - 1]
      medio[f + x] = suma / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1)
    }
  }
  const columna = new Float64Array(w)
  for (let y = 0; y < Math.min(r, h); y++) for (let x = 0; x < w; x++) columna[x] += medio[y * w + x]
  for (let y = 0; y < h; y++) {
    const entra = (y + r) * w
    const sale = (y - r - 1) * w
    const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1
    for (let x = 0; x < w; x++) {
      if (y + r < h) columna[x] += medio[entra + x]
      if (y > r) columna[x] -= medio[sale + x]
      s[y * w + x] = columna[x] / n
    }
  }
  return s
}

/** Ajusta una máscara borrosa a los bordes que sí se ven en la foto (filtro guiado). */
export function ajustarABordes(foto: Float32Array, mascara: Float32Array, w: number, h: number, r: number, tolerancia: number): Float32Array {
  const n = foto.length
  const cruz = new Float32Array(n)
  const cuadrado = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    cruz[i] = foto[i] * mascara[i]
    cuadrado[i] = foto[i] * foto[i]
  }
  const mf = promediar(foto, w, h, r)
  const mm = promediar(mascara, w, h, r)
  const mc = promediar(cruz, w, h, r)
  const mq = promediar(cuadrado, w, h, r)
  for (let i = 0; i < n; i++) {
    const a = (mc[i] - mf[i] * mm[i]) / (mq[i] - mf[i] * mf[i] + tolerancia)
    cruz[i] = a
    cuadrado[i] = mm[i] - a * mf[i]
  }
  const a = promediar(cruz, w, h, r)
  const b = promediar(cuadrado, w, h, r)
  for (let i = 0; i < n; i++) a[i] = a[i] * foto[i] + b[i]
  return a
}

/** Amplía una imagen pequeña a w × h, sin escalones. `lugar` dice qué parte de la pequeña se quiere, en píxeles de ella. */
export function ampliar(e: Float32Array, ew: number, eh: number, w: number, h: number, lugar = { x: 0, y: 0, ancho: ew, alto: eh }, fuera?: number): Float32Array {
  const s = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const v = lugar.y + ((y + 0.5) / h) * lugar.alto - 0.5
    if (fuera !== undefined && (v < -0.5 || v > eh - 0.5)) {
      s.fill(fuera, y * w, (y + 1) * w)
      continue
    }
    const y0 = limitar(Math.floor(v), 0, eh - 1)
    const y1 = Math.min(eh - 1, y0 + 1)
    const fy = limitar(v - y0)
    for (let x = 0; x < w; x++) {
      const u = lugar.x + ((x + 0.5) / w) * lugar.ancho - 0.5
      const x0 = limitar(Math.floor(u), 0, ew - 1)
      const x1 = Math.min(ew - 1, x0 + 1)
      const fx = limitar(u - x0)
      const arriba = e[y0 * ew + x0] * (1 - fx) + e[y0 * ew + x1] * fx
      const abajo = e[y1 * ew + x0] * (1 - fx) + e[y1 * ew + x1] * fx
      s[y * w + x] = arriba * (1 - fy) + abajo * fy
    }
  }
  return s
}

/** Agranda (max) o encoge (min) una zona marcada con 1. */
export function engordar(z: Uint8Array, w: number, h: number, r: number, valor: 0 | 1 = 1): Uint8Array {
  const pasar = (e: Uint8Array, dx: number, dy: number) => {
    const s = e.slice()
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        for (let k = -r; k <= r; k++) {
          const px = x + dx * k
          const py = y + dy * k
          if (px >= 0 && py >= 0 && px < w && py < h && e[py * w + px] === valor) {
            s[y * w + x] = valor
            break
          }
        }
      }
    return s
  }
  return pasar(pasar(z, 1, 0), 0, 1)
}

/** Lo que está unido a los puntos de partida, pasando solo por donde hay 1. */
export function unidos(z: Uint8Array, w: number, h: number, partida: Iterable<number>, marca = new Uint8Array(w * h)): { zona: Uint8Array; puntos: number } {
  const cola: number[] = []
  const visitar = (i: number) => {
    if (z[i] && !marca[i]) {
      marca[i] = 1
      cola.push(i)
    }
  }
  for (const i of partida) visitar(i)
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k]
    const x = i % w
    if (x > 0) visitar(i - 1)
    if (x < w - 1) visitar(i + 1)
    if (i >= w) visitar(i - w)
    if (i < w * (h - 1)) visitar(i + w)
  }
  return { zona: marca, puntos: cola.length }
}
