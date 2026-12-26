/**
 * Pasa una foto de día a anochecer: el cielo se cambia por uno de atardecer, el fondo se apaga, el piso queda con luz solo cerca del carro
 * y el carro conserva su color con un filo cálido en el techo. No inventa nada del carro: solo cambia la luz.
 */
import { LADO, type Caja, type Encuadre } from './carro.ts'
import { A_LUZ, ajustarABordes, ampliar, aPantalla, engordar, limitar, luzDe, promediar, suave, unidos } from './pixeles.ts'

const NOCHE = luzDe('070c16')
const ALTO = luzDe('0c1525')
const DEGRADADO: [lugar: number, luz: [number, number, number]][] = [
  [0, ALTO], [0.3, luzDe('122035')], [0.52, luzDe('1e2d45')], [0.7, luzDe('3a475c')], [0.84, luzDe('6f6a70')], [0.93, luzDe('a07c68')], [1.05, luzDe('c08a5c')],
]
const brillo = (r: number, g: number, b: number) => 0.25 * r + 0.65 * g + 0.1 * b

export interface Trabajo {
  /** La foto ya recortada, en RGBA. Lo que se sale de la foto viene transparente */
  pixeles: Uint8ClampedArray
  w: number
  h: number
  /** La silueta del carro en la foto completa, de LADO × LADO */
  silueta: Float32Array
  caja: Caja
  encuadre: Encuadre
  /** Tamaño de la foto completa */
  foto: { w: number; h: number }
  /** Cuánta luz se le deja al carro (ver exposicion) */
  luz: number
  /** La vuelta va a lo ancho de la pantalla y se funde con la página; la foto va en su marco */
  modo: 'foto' | 'vuelta'
}

/** Qué tan claro es el carro, en promedio. */
export function claridad(pixeles: Uint8ClampedArray, silueta: Float32Array): number {
  let suma = 0
  let n = 0
  for (let i = 0; i < silueta.length; i++)
    if (silueta[i] > 0.6) {
      suma += brillo(A_LUZ[pixeles[i * 4]], A_LUZ[pixeles[i * 4 + 1]], A_LUZ[pixeles[i * 4 + 2]])
      n++
    }
  return n ? suma / n : 0.15
}

/** A un carro blanco se le baja más luz que a uno negro. Los números salen de comparar 14 fotos del predio hechas a mano. */
export const exposicion = (claro: number) => limitar(0.21 * claro ** -0.62, 0.4, 1.12)

/** El cielo: lo azul o lo muy claro, sin textura, unido a la orilla de arriba. */
function buscarCielo(px: Uint8ClampedArray, w: number, h: number, carro: Float32Array, primera: number, limite: number): Float32Array {
  const W = 240
  const H = Math.round((h * W) / w)
  const k = w / W
  const chica = new Float32Array(W * H * 3)
  const tapado = new Float32Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = [0, 0, 0, 0]
      let n = 0
      for (let v = Math.floor(y * k); v < Math.min(h, (y + 1) * k); v++)
        for (let u = Math.floor(x * k); u < Math.min(w, (x + 1) * k); u++) {
          const i = v * w + u
          for (let c = 0; c < 3; c++) s[c] += px[i * 4 + c]
          s[3] += carro[i]
          n++
        }
      for (let c = 0; c < 3; c++) chica[(y * W + x) * 3 + c] = s[c] / n / 255
      tapado[y * W + x] = s[3] / n
    }
  const gris = (x: number, y: number) => {
    const i = (limitar(y, 0, H - 1) * W + limitar(x, 0, W - 1)) * 3
    return 0.299 * chica[i] + 0.587 * chica[i + 1] + 0.114 * chica[i + 2]
  }
  const desde = Math.ceil(primera / k)
  const zona = new Uint8Array(W * H)
  for (let y = desde; y < Math.min(H, limite / k); y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (tapado[i] >= 0.25) continue
      const [r, g, b] = [chica[i * 3], chica[i * 3 + 1], chica[i * 3 + 2]]
      const v = Math.max(r, g, b)
      const s = (v - Math.min(r, g, b)) / Math.max(v, 0.001)
      const azul = b > r + 0.06 && v > 0.34 && b >= g
      const claro = v > 0.62 && s < 0.3
      const calido = v > 0.6 && r > b && g > b && s < 0.55
      if (!azul && !claro && !calido) continue
      const y0 = Math.max(desde, y - 1)
      const gx = gris(x + 1, y0) + 2 * gris(x + 1, y) + gris(x + 1, y + 1) - gris(x - 1, y0) - 2 * gris(x - 1, y) - gris(x - 1, y + 1)
      const gy = gris(x - 1, y + 1) + 2 * gris(x, y + 1) + gris(x + 1, y + 1) - gris(x - 1, y0) - 2 * gris(x, y0) - gris(x + 1, y0)
      if (Math.abs(gx) + Math.abs(gy) < (azul ? 0.62 : 0.34)) zona[i] = 1
    }
  const limpia = engordar(engordar(zona, W, H, 1, 0), W, H, 1)
  const orilla = Array.from({ length: W * 2 }, (_, x) => desde * W + x)
  const cielo = engordar(engordar(unidos(limpia, W, H, orilla).zona, W, H, 2), W, H, 2, 0)
  // Lo que queda arriba de la foto también es cielo.
  cielo.fill(1, 0, desde * W)

  const claros = new Float32Array(w * h)
  for (let i = 0; i < claros.length; i++) claros[i] = px[i * 4 + 3] ? Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) / 255 : 1
  const fina = ajustarABordes(claros, ampliar(Float32Array.from(cielo), W, H, w, h), w, h, 6, 2e-4)
  for (let i = 0; i < fina.length; i++) fina[i] = suave(0.35, 0.75, fina[i]) * (1 - suave(0.05, 0.4, carro[i]))
  return fina
}

/** Cambia los píxeles de la foto recortada. */
export function anochecer({ pixeles: px, w, h, silueta, caja, encuadre, foto, luz, modo }: Trabajo): void {
  const vuelta = modo === 'vuelta'
  const n = w * h
  const escala = w / encuadre.ancho
  const x0 = (caja.x0 * foto.w - encuadre.x) * escala
  const x1 = (caja.x1 * foto.w - encuadre.x) * escala
  const y0 = (caja.y0 * foto.h - encuadre.y) * escala
  const y1 = (caja.y1 * foto.h - encuadre.y) * escala
  const [cx, cw, ch] = [(x0 + x1) / 2, x1 - x0, y1 - y0]
  // De qué fila a qué fila hay foto de verdad.
  const primera = Math.max(0, Math.ceil(-encuadre.y * escala))
  const ultima = Math.min(h, Math.floor((foto.h - encuadre.y) * escala))

  const gris = new Float32Array(n)
  for (let i = 0; i < n; i++) gris[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255
  const lugar = { x: (encuadre.x / foto.w) * LADO, y: (encuadre.y / foto.h) * LADO, ancho: (encuadre.ancho / foto.w) * LADO, alto: (encuadre.alto / foto.h) * LADO }
  const carro = ajustarABordes(gris, ampliar(silueta, LADO, LADO, w, h, lugar, 0), w, h, 12, 1e-4)
  for (let i = 0; i < n; i++) carro[i] = suave(0.32, 0.72, carro[i])

  const cielo = buscarCielo(px, w, h, carro, primera, y0 + ch * 0.5)
  let horizonte = y0 + ch * 0.2
  for (let y = h - 1; y >= 0; y--) {
    let suma = 0
    for (let x = 0; x < w; x++) suma += cielo[y * w + x]
    if (suma > w * 0.02) {
      horizonte = y
      break
    }
  }
  horizonte = limitar(horizonte, Math.max(h * 0.1, primera + 20), Math.max(h * 0.1, primera + 20, y0 + ch * 0.45))

  // Luz de cada punto, y la del fondo un poco borrosa para que el ruido de la cámara no brille.
  const [R, G, B] = [0, 1, 2].map((c) => Float32Array.from({ length: n }, (_, i) => A_LUZ[px[i * 4 + c]]))
  const [fr, fg, fb] = [R, G, B].map((c) => promediar(c, w, h, 2))
  // Las nubes de la foto se quedan, muy suaves, en el cielo nuevo.
  const total = new Float32Array(n)
  for (let i = 0; i < n; i++) total[i] = brillo(R[i], G[i], B[i])
  const fino = promediar(total, w, h, 4)
  const grueso = promediar(promediar(total, w, h, 90), w, h, 60)

  const ps = y0 + ch * 0.08
  const finDelPiso = vuelta ? h : y1 < h * 0.93 ? h * 0.985 : h
  const empiezaAIrse = vuelta ? h - 210 : y1 < h * 0.93 ? Math.max(h * 0.72, y1 + ch * 0.02) : h * 0.9
  const base = y1 - ch * (vuelta ? 0.1 : 0.16)
  const orillaAlta = vuelta ? NOCHE : ALTO
  const sale = [0, 0, 0]

  for (let y = 0; y < h; y++) {
    const t = limitar((y - primera) / (horizonte - primera), 0, 1.05)
    const tramo = Math.max(1, DEGRADADO.findIndex(([l]) => l >= t))
    const [la, ca] = DEGRADADO[tramo - 1]
    const [lb, cb] = DEGRADADO[tramo]
    const m = limitar((t - la) / (lb - la))
    const sr = ca[0] + (cb[0] - ca[0]) * m
    const sg = ca[1] + (cb[1] - ca[1]) * m
    const sb = ca[2] + (cb[2] - ca[2]) * m
    const esPiso = suave(ps - 20, ps + ch * 0.12, y)
    const dy = (y - base) / (y > base && vuelta ? ch * 0.26 : ch * 0.62)
    const resplandor = Math.exp(-(((y - horizonte) / (h * 0.05)) ** 2)) * 0.012
    const sombraBaja = 1 - 0.25 * suave(y0 + ch * 0.6, y1, y)
    const filo = 1 - suave(y0 + ch * 0.25, y0 + ch * 0.6, y)
    const seVa = suave(empiezaAIrse, finDelPiso, y)
    // Si la foto termina antes que el marco, su orilla se funde en el piso oscuro.
    const seAcaba = ultima < h ? suave(ultima - h * 0.12, ultima - 1, y) : 0
    const entra = 1 - suave(primera && !vuelta ? primera : 0, (primera && !vuelta ? primera : 0) + h * (vuelta ? 0.1 : 0.13), y)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const a = carro[i]
      const c = cielo[i]
      const g = total[i]
      // Fondo
      const gb = brillo(fr[i], fg[i], fb[i])
      const opaca = (vuelta ? 0.07 : 0.085) * 0.2
      sale[0] = ((gb + (fr[i] - gb) * 0.55) / 0.2) ** 1.05 * opaca * 0.8
      sale[1] = ((gb + (fg[i] - gb) * 0.55) / 0.2) ** 1.05 * opaca * 0.92
      sale[2] = ((gb + (fb[i] - gb) * 0.55) / 0.2) ** 1.05 * opaca * 1.18
      // Piso, con luz cerca del carro
      if (esPiso > 0) {
        const dx = vuelta ? (x - w / 2) / (w * 0.66) : (x - cx) / (cw * 0.72)
        const cerca = Math.exp(-(dx * dx + dy * dy) * (vuelta ? 1 : 1.15))
        const k = (vuelta ? 0.018 + 0.29 * cerca : 0.055 + 0.3 * cerca) * 0.3
        sale[0] += (((g + (R[i] - g) * 0.35) / 0.3) ** 0.92 * k * 0.86 - sale[0]) * esPiso
        sale[1] += (((g + (G[i] - g) * 0.35) / 0.3) ** 0.92 * k * 0.94 - sale[1]) * esPiso
        sale[2] += (((g + (B[i] - g) * 0.35) / 0.3) ** 0.92 * k * 1.1 - sale[2]) * esPiso
      }
      // Cielo
      const nube = 1 + limitar((fino[i] - grueso[i]) / 0.25, -0.35, 0.8) * 0.45
      sale[0] += (sr * nube - sale[0]) * c + resplandor * (1 - c)
      sale[1] += (sg * nube - sale[1]) * c + resplandor * 0.62 * (1 - c)
      sale[2] += (sb * nube - sale[2]) * c + resplandor * 0.36 * (1 - c)
      // Carro
      if (a > 0) {
        const cerca = y >= 2 ? a - carro[i - 2 * w] : 0
        const lejos = y >= 5 ? (a - carro[i - 5 * w]) * 0.6 : 0
        const borde = Math.max(0, cerca, lejos) * a * filo * 0.3
        const k = 0.22 * luz * sombraBaja
        sale[0] += ((R[i] / 0.22) ** 1.06 * k * 0.95 + borde - sale[0]) * a
        sale[1] += ((G[i] / 0.22) ** 1.06 * k * 0.98 + borde * 0.58 - sale[1]) * a
        sale[2] += ((B[i] / 0.22) ** 1.06 * k * 1.05 + borde * 0.3 - sale[2]) * a
      }
      const orilla = vuelta ? 1 : 1 - 0.42 * Math.abs((x / w - 0.5) * 2) ** 3.2
      // Un poco de grano: sin él, los tonos oscuros se ven en franjas.
      const grano = (Math.random() + Math.random() - 1) * 2.4
      for (let k = 0; k < 3; k++) {
        let l = sale[k] * orilla
        l += (NOCHE[k] - l) * Math.max(seVa, seAcaba)
        l += (orillaAlta[k] - l) * entra
        px[i * 4 + k] = aPantalla(l) + grano
      }
      px[i * 4 + 3] = 255
    }
  }
}
