/** Contacto y pie de la página. El formulario escribe por WhatsApp: no guarda nada ni hay un correo que revisar. */
import { el, html, poner, todos, type Marcado } from '../lib/html.ts'
import { icono, type Icono } from '../lib/iconos.ts'
import { fmtTelefono, paraComprar, paraPreguntar } from '../lib/mensajes.ts'
import type { Predio } from '../tipos.ts'
import { ponerWhatsapp } from './aviso.ts'
import { enElMapa, enTikTok } from './encabezado.ts'

const telefono = (t: string) => html`<a href="tel:+${t}">${fmtTelefono(t)}</a>`
const conIcono = (cual: Icono, contenido: Marcado) => html`<li>${icono(cual)}${contenido}</li>`

export function iniciarContacto() {
  let predio: Predio
  const [quien, que, enviar] = [el<HTMLInputElement>('cnombre'), el<HTMLTextAreaElement>('ctexto'), el<HTMLAnchorElement>('cenviar')]
  const alDia = () => ponerWhatsapp(enviar, predio, predio.whatsapp, paraPreguntar(quien.value, que.value))
  el('fcontacto').addEventListener('input', alDia)
  el('fcontacto').addEventListener('submit', (e) => {
    e.preventDefault()
    enviar.click()
  })
  return (nuevo: Predio) => {
    predio = nuevo
    pintar(predio)
    el('fcontacto').hidden = !predio.whatsapp && !predio.ejemplo
    alDia()
  }
}

function pintar(predio: Predio) {
  const mapa = predio.direccion && html`<a href="${enElMapa(predio)}" target="_blank" rel="noopener">${predio.direccion}</a>`
  const correo = predio.correo && html`<a href="mailto:${predio.correo}">${predio.correo}</a>`

  const datos: [Icono, string, Marcado | false | ''][] = [
    ['telefono', 'Para comprar', predio.whatsapp && html`${telefono(predio.whatsapp)}${predio.whatsappOtro && html` o ${telefono(predio.whatsappOtro)}`}`],
    ['mensaje', 'Para vender tu carro', predio.whatsappCompra && telefono(predio.whatsappCompra)],
    ['correo', 'Correo', correo],
    ['lugar', 'Dónde estamos', mapa],
    ['reloj', 'Horario', predio.horario && html`${predio.horario}`],
  ]
  poner(el('datos'), html`${datos.map(([i, titulo, valor]) => (valor ? html`<div>${icono(i)}<dt>${titulo}</dt><dd>${valor}</dd></div>` : html``))}`)

  // El pie: lo mismo en corto, para quien baja directo.
  poner(
    el('pcontacto'),
    html`${predio.whatsapp && conIcono('telefono', telefono(predio.whatsapp))}${correo && conIcono('correo', correo)}${mapa && conIcono('lugar', mapa)}${predio.horario && conIcono('reloj', html`<span>${predio.horario}</span>`)}`,
  )
  const redes: [Icono, string, string][] = [
    ['video', 'TikTok', predio.tiktok && enTikTok(predio)],
    ['pulgar', 'Facebook', predio.facebook],
    ['camara', 'Instagram', predio.instagram],
    ['ver', 'YouTube', predio.youtube],
  ]
  poner(
    el('redes'),
    html`${redes.map(([i, red, url]) => (url ? conIcono(i, html`<a href="${url}" target="_blank" rel="noopener">${red}</a>`) : html``))}${(predio.whatsapp || predio.ejemplo) && conIcono('mensaje', html`<a data-wa>WhatsApp</a>`)}`,
  )
  // «Sitio de muestra» se quita solo cuando el predio empieza a trabajar con sus datos y los mensajes ya le llegan a él.
  el('derechos').textContent = `${predio.nombre} © ${new Date().getFullYear()}. Todos los derechos reservados.${predio.ejemplo ? ' Sitio de muestra.' : ''}`

  for (const enlace of todos<HTMLAnchorElement>('a[data-wa]')) {
    enlace.hidden = !predio.whatsapp && !predio.ejemplo
    ponerWhatsapp(enlace, predio, predio.whatsapp, paraComprar(null, [], ''))
  }
}
