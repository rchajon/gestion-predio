/** Las fotos de un carro: se pasan con las flechas, el teclado, el dedo o tocando una de abajo. */
import { nombre } from '../lib/carro.ts'
import { html, poner, todos } from '../lib/html.ts'
import { icono } from '../lib/iconos.ts'
import { calma, limitar } from '../movimiento.ts'
import type { Carro } from '../tipos.ts'
import { chica } from './foto.ts'

export interface Carrusel {
  ir: (i: number, deUnaVez?: boolean) => void
  actual: () => number
}

/** `alAmpliar`: qué hacer al tocar la foto o el botón de ampliar. En la vista ampliada no hay. */
export function ponerCarrusel(caja: HTMLElement, c: Carro, alAmpliar?: (i: number) => void): Carrusel {
  const n = c.fotos.length
  poner(
    caja,
    html`<div class="escaparate">
        <div class="rollo" tabindex="0" role="group" aria-label="Fotos de ${nombre(c)}">
          ${c.fotos.map((f, i) => html`<figure class="cuadro"><img src="${f.url}" alt="Foto ${i + 1} de ${n}" ${i > 1 && html`loading="lazy"`} draggable="false" /></figure>`)}
        </div>
        ${n > 1 && html`<button class="flecha antes" type="button" aria-label="Foto anterior">${icono('antes')}</button><button class="flecha luego" type="button" aria-label="Foto siguiente">${icono('luego')}</button>`}
        ${alAmpliar && html`<button class="flecha amplia" type="button" aria-label="Ampliar la foto">${icono('ampliar')}</button>`}
        ${n > 1 && html`<p class="cuenta" aria-live="polite"><span>1</span> de ${n}</p>`}
      </div>
      ${n > 1 &&
      html`<div class="tiras">
        ${c.fotos.map((f, i) => html`<button type="button" aria-label="Ver la foto ${i + 1}"><img src="${f.noche ? chica(f.url) : f.url}" alt="" loading="lazy" /></button>`)}
      </div>`}`,
  )
  const rollo = caja.querySelector<HTMLElement>('.rollo')!
  const cuadros = todos('.cuadro', rollo)
  const tiras = todos('.tiras button', caja)
  const cuenta = caja.querySelector('.cuenta span')
  const [antes, luego] = [caja.querySelector<HTMLButtonElement>('.antes'), caja.querySelector<HTMLButtonElement>('.luego')]
  let puesta = -1

  /** Hasta dónde hay que correr el rollo para que esa foto quede en medio, o lo más cerca que se pueda. */
  const lugar = (i: number) => limitar(cuadros[i].offsetLeft + cuadros[i].offsetWidth / 2 - rollo.clientWidth / 2, 0, rollo.scrollWidth - rollo.clientWidth)

  function marcar(i: number) {
    if (i === puesta) return
    puesta = i
    cuadros.forEach((x, k) => x.classList.toggle('esta', k === i))
    tiras.forEach((x, k) => x.setAttribute('aria-current', String(k === i)))
    // La de abajo se trae a la vista sin mover la página.
    const tira = tiras[i]
    tira?.parentElement!.scrollTo({ left: tira.offsetLeft - tira.parentElement!.clientWidth / 2 + tira.offsetWidth / 2, behavior: calma.matches ? 'instant' : 'smooth' })
    if (cuenta) cuenta.textContent = String(i + 1)
    if (antes) antes.disabled = i === 0
    if (luego) luego.disabled = i === n - 1
  }
  function ir(i: number, deUnaVez = false) {
    const a = limitar(i, 0, n - 1)
    marcar(a)
    rollo.scrollTo({ left: lugar(a), behavior: deUnaVez || calma.matches ? 'instant' : 'smooth' })
  }
  /** Al pasarlas con el dedo, la que quedó más cerca del centro. Si varias caben a la vez, vale la que ya estaba. */
  let quieto = 0
  rollo.addEventListener('scroll', () => {
    clearTimeout(quieto)
    quieto = window.setTimeout(() => {
      const faltan = cuadros.map((_, i) => Math.abs(lugar(i) - rollo.scrollLeft))
      const menor = Math.min(...faltan)
      if (faltan[puesta] > menor + 2) marcar(faltan.indexOf(menor))
    }, 90)
  })
  rollo.addEventListener('keydown', (e) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!paso) return
    e.preventDefault()
    ir(puesta + paso)
  })
  antes?.addEventListener('click', () => ir(puesta - 1))
  luego?.addEventListener('click', () => ir(puesta + 1))
  tiras.forEach((b, i) => b.addEventListener('click', () => ir(i)))
  if (alAmpliar) {
    caja.querySelector('.amplia')!.addEventListener('click', () => alAmpliar(puesta))
    cuadros.forEach((x, i) => {
      x.addEventListener('click', () => (i === puesta ? alAmpliar(i) : ir(i)))
      // El acercamiento sale de donde está el puntero.
      x.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return
        const r = x.getBoundingClientRect()
        x.style.setProperty('--x', `${((e.clientX - r.left) / r.width) * 100}%`)
        x.style.setProperty('--y', `${((e.clientY - r.top) / r.height) * 100}%`)
      })
    })
  }
  marcar(0)
  return { ir, actual: () => puesta }
}
