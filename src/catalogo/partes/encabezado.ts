/** Lo que se queda fijo arriba: cómo encontrar al predio, el buscador y el menú. */
import { nombre, quetzales } from '../lib/carro.ts'
import { coincide } from '../lib/filtros.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { icono } from '../lib/iconos.ts'
import { fmtTelefono } from '../lib/mensajes.ts'
import { rutaDe, suelta } from '../lib/rutas.ts'
import type { Carro, Predio } from '../tipos.ts'
import { chica } from './foto.ts'

export const enTikTok = (predio: Predio) => `https://www.tiktok.com/@${predio.tiktok}`
/** Si el predio no ha puesto su punto en el mapa, se busca su dirección. */
export const enElMapa = (predio: Predio) => predio.mapa || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${predio.direccion}, Guatemala`)}`

export function pintarFranja(predio: Predio) {
  poner(
    el('franja'),
    html`${predio.whatsapp && html`<a href="tel:+${predio.whatsapp}">${icono('telefono')}${fmtTelefono(predio.whatsapp)}</a>`}
    ${predio.horario && html`<span class="hora">${icono('reloj')}${predio.horario}</span>`}
    ${predio.direccion && html`<a href="${enElMapa(predio)}" target="_blank" rel="noopener">${icono('lugar')}${predio.direccion}</a>`}
    <span class="derecha">
      ${predio.tiktok && html`<a href="${enTikTok(predio)}" target="_blank" rel="noopener">${icono('video')}Síguenos en TikTok</a>`}
      ${!suelta && html`<a href="/panel">${icono('candado')}Acceso del predio</a>`}
    </span>`,
  )
}

export function iniciarMenu() {
  const nav = el('nav')
  const cab = el('cab')
  const abrir = (abierto: boolean) => {
    nav.classList.toggle('abre', abierto)
    cab.classList.toggle('abierta', abierto)
    if (abierto) cab.classList.remove('buscando')
    el('menu').setAttribute('aria-expanded', String(abierto))
  }
  el('menu').addEventListener('click', () => abrir(!nav.classList.contains('abre')))
  nav.addEventListener('click', () => abrir(false))
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') abrir(false)
  })
  // En pantallas angostas el buscador se abre con la lupa y ocupa todo el ancho.
  el('lupa').addEventListener('click', () => {
    const buscando = cab.classList.toggle('buscando')
    el('lupa').setAttribute('aria-expanded', String(buscando))
    abrir(false)
    if (buscando) el('q').focus()
  })
}

/** Cuántos se enseñan mientras se escribe. */
const CABEN = 5

/** Mientras se escribe enseña los primeros que coinciden; con Enter la lista se queda solo con ellos. */
export function iniciarBuscador(alBuscar: (texto: string) => void) {
  let carros: Carro[] = []
  const forma = el<HTMLFormElement>('busca')
  const campo = el<HTMLInputElement>('q')
  const hallados = el('hallados')

  const cerrar = () => void (hallados.hidden = true)
  function buscar() {
    const texto = campo.value.trim()
    if (!texto) return cerrar()
    const hay = carros.filter((c) => coincide(c, texto))
    poner(
      hallados,
      hay.length
        ? html`${hay.slice(0, CABEN).map(
            (c) => html`<a href="${rutaDe(c.id)}">
              ${c.fotos.length ? html`<img src="${c.fotos[0].noche ? chica(c.fotos[0].url) : c.fotos[0].url}" alt="" />` : html`<i></i>`}
              <span>${nombre(c)}</span><b>${c.vendido ? 'Vendido' : quetzales(c.precio)}</b>
            </a>`,
          )}
          <button type="submit">${hay.length === 1 ? 'Verlo en la lista' : `Ver los ${hay.length} en la lista`}</button>`
        : html`<p>Hoy no hay uno así. Escríbenos y te avisamos si entra.</p>`,
    )
    hallados.hidden = false
  }

  campo.addEventListener('input', buscar)
  campo.addEventListener('focus', buscar)
  forma.addEventListener('submit', (e) => {
    e.preventDefault()
    cerrar()
    campo.blur()
    el('cab').classList.remove('buscando')
    alBuscar(campo.value.trim())
  })
  forma.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cerrar()
      el('cab').classList.remove('buscando')
      return
    }
    const paso = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!paso || hallados.hidden) return
    e.preventDefault()
    const paradas = [campo, ...todos('a, button', hallados)]
    paradas[(paradas.indexOf(document.activeElement as HTMLElement) + paso + paradas.length) % paradas.length].focus()
  })
  hallados.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) cerrar()
  })
  document.addEventListener('pointerdown', (e) => {
    if (!forma.contains(e.target as Node)) cerrar()
  })
  return (nuevos: Carro[]) => {
    carros = nuevos
    if (!hallados.hidden && document.activeElement === campo) buscar()
  }
}
