/** Todos los carros, con sus filtros. */
import { advertencia, enCorto, ESTADOS, quetzales, sinAnio, type Estado } from '../lib/carro.ts'
import { cuantosFiltros, enOrden, escala, ORDENES, pasa, SIN_FILTROS, type Filtros, type Orden } from '../lib/filtros.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { rutaDe } from '../lib/rutas.ts'
import { calma, conTransicion } from '../movimiento.ts'
import type { Carro } from '../tipos.ts'
import { imagen } from './foto.ts'

/** Los filtros que son una lista de opciones. Solo se ofrecen las que hay. */
const LISTAS = [
  { id: 'marca', de: (c: Carro) => c.marca, todas: 'Todas' },
  { id: 'tipo', de: (c: Carro) => c.tipo, todas: 'Todos' },
  { id: 'caja', de: (c: Carro) => c.caja, todas: 'Todas' },
  { id: 'combustible', de: (c: Carro) => c.combustible, todas: 'Todos' },
] as const

const carrosDicho = (n: number) => `${n} ${n === 1 ? 'carro' : 'carros'}`

/** Lo que otras partes de la página le piden a la lista: que se quede con unos carros y baje hasta ellos. */
interface Lista {
  buscar: (texto: string) => void
  hasta: (precio: number) => void
}

export function iniciarLista(carros: Carro[]): Lista {
  const patio = el('patio')
  const filtro = el<HTMLFormElement>('filtro')

  if (!carros.length) {
    filtro.hidden = true
    el('lema').textContent = 'Todavía no hay carros publicados. Escríbenos y te decimos qué viene en camino.'
    return { buscar() {}, hasta() {} }
  }
  poner(
    patio,
    html`${carros.map((c) => {
      const ojo = c.vendido ? '' : advertencia(c)
      return html`<article class="carro sube${c.vendido && ' vendido'}" data-id="${c.id}">
        ${c.fotos.length ? html`<div class="foto">${imagen(c, c.fotos[0], '(max-width: 560px) 92vw, (max-width: 999px) 46vw, 30vw')}</div>` : html`<div class="foto sin">Fotos en camino</div>`}
        <div class="dato">
          <h3><a href="${rutaDe(c.id)}">${sinAnio(c)}</a></h3>
          <b>${c.vendido ? 'Vendido' : quetzales(c.precio)}</b>
          <p>${c.anio}. ${enCorto(c)}${ojo && html`. <em>${ojo}</em>`}</p>
        </div>
      </article>`
    })}
      <div id="nada" hidden><h3>Hoy no hay uno así</h3><p>Quita un filtro o cambia el precio.</p><button class="b lleno" type="button" data-limpia>Ver todos</button></div>`,
  )

  const tarjetas = new Map(todos('.carro', patio).map((t) => [t.dataset.id!, t]))
  const paradas = escala(carros.map((c) => c.precio))
  const ultima = paradas.length - 1
  const elegido: Filtros = { ...SIN_FILTROS }
  let orden: Orden = 'recientes'

  // ---------------------------------------------------------------- Controles
  const estados = ESTADOS.filter((e) => e.valor === 'todos' || carros.some(e.cumple))
  el('estados').hidden = estados.length < 2
  poner(el('estados'), html`${estados.map((e) => html`<button class="f" type="button" data-v="${e.valor}">${e.etiqueta}</button>`)}`)
  for (const { id, de, todas } of LISTAS) {
    const opciones = [...new Set(carros.map(de))].sort((a, b) => a.localeCompare(b, 'es'))
    const lista = el<HTMLSelectElement>(id)
    poner(lista, html`<option value="">${todas}</option>${opciones.map((o) => html`<option>${o}</option>`)}`)
    lista.closest<HTMLElement>('.campo')!.hidden = opciones.length < 2
    lista.addEventListener('change', () => {
      elegido[id] = lista.value
      acomodar()
    })
  }
  const anios = [...new Set(carros.map((c) => c.anio))].sort((a, b) => a - b)
  const [anioDesde, anioHasta] = [el<HTMLSelectElement>('desde'), el<HTMLSelectElement>('hasta')]
  poner(anioDesde, html`<option value="0">Desde</option>${anios.map((a) => html`<option>${a}</option>`)}`)
  poner(anioHasta, html`<option value="0">Hasta</option>${anios.map((a) => html`<option>${a}</option>`)}`)
  anioDesde.closest<HTMLElement>('.campo')!.hidden = anios.length < 2
  for (const [lista, clave, otra] of [[anioDesde, 'anioDesde', 'anioHasta'], [anioHasta, 'anioHasta', 'anioDesde']] as const)
    lista.addEventListener('change', () => {
      elegido[clave] = Number(lista.value)
      // «Desde 2015 hasta 2009» no encontraría nada: el otro se quita.
      if (elegido.anioDesde && elegido.anioHasta && elegido.anioDesde > elegido.anioHasta) elegido[otra] = 0
      acomodar()
    })
  const [menor, mayor] = [el<HTMLInputElement>('menor'), el<HTMLInputElement>('mayor')]
  menor.max = mayor.max = String(ultima)
  menor.closest<HTMLElement>('.campo')!.hidden = ultima < 2
  poner(el('orden'), html`${ORDENES.map((o) => html`<option value="${o.valor}">${o.etiqueta}</option>`)}`)

  /** Pone los controles como está lo elegido y dice qué carros quedan. */
  function pintar() {
    const i = elegido.precioDesde ? paradas.indexOf(elegido.precioDesde) : 0
    // El precio que viene de «¿Con cuánto cuentas?» puede quedar entre dos paradas: el control se pone en la siguiente.
    const j = elegido.precioHasta ? paradas.findIndex((p) => p >= elegido.precioHasta) : ultima
    menor.value = String(i)
    mayor.value = String(j)
    menor.setAttribute('aria-valuetext', quetzales(paradas[i] ?? 0))
    mayor.setAttribute('aria-valuetext', quetzales(elegido.precioHasta || (paradas[j] ?? 0)))
    const doble = menor.parentElement!
    doble.style.setProperty('--a', String(i / Math.max(1, ultima)))
    doble.style.setProperty('--b', String(j / Math.max(1, ultima)))
    // Con los dos en el tope de arriba, el de la izquierda tiene que quedar encima para poder regresarlo.
    menor.style.zIndex = i > ultima / 2 ? '2' : ''
    el('rango').textContent = ultima < 1 ? '' : `${quetzales(paradas[i])} a ${quetzales(elegido.precioHasta || paradas[j])}`
    for (const { id } of LISTAS) el<HTMLSelectElement>(id).value = elegido[id]
    anioDesde.value = String(elegido.anioDesde)
    anioHasta.value = String(elegido.anioHasta)
    for (const b of todos('button', el('estados'))) b.setAttribute('aria-pressed', String(b.dataset.v === elegido.estado))
    for (const c of todos('.campo', el('campos'))) c.classList.toggle('puesto', todos<HTMLSelectElement>('select', c).some((s) => s.selectedIndex > 0) || (c.contains(menor) && (i > 0 || elegido.precioHasta > 0)))

    const quedan = carros.filter((c) => pasa(c, elegido))
    const n = cuantosFiltros(elegido)
    el('cuantos').textContent = n ? `${quedan.length} de ${carrosDicho(carros.length)}, con ${n} ${n === 1 ? 'filtro' : 'filtros'}` : carrosDicho(carros.length)
    el('limpia').hidden = !n
    const dePanel = n - Number(elegido.estado !== 'todos')
    el('mas').textContent = dePanel ? `Filtros (${dePanel})` : 'Filtros'
    const texto = el('buscado')
    texto.hidden = !elegido.texto
    texto.textContent = `«${elegido.texto}»`
    return new Set(quedan.map((c) => c.id))
  }
  /** La columna de en medio va un poco más abajo que las otras. */
  function escalonar(vistas: HTMLElement[]) {
    vistas.forEach((t, i) => t.classList.toggle('medio', i % 3 === 1 && vistas.length > 2))
  }
  function acomodar() {
    const quedan = pintar()
    const cambio = () => {
      const enFila = enOrden(carros, orden).map((c) => tarjetas.get(c.id)!)
      patio.prepend(...enFila)
      for (const t of enFila) {
        t.hidden = !quedan.has(t.dataset.id!)
        t.classList.remove('lejos', 'sube')
      }
      escalonar(enFila.filter((t) => !t.hidden))
      el('nada').hidden = quedan.size > 0
    }
    // Cada carro viaja a su lugar nuevo en vez de saltar.
    for (const t of tarjetas.values()) t.style.viewTransitionName = `c-${t.dataset.id}`
    return conTransicion(cambio).then(() => tarjetas.forEach((t) => (t.style.viewTransitionName = '')))
  }

  el('estados').addEventListener('click', (e) => {
    const boton = (e.target as Element).closest('button')
    if (!boton) return
    elegido.estado = boton.dataset.v as Estado
    void acomodar()
  })
  // Mientras se mueve el control, los que quedarían fuera se apagan; al soltarlo, se van.
  for (const control of [menor, mayor]) {
    control.addEventListener('input', () => {
      const i = Math.min(Number(menor.value), control === menor ? Number(mayor.value) - 1 : ultima)
      const j = Math.max(Number(mayor.value), i + 1)
      elegido.precioDesde = i > 0 ? paradas[i] : 0
      elegido.precioHasta = j < ultima ? paradas[j] : 0
      const quedan = pintar()
      for (const [id, t] of tarjetas) t.classList.toggle('lejos', !calma.matches && !quedan.has(id))
    })
    control.addEventListener('change', () => void acomodar())
  }
  el('orden').addEventListener('change', () => {
    orden = el<HTMLSelectElement>('orden').value as Orden
    void acomodar()
  })
  filtro.addEventListener('submit', (e) => e.preventDefault())
  el('mas').addEventListener('click', () => {
    const abierto = el('campos').classList.toggle('abre')
    el('mas').setAttribute('aria-expanded', String(abierto))
  })
  function limpiar() {
    Object.assign(elegido, SIN_FILTROS)
    el<HTMLInputElement>('q').value = ''
    void acomodar()
  }
  for (const b of [el('limpia'), ...todos('[data-limpia]')]) b.addEventListener('click', limpiar)
  el('buscado').addEventListener('click', () => {
    elegido.texto = ''
    el<HTMLInputElement>('q').value = ''
    void acomodar()
  })

  el('lema').hidden = !carros.some((c) => c.vendido)
  pintar()
  escalonar([...tarjetas.values()])
  function bajar() {
    // Se baja a la lista cuando ya tiene los que son: si no, se vería el cambio a medio camino.
    void acomodar()
    el('carros').scrollIntoView({ behavior: calma.matches ? 'instant' : 'smooth' })
  }
  return {
    buscar(texto) {
      elegido.texto = texto
      bajar()
    },
    hasta(precio) {
      Object.assign(elegido, SIN_FILTROS, { precioHasta: precio })
      el<HTMLInputElement>('q').value = ''
      bajar()
    },
  }
}
