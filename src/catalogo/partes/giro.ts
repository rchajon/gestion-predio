/** La vuelta al carro: gira a pantalla completa mientras se baja. */
import { cuadrosDe, cuadrosSueltos } from '../../cuadros.ts'
import type { Encabezado } from '../../vuelta.ts'
import { momentos, nombre } from '../lib/carro.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { rutaDe, suelta } from '../lib/rutas.ts'
import { alBajar, calma, limitar, lugarDe, medir, mover } from '../movimiento.ts'
import type { Carro } from '../tipos.ts'
import { chica } from './foto.ts'
import { parada } from './portada.ts'

const NOCHE = '7, 12, 22'
/** En qué parte del recorrido cambia el texto. */
const CAMBIOS = [0.24, 0.47, 0.7]

/** Devuelve cómo enseñar un carro. Sin carro, la sección se esconde. */
export function iniciarGiro() {
  const seccion = el('vuelta')
  const lienzo = el<HTMLCanvasElement>('giro')
  const dib = lienzo.getContext('2d')!
  let carro: Carro | undefined
  let cuadros: HTMLImageElement[] = []
  let datos: Encabezado | null = null
  /** La vuelta que se está bajando o ya se bajó. */
  let bajada: string | null = null
  let ultimo = -1
  let pasos: HTMLElement[] = []
  let paso = 0

  async function* leer(archivo: string) {
    if (suelta) return yield* cuadrosSueltos(archivo)
    const r = await fetch(archivo).catch(() => null)
    if (r?.ok && r.body) yield* cuadrosDe(r.body)
  }

  /** Un solo archivo con todos los cuadros. Los primeros en llegar están repartidos por toda la vuelta: ya se puede girar. */
  async function bajar() {
    const vuelta = carro!.vuelta!
    if (bajada === vuelta) return
    bajada = vuelta
    cuadros = []
    datos = null
    for await (const { encabezado, cuadro, imagen } of leer(innerWidth < 700 ? chica(vuelta) : vuelta)) {
      if (bajada !== vuelta) return // Ya se enseña otra.
      datos = encabezado
      cuadros[cuadro] = imagen
      ultimo = -1
      mover()
      if (calma.matches) return // Quieto: con un cuadro basta.
    }
    if (datos || bajada !== vuelta) return
    bajada = null
    seccion.hidden = true
    medir()
  }

  function masCercano(i: number) {
    for (let d = 0; d < datos!.orden.length; d++) {
      if (cuadros[i - d]) return i - d
      if (cuadros[i + d]) return i + d
    }
    return -1
  }

  /** Oscurece la orilla del cuadro cuando no llega a la de la pantalla. */
  function orilla(desde: number, hasta: number) {
    const g = dib.createLinearGradient(desde, 0, hasta, 0)
    for (const [lugar, tono] of [[0, 1], [0.18, 0.93], [0.4, 0.66], [0.6, 0.35], [0.8, 0.1], [1, 0]]) g.addColorStop(lugar, `rgba(${NOCHE}, ${tono})`)
    dib.fillStyle = g
    dib.fillRect(Math.min(desde, hasta), 0, Math.abs(hasta - desde), lienzo.height)
  }

  function girar(parte: number) {
    if (!datos) return
    const { ancho, alto, caja, orden } = datos
    const i = masCercano(Math.round(limitar(parte) * (orden.length - 1)))
    if (i < 0 || i === ultimo) return
    ultimo = i
    const [W, H] = [lienzo.width, lienzo.height]
    const [techo, piso] = caja[i]
    const angosto = parada.matches && !calma.matches
    // En celular el cuadro va fijo; en pantalla ancha se acerca o se aleja para que el carro la llene sin salirse.
    const k = angosto ? (W * 1.22) / ancho : calma.matches ? W / ancho : Math.min(W / ancho, (H * 0.89) / (piso - techo))
    const w = ancho * k
    const x = (W - w) / 2
    const y = angosto ? H * 0.85 - w * 0.837 : H * 0.565 - (k * (techo + piso)) / 2
    dib.fillStyle = `rgb(${NOCHE})`
    dib.fillRect(0, 0, W, H)
    dib.drawImage(cuadros[i], x, y, w, alto * k)
    if (calma.matches) return
    orilla(x - 1, x + w * 0.17)
    orilla(x + w + 1, x + w * 0.83)
  }

  let desde = 0
  let mide = 0
  alBajar({
    medir() {
      desde = lugarDe(seccion)
      mide = seccion.offsetHeight
      const ancho = lienzo.clientWidth
      const nitidez = Math.max(1, Math.min(devicePixelRatio || 1, 2, 2000 / (ancho || 1)))
      const [w, h] = [Math.round(ancho * nitidez), Math.round(lienzo.clientHeight * nitidez)]
      if (w && h && (lienzo.width !== w || lienzo.height !== h)) {
        lienzo.width = w
        lienzo.height = h
        ultimo = -1
      }
    },
    pintar(y, alto) {
      if (seccion.hidden) return
      if (y > desde - alto * 2.2) void bajar()
      if (calma.matches) return girar(0)
      const v = (y - desde) / (mide - alto)
      if (v < -0.5 || v > 1.3) return
      girar((v - 0.02) / 0.9)
      const n = CAMBIOS.filter((c) => v >= c).length
      if (n !== paso) {
        paso = n
        pasos.forEach((p, i) => p.classList.toggle('ve', i === n))
      }
    },
  })

  return (c: Carro | undefined) => {
    carro = c
    seccion.hidden = !c
    if (!c) return
    ultimo = -1
    lienzo.setAttribute('aria-label', `${nombre(c)} visto de frente, de lado y por atrás`)
    poner(
      el('pasos'),
      html`${momentos(c).map(({ titulo, texto }, i) => {
        const clase = i === paso ? 'paso ve' : 'paso'
        return i === 0
          ? html`<div class="${clase}"><h2>${titulo}</h2><p>${texto}. <span class="mueve">Sigue bajando y dale la vuelta.</span></p></div>`
          : i < 3
            ? html`<div class="${clase}"><h3>${titulo}</h3><p>${texto}</p></div>`
            : html`<div class="${clase}"><h3>${titulo}</h3><div class="botones"><a class="b lleno" href="${rutaDe(c.id)}">Ver este carro</a>${c.tiktok && html`<a class="b hueco" href="${c.tiktok}" target="_blank" rel="noopener">Ver el video</a>`}</div></div>`
      })}`,
    )
    pasos = todos('.paso', seccion)
  }
}
