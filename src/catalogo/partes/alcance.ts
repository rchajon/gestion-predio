/** «¿Con cuánto cuentas?»: los carros en fila, del más barato al más caro. Al mover el precio se encienden los que alcanzan. */
import { alcanzaPara, enEscalera, quetzales, sinAnio } from '../lib/carro.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { rutaDe } from '../lib/rutas.ts'
import { calma, limitar } from '../movimiento.ts'
import type { Carro } from '../tipos.ts'
import { chica } from './foto.ts'

/** Con menos carros la fila no dice nada. */
const MINIMO = 4
/** Cuánto hay que mover el dedo sobre la fila para pasar al siguiente, en pixeles. */
const PASO = 44

export function iniciarAlcance(carros: Carro[], verHasta: (precio: number) => void) {
  const fila = enEscalera(carros)
  if (fila.length < MINIMO) return
  const seccion = el('alcance')
  const hilera = el('hilera')
  const tengo = el<HTMLInputElement>('tengo')
  const ultimo = fila.length - 1
  poner(
    hilera,
    html`${fila.map((c) => {
      const { url, noche } = c.fotos[0]
      return html`<a href="${rutaDe(c.id)}" tabindex="-1" draggable="false">
        <img src="${noche ? chica(url) : url}" alt="" loading="lazy" decoding="async" draggable="false" />
        <span>${sinAnio(c)}<b>${quetzales(c.precio)}</b></span>
      </a>`
    })}`,
  )
  const lugares = todos<HTMLAnchorElement>('a', hilera)
  seccion.style.setProperty('--n', String(fila.length))
  tengo.max = String(ultimo)
  seccion.hidden = false

  let en = 0
  function llegar(i: number) {
    // Dos con el mismo precio se encienden juntos: el control sigue de largo hacia donde iba.
    const paso = i < en ? -1 : 1
    while (i >= 0 && i < ultimo && fila[i + 1].precio === fila[i].precio) i += paso
    if (i >= 0) en = i
    const { precio } = fila[en]
    const frase = alcanzaPara(carros, precio)
    tengo.value = String(en)
    tengo.setAttribute('aria-valuetext', `${quetzales(precio)}, ${frase}`)
    seccion.style.setProperty('--va', String(en / ultimo))
    el('monto').textContent = quetzales(precio)
    el('cuales').textContent = frase
    lugares.forEach((a, k) => {
      a.classList.toggle('prende', k <= en)
      a.classList.toggle('esta', k === en)
    })
  }

  // La primera vez que se ve, las luces se prenden solas hasta la mitad: así se entiende qué hace el control.
  const mitad = Math.floor(ultimo / 2)
  let reloj = 0
  const parar = () => clearInterval(reloj)
  llegar(calma.matches ? mitad : 0)
  if (!calma.matches)
    new IntersectionObserver(
      ([visto], vigia) => {
        if (!visto.isIntersecting) return
        vigia.disconnect()
        if (en === 0) reloj = window.setInterval(() => (en < mitad ? llegar(en + 1) : parar()), 170)
      },
      { threshold: 0.6 },
    ).observe(hilera)

  tengo.addEventListener('input', () => {
    parar()
    llegar(Number(tengo.value))
  })
  // La fila también se corre con el dedo.
  let agarre: { x: number; en: number; corrio: boolean } | null = null
  hilera.addEventListener('pointerdown', (e) => void (agarre = { x: e.clientX, en, corrio: false }))
  hilera.addEventListener('pointermove', (e) => {
    if (!agarre || !e.buttons) return
    const i = limitar(agarre.en - Math.round((e.clientX - agarre.x) / PASO), 0, ultimo)
    if (i === en) return
    parar()
    agarre.corrio = true
    llegar(i)
  })
  // Tocar uno lleva el precio hasta él; tocar el que ya está abierto enseña su ficha.
  hilera.addEventListener('click', (e) => {
    const i = lugares.indexOf((e.target as Element).closest('a')!)
    const corrio = agarre?.corrio
    agarre = null
    if (i === en && !corrio) return
    e.preventDefault()
    e.stopPropagation()
    if (corrio || i < 0) return
    parar()
    llegar(i)
  })
  el('verlos').addEventListener('click', () => verHasta(fila[en].precio))
}
