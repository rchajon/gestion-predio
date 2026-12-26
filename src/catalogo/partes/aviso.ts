import { el } from '../lib/html.ts'
import { aQuien, enlaceWhatsapp } from '../lib/mensajes.ts'
import type { Predio } from '../tipos.ts'

let reloj = 0

/** Un mensaje corto abajo de la pantalla. Con la ficha abierta va adentro de ella: si no, un lector de pantalla no lo leería. */
export function avisar(texto: string) {
  const aviso = el('aviso')
  const ficha = el<HTMLDialogElement>('ficha')
  const casa = ficha.open ? ficha : document.body
  if (aviso.parentNode !== casa) casa.append(aviso)
  aviso.textContent = texto
  if (!aviso.matches(':popover-open')) aviso.showPopover()
  requestAnimationFrame(() => aviso.classList.add('ve'))
  clearTimeout(reloj)
  reloj = window.setTimeout(() => {
    aviso.classList.remove('ve')
    window.setTimeout(() => {
      if (!aviso.classList.contains('ve') && aviso.matches(':popover-open')) aviso.hidePopover()
    }, 380)
  }, 4200)
}

/** En el celular WhatsApp se abre encima de la página. En computadora, o dentro de otra página, va en otra pestaña. */
const PESTANA = self !== top || matchMedia('(hover: hover)').matches ? '_blank' : '_self'

/** Deja un enlace listo para mandar ese mensaje. Es un enlace y no un botón: los navegadores de TikTok e Instagram bloquean las ventanas que abre el código. */
export function ponerWhatsapp(enlace: HTMLAnchorElement, predio: Predio, telefono: string, mensaje: string) {
  enlace.href = enlaceWhatsapp(aQuien(predio, telefono), mensaje)
  enlace.target = PESTANA
  enlace.rel = 'noopener'
}
