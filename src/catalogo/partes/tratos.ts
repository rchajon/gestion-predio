/** Con qué se paga y qué carros compra el predio. Las dos partes terminan en un mensaje ya escrito. */
import { el, html, poner, todos, type Marcado } from '../lib/html.ts'
import { icono } from '../lib/iconos.ts'
import { COMO_ESTA, PAGOS, paraComprar, paraVender, type ComoEsta, type Pago } from '../lib/mensajes.ts'
import { enlaceDe } from '../lib/rutas.ts'
import type { Carro, Predio } from '../tipos.ts'
import { ponerWhatsapp } from './aviso.ts'

/** Se recuerda entre un carro y otro: quien da su carro a cambio lo ofrece en todos. */
let pagos: Pago[] = ['Efectivo']

const pagosDe = (c: Carro | null): Pago[] => (c?.soloEfectivo ? ['Efectivo'] : pagos)

const mensajeDe = (c: Carro | null) => paraComprar(c, pagosDe(c), c ? enlaceDe(c.id) : '')

/** Lo que va a decir el mensaje. Al enviarlo lleva también el enlace del carro, para que WhatsApp enseñe su foto; aquí solo estorbaría. */
function burbuja(c: Carro | null): Marcado {
  const codigo = c ? c.id.toUpperCase() : ''
  const [antes, despues] = codigo ? paraComprar(c, pagosDe(c), '').split(codigo) : [paraComprar(c, pagosDe(c), ''), '']
  return html`${antes}<span class="junto">${codigo}</span>${despues}`
}

export function formularioDePago(c: Carro | null, predio: Predio): Marcado {
  const puestos = pagosDe(c)
  return html`<h3>${c ? '¿Con qué lo pagarías?' : '¿Con qué pagarías?'}</h3>
    <div class="grupo" data-pagos role="group" aria-label="Formas de pago">
      ${PAGOS.map((p) => html`<button class="f" type="button" aria-pressed="${String(puestos.includes(p))}" ${c?.soloEfectivo && p !== 'Efectivo' && html`disabled`}>${p}</button>`)}
    </div>
    <p class="burbuja" aria-live="polite">${burbuja(c)}</p>
    ${(predio.whatsapp || predio.ejemplo) && html`<a class="b verde">${icono('mensaje')}Preguntar por WhatsApp</a>`}`
}

/** Hace funcionar un formulario de pago que ya está en la página. `otros`: más enlaces que mandan el mismo mensaje. */
export function activarPago(formulario: HTMLFormElement, c: Carro | null, predio: Predio, otros: HTMLAnchorElement[] = []) {
  const enlaces = [...todos<HTMLAnchorElement>('a.verde', formulario), ...otros]
  const alDia = () => enlaces.forEach((a) => ponerWhatsapp(a, predio, predio.whatsapp, mensajeDe(c)))
  alDia()
  // `onclick` y no `addEventListener`: al volver a activarlo con otros datos, el anterior se reemplaza.
  formulario.onclick = (e) => {
    const boton = (e.target as Element).closest<HTMLButtonElement>('[data-pagos] button')
    if (!boton || c?.soloEfectivo) return
    const p = boton.textContent as Pago
    pagos = pagos.includes(p) ? pagos.filter((x) => x !== p) : PAGOS.filter((x) => x === p || pagos.includes(x))
    for (const b of todos('[data-pagos] button', formulario)) b.setAttribute('aria-pressed', String(pagos.includes(b.textContent as Pago)))
    poner(formulario.querySelector('.burbuja')!, burbuja(c))
    alDia()
  }
  formulario.onsubmit = (e) => e.preventDefault()
}

export function iniciarTratos() {
  let predio: Predio
  const pagar = el<HTMLFormElement>('fpagar')
  const vender = el<HTMLFormElement>('fvender')
  const [cual, pide, enviar] = [el<HTMLInputElement>('vcarro'), el<HTMLInputElement>('vpide'), el<HTMLAnchorElement>('venviar')]
  const telefono = () => predio.whatsappCompra || predio.whatsapp
  let como: ComoEsta = 'Camina'
  const mensaje = () => paraVender(cual.value, como, pide.value)
  function pintar() {
    for (const b of todos('button', el('como'))) b.setAttribute('aria-pressed', String(b.textContent === como))
    el('mvender').textContent = mensaje()
    ponerWhatsapp(enviar, predio, telefono(), mensaje())
  }
  poner(el('como'), html`${Object.keys(COMO_ESTA).map((c) => html`<button class="f" type="button">${c}</button>`)}`)
  el('como').addEventListener('click', (e) => {
    const boton = (e.target as Element).closest('button')
    if (!boton) return
    como = boton.textContent as ComoEsta
    pintar()
  })
  vender.addEventListener('input', pintar)
  vender.addEventListener('submit', (e) => {
    e.preventDefault()
    enviar.click()
  })
  return (nuevo: Predio) => {
    predio = nuevo
    poner(pagar, formularioDePago(null, predio))
    activarPago(pagar, null, predio)
    enviar.hidden = !telefono() && !predio.ejemplo
    pintar()
  }
}
