/** Dónde está el carro en la foto, a partir de la silueta que da el modelo. */
import { engordar, unidos } from './pixeles.ts'

/** El modelo mira la foto a 320 × 320. */
export const LADO = 320

export interface Caja {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Se queda con lo más grande: un carro de atrás o una persona al lado no cuentan. */
export function soloElMayor(silueta: Float32Array): Float32Array {
  const zona = Uint8Array.from(silueta, (v) => (v > 0.45 ? 1 : 0))
  const vistos = new Uint8Array(zona.length)
  let mayor: { zona: Uint8Array; puntos: number } = { zona: vistos, puntos: 0 }
  for (let i = 0; i < zona.length; i++) {
    if (!zona[i] || vistos[i]) continue
    const parte = unidos(zona, LADO, LADO, [i])
    for (let k = 0; k < vistos.length; k++) vistos[k] |= parte.zona[k]
    if (parte.puntos > mayor.puntos) mayor = parte
  }
  const cerca = engordar(mayor.zona, LADO, LADO, 2)
  return silueta.map((v, i) => (cerca[i] ? v : 0))
}

/** Los límites del carro, de 0 a 1. Es null si no hay un carro que ocupe algo de la foto. */
export function cajaDe(silueta: Float32Array): Caja | null {
  const columnas = new Uint16Array(LADO)
  const filas = new Uint16Array(LADO)
  for (let i = 0; i < silueta.length; i++)
    if (silueta[i] > 0.5) {
      columnas[i % LADO]++
      filas[(i / LADO) | 0]++
    }
  const xs = [...columnas.keys()].filter((x) => columnas[x] > LADO * 0.012)
  const ys = [...filas.keys()].filter((y) => filas[y] > LADO * 0.02)
  if (xs.length < LADO * 0.12 || ys.length < LADO * 0.06) return null
  return { x0: xs[0] / LADO, x1: (xs.at(-1)! + 1) / LADO, y0: ys[0] / LADO, y1: (ys.at(-1)! + 1) / LADO }
}

/** Qué parte de la foto se usa, en píxeles de ella. Puede salirse por arriba o por abajo: ahí sigue el cielo o el piso. */
export interface Encuadre {
  x: number
  y: number
  ancho: number
  alto: number
}

/** 4:5 con el carro entero, aunque la foto esté acostada. */
export function encuadrarFoto({ x0, x1, y1 }: Caja, w: number, h: number): Encuadre {
  const ancho = Math.min(w, Math.max(((x1 - x0) * w) / 0.75, w * 0.45, h * 0.32))
  const alto = ancho * 1.25
  const x = Math.min(w - ancho, Math.max(0, ((x0 + x1) / 2) * w - ancho / 2))
  return { x, y: y1 * h + alto * 0.17 - alto, ancho, alto }
}

/** El mismo recorte para todo el video: el ancho completo y lo que el carro sube y baja. */
export function encuadrarVideo(cajas: Caja[], w: number, h: number): Encuadre {
  const ancho = Math.min(w, h * 1.2)
  const alto = (ancho * 1300) / 1280
  const arriba = Math.min(...cajas.map((c) => c.y0)) * h
  const abajo = Math.max(...cajas.map((c) => c.y1)) * h
  return { x: (w - ancho) / 2, y: arriba - (alto - (abajo - arriba)) * 0.42, ancho, alto }
}

/** Quita los saltos de un cuadro al siguiente. */
export function suavizarCajas(cajas: Caja[]): Caja[] {
  const pesos = [0.07, 0.13, 0.19, 0.22, 0.19, 0.13, 0.07]
  const n = cajas.length
  const mezclar = (i: number, lado: keyof Caja) => pesos.reduce((s, p, k) => s + p * cajas[Math.min(n - 1, Math.max(0, i + k - 3))][lado], 0)
  return cajas.map((_, i) => ({ x0: mezclar(i, 'x0'), y0: mezclar(i, 'y0'), x1: mezclar(i, 'x1'), y1: mezclar(i, 'y1') }))
}
