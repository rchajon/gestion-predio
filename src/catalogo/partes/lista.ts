/** Todos los carros, con sus filtros. */
import { advertencia, enCorto, ESTADOS, quetzales, sinAnio, type Estado } from '../lib/carro.ts'
import { cuantosFiltros, enOrden, escala, ORDENES, pasa, SIN_FILTROS, type Filtros, type Orden } from '../lib/filtros.ts'
import { el, html, poner, ponerSiCambia, todos } from '../lib/html.ts'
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
  mostrar: (carros: Carro[]) => void
  buscar: (texto: string) => void
  hasta: (precio: number) => void
}

/** Cuánto se queda en su lugar un carro que se acaba de vender, para que se vea cómo pierde el color. Después se va al final. */
const DESPEDIDA = 1400

export function iniciarLista(): Lista {
  const patio = el('patio')
  const filtro = el<HTMLFormElement>('filtro')
  const lema = el('lema').textContent
  const tarjetas = new Map<string, HTMLElement>()
  let carros: Carro[] = []
  let paradas: number[] = []
  let ultima = 0
  const elegido: Filtros = { ...SIN_FILTROS }
  let orden: Orden = 'recientes'
  poner(patio, html`<div id="nada" hidden><h3>Hoy no hay uno así</h3><p>Quita un filtro o cambia el precio.</p><button class="b lleno" type="button" data-limpia>Ver todos</button></div>`)

  // ---------------------------------------------------------------- Carros
  /** Pone la tarjeta como está el carro hoy. Lo que no cambió no se toca. */
  function ponerTarjeta(c: Carro) {
    let t = tarjetas.get(c.id)
    if (!t) {
      t = document.createElement('article')
      t.className = 'carro'
      t.dataset.id = c.id
      poner(t, html`<div class="foto"></div><div class="dato"></div>`)
      tarjetas.set(c.id, t)
    }
    const [foto, dato] = [t.firstElementChild!, t.lastElementChild!]
    const ojo = c.vendido ? '' : advertencia(c)
    t.classList.toggle('vendido', c.vendido)
    foto.classList.toggle('sin', !c.fotos.length)
    ponerSiCambia(foto, c.fotos.length ? imagen(c, c.fotos[0], '(max-width: 560px) 92vw, (max-width: 999px) 46vw, 30vw') : html`Fotos en camino`)
    ponerSiCambia(
      dato,
      html`<h3><a href="${rutaDe(c.id)}">${sinAnio(c)}</a></h3>
        <b>${c.vendido ? 'Vendido' : quetzales(c.precio)}</b>
        <p>${c.anio}. ${enCorto(c)}${ojo && html`. <em>${ojo}</em>`}</p>`,
    )
    return t
  }

  /** Ofrece los filtros que sirven con los carros de hoy. Lo que alguien ya eligió se queda, si todavía existe. */
  function ponerFiltros() {
    const estados = ESTADOS.filter((e) => e.valor === 'todos' || carros.some(e.cumple))
    if (!estados.some((e) => e.valor === elegido.estado)) elegido.estado = 'todos'
    el('estados').hidden = estados.length < 2
    ponerSiCambia(el('estados'), html`${estados.map((e) => html`<button class="f" type="button" data-v="${e.valor}">${e.etiqueta}</button>`)}`)

    for (const { id, de, todas } of LISTAS) {
      const opciones = [...new Set<string>(carros.map(de))].sort((a, b) => a.localeCompare(b, 'es'))
      if (!opciones.includes(elegido[id])) elegido[id] = ''
      ponerSiCambia(el(id), html`<option value="">${todas}</option>${opciones.map((o) => html`<option>${o}</option>`)}`)
      el(id).closest<HTMLElement>('.campo')!.hidden = opciones.length < 2
    }
    const anios = [...new Set(carros.map((c) => c.anio))].sort((a, b) => a - b)
    if (!anios.includes(elegido.anioDesde)) elegido.anioDesde = 0
    if (!anios.includes(elegido.anioHasta)) elegido.anioHasta = 0
    ponerSiCambia(anioDesde, html`<option value="0">Desde</option>${anios.map((a) => html`<option>${a}</option>`)}`)
    ponerSiCambia(anioHasta, html`<option value="0">Hasta</option>${anios.map((a) => html`<option>${a}</option>`)}`)
    anioDesde.closest<HTMLElement>('.campo')!.hidden = anios.length < 2

    const aLaVenta = carros.filter((c) => !c.vendido)
    paradas = escala((aLaVenta.length ? aLaVenta : carros).map((c) => c.precio))
    ultima = paradas.length - 1
    menor.max = mayor.max = String(ultima)
    menor.closest<HTMLElement>('.campo')!.hidden = ultima < 2
    const desde = paradas.findLast((p) => p <= elegido.precioDesde) ?? 0
    elegido.precioDesde = desde > paradas[0] ? desde : 0
    if (elegido.precioHasta >= (paradas.at(-1) ?? 0)) elegido.precioHasta = 0
  }

  // ---------------------------------------------------------------- Controles
  for (const { id } of LISTAS) {
    const lista = el<HTMLSelectElement>(id)
    lista.addEventListener('change', () => {
      elegido[id] = lista.value
      acomodar()
    })
  }
  const [anioDesde, anioHasta] = [el<HTMLSelectElement>('desde'), el<HTMLSelectElement>('hasta')]
  for (const [lista, clave, otra] of [[anioDesde, 'anioDesde', 'anioHasta'], [anioHasta, 'anioHasta', 'anioDesde']] as const)
    lista.addEventListener('change', () => {
      elegido[clave] = Number(lista.value)
      // «Desde 2015 hasta 2009» no encontraría nada: el otro se quita.
      if (elegido.anioDesde && elegido.anioHasta && elegido.anioDesde > elegido.anioHasta) elegido[otra] = 0
      acomodar()
    })
  const [menor, mayor] = [el<HTMLInputElement>('menor'), el<HTMLInputElement>('mayor')]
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
    clearTimeout(despedida)
    const quedan = pintar()
    const cambio = () => {
      const enFila = enOrden(carros, orden).map((c) => tarjetas.get(c.id)!)
      for (const [id, t] of tarjetas) {
        if (carros.some((c) => c.id === id)) continue
        t.remove()
        tarjetas.delete(id)
      }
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

  let despedida = 0
  let dibujada = false
  function mostrar(nuevos: Carro[]) {
    const seVendio = nuevos.some((c) => c.vendido && carros.some((x) => x.id === c.id && !x.vendido))
    carros = nuevos
    filtro.hidden = !carros.length
    el('lema').textContent = carros.length ? lema : 'Todavía no hay carros publicados. Escríbenos y te decimos qué viene en camino.'
    el('lema').hidden = carros.length > 0 && !carros.some((c) => c.vendido)
    const enFila = carros.map(ponerTarjeta)
    ponerFiltros()
    if (!dibujada) {
      dibujada = true
      patio.prepend(...enFila)
      for (const t of enFila) t.classList.add('sube')
      pintar()
      escalonar(enFila)
    } else if (seVendio && !document.hidden) despedida = window.setTimeout(acomodar, DESPEDIDA)
    else void acomodar()
  }
  function bajar() {
    // Se baja a la lista cuando ya tiene los que son: si no, se vería el cambio a medio camino.
    void acomodar()
    // En el celular los filtros ocupan media pantalla: se baja hasta donde dice cuántos quedaron.
    const destino = innerWidth > 820 ? el('carros') : el('cuantos').parentElement!
    destino.scrollIntoView({ behavior: calma.matches ? 'instant' : 'smooth' })
  }
  return {
    mostrar,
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
