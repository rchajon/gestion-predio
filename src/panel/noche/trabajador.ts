/** Hace el trabajo pesado aparte, para que el panel no se congele mientras tanto. */
import { empaquetar } from '../../vuelta.ts'
import { anochecer, claridad, exposicion } from './anochecer.ts'
import { cajaDe, encuadrarFoto, encuadrarVideo, LADO, suavizarCajas, type Caja, type Encuadre } from './carro.ts'
import { buscarCarro } from './silueta.ts'

export type Pedido =
  | { que: 'foto'; imagen: ImageBitmap }
  /** Primera pasada del video: dónde está el carro en cada cuadro */
  | { que: 'mirar'; imagen: ImageBitmap; cuadro: number }
  /** Segunda pasada: con todo el recorrido conocido, cada cuadro a anochecer */
  | { que: 'pintar'; imagen: ImageBitmap; cuadro: number }
  | { que: 'terminar' }
export type Respuesta = { listo: true; archivos?: [Blob, Blob] } | { listo: false; mensaje: string }

const lienzo = (w: number, h: number) => {
  const l = new OffscreenCanvas(w, h)
  return { l, c: l.getContext('2d', { willReadFrequently: true })! }
}

/** Safari no sabe guardar WebP y entregaría un PNG enorme: ahí se usa JPG. */
async function guardar(l: OffscreenCanvas, calidad: number): Promise<Blob> {
  const webp = await l.convertToBlob({ type: 'image/webp', quality: calidad })
  return webp.type === 'image/webp' ? webp : l.convertToBlob({ type: 'image/jpeg', quality: calidad })
}

async function mirar(imagen: ImageBitmap) {
  const { c } = lienzo(LADO, LADO)
  c.imageSmoothingQuality = 'high'
  c.drawImage(imagen, 0, 0, LADO, LADO)
  const { data } = c.getImageData(0, 0, LADO, LADO)
  const silueta = await buscarCarro(data)
  return { silueta, caja: cajaDe(silueta), claro: claridad(data, silueta) }
}

function pintar(imagen: ImageBitmap, w: number, h: number, silueta: Float32Array, caja: Caja, encuadre: Encuadre, luz: number, modo: 'foto' | 'vuelta') {
  const { l, c } = lienzo(w, h)
  c.imageSmoothingQuality = 'high'
  const k = w / encuadre.ancho
  c.drawImage(imagen, -encuadre.x * k, -encuadre.y * k, imagen.width * k, imagen.height * k)
  const datos = c.getImageData(0, 0, w, h)
  anochecer({ pixeles: datos.data, w, h, silueta, caja, encuadre, foto: { w: imagen.width, h: imagen.height }, luz, modo })
  c.putImageData(datos, 0, 0)
  return l
}

function reducir(l: OffscreenCanvas, w: number, h: number) {
  const chico = lienzo(w, h)
  chico.c.imageSmoothingQuality = 'high'
  chico.c.drawImage(l, 0, 0, w, h)
  return chico.l
}

// ------------------------------------------------------------------ Video

const VUELTA = { w: 1280, h: 1300, chicoW: 800, chicoH: 812 }
let vistos: { silueta: Uint8Array; caja: Caja | null; claro: number }[] = []
let plan: { cajas: Caja[]; encuadre: Encuadre; luz: number; foto: { w: number; h: number } } | null = null
let grandes: Blob[] = []
let chicos: Blob[] = []

function planear(w: number, h: number) {
  const conCarro = vistos.filter((v) => v.caja)
  if (conCarro.length < vistos.length * 0.8) throw new Error('No se ve bien el carro en todo el video. Usa uno donde salga completo, sin personas enfrente.')
  // Si en algún cuadro no se encontró, se usa el del cuadro de al lado.
  let ultima = conCarro[0].caja!
  const cajas = suavizarCajas(vistos.map((v) => (ultima = v.caja ?? ultima)))
  return { cajas, encuadre: encuadrarVideo(cajas, w, h), luz: exposicion(vistos.reduce((s, v) => s + v.claro, 0) / vistos.length) }
}

async function atender(p: Pedido): Promise<[Blob, Blob] | undefined> {
  if (p.que === 'foto') {
    const { silueta, caja, claro } = await mirar(p.imagen)
    if (!caja) throw new Error('No se encontró un carro en esta foto. Usa una donde salga completo.')
    const grande = pintar(p.imagen, 1080, 1350, silueta, caja, encuadrarFoto(caja, p.imagen.width, p.imagen.height), exposicion(claro), 'foto')
    p.imagen.close()
    return [await guardar(grande, 0.86), await guardar(reducir(grande, 640, 800), 0.82)]
  }
  if (p.que === 'mirar') {
    if (p.cuadro === 0) {
      vistos = []
      plan = null
      grandes = []
      chicos = []
    }
    const { silueta, caja, claro } = await mirar(p.imagen)
    p.imagen.close()
    vistos[p.cuadro] = { silueta: Uint8Array.from(silueta, (v) => v * 255), caja, claro }
  }
  if (p.que === 'pintar') {
    const foto = { w: p.imagen.width, h: p.imagen.height }
    plan ??= { ...planear(foto.w, foto.h), foto }
    const silueta = Float32Array.from(vistos[p.cuadro].silueta, (v) => v / 255)
    const grande = pintar(p.imagen, VUELTA.w, VUELTA.h, silueta, plan.cajas[p.cuadro], plan.encuadre, plan.luz, 'vuelta')
    p.imagen.close()
    grandes[p.cuadro] = await guardar(grande, 0.6)
    chicos[p.cuadro] = await guardar(reducir(grande, VUELTA.chicoW, VUELTA.chicoH), 0.58)
  }
  if (p.que === 'terminar' && plan) {
    const { encuadre: e, cajas, foto } = plan
    const fila = (y: number, alto: number) => Math.round(((y * foto.h - e.y) / e.alto) * alto)
    const paquete = (cuadros: Blob[], ancho: number, alto: number) => empaquetar(cuadros, { ancho, alto, caja: cajas.map((c) => [fila(c.y0, alto), fila(c.y1, alto)]) })
    return [paquete(grandes, VUELTA.w, VUELTA.h), paquete(chicos, VUELTA.chicoW, VUELTA.chicoH)]
  }
}

self.onmessage = async ({ data }: MessageEvent<Pedido>) => {
  let respuesta: Respuesta
  try {
    respuesta = { listo: true, archivos: await atender(data) }
  } catch (e) {
    respuesta = { listo: false, mensaje: e instanceof Error ? e.message : '' }
  }
  self.postMessage(respuesta)
}
