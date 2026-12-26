/** Un carro a pantalla completa. Tiene su propia dirección, así que se puede compartir y volver con «atrás». */
import { accesorios, claves, comoEsta, especificaciones, etiquetas, nombre, quetzales } from '../lib/carro.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { icono } from '../lib/iconos.ts'
import { aQuien } from '../lib/mensajes.ts'
import { enlaceDe, idDeRuta, inicio, rutaActual, rutaDe, suelta } from '../lib/rutas.ts'
import { conTransicion } from '../movimiento.ts'
import type { Carro, Predio } from '../tipos.ts'
import { avisar } from './aviso.ts'
import { ponerCarrusel, type Carrusel } from './carrusel.ts'
import { enElMapa } from './encabezado.ts'
import { activarPago, formularioDePago } from './tratos.ts'

export function iniciarFicha() {
  const ficha = el<HTMLDialogElement>('ficha')
  const lupa = el<HTMLDialogElement>('ampliada')
  const titulo = document.title
  let carros: Carro[] = []
  let predio: Predio
  let abierto: string | null = null
  let carrusel: Carrusel | null = null
  /** Se abrió desde esta página: al cerrar se vuelve con «atrás» y al mismo punto. */
  let desdeAqui = false
  let lugar = 0

  const tarjetaDe = (id: string) => todos('.carro').find((t) => t.dataset.id === id)
  /** La foto de la lista que se convierte en la foto grande, si está a la vista. */
  function fotoDe(id: string) {
    const foto = tarjetaDe(id)?.querySelector<HTMLElement>('.foto')
    const caja = foto?.getBoundingClientRect()
    return caja && caja.height > 0 && caja.bottom > 0 && caja.top < innerHeight ? foto! : null
  }

  function llenar(c: Carro) {
    document.body.append(el('aviso')) // Si estaba adentro de la ficha, no se debe borrar con ella.
    const trae = accesorios(c)
    const telefono = aQuien(predio, predio.whatsapp) || predio.whatsapp
    const marcas = etiquetas(c)
    poner(
      ficha,
      html`<div class="barra"><button class="b hueco" type="button" id="cierra">${icono('antes')}<span>Volver<span class="resto"> a los carros</span></span></button>${!suelta && html`<button class="b hueco" type="button" id="comparte">${icono('compartir')}Compartir</button>`}</div>
        <div class="cuerpo${c.vendido && ' vendido'}">
          <div class="vista" id="vista">${!c.fotos.length && html`<div class="foto sin">Fotos en camino</div>`}</div>
          <aside class="hoja" id="hoja">
            ${marcas.length > 0 && html`<p class="marcas">${marcas.map((m) => html`<span class="${m.tono}">${m.texto}</span>`)}</p>`}
            <h2 id="fnombre">${nombre(c)}</h2>
            <p class="precio">${c.vendido ? 'Vendido' : quetzales(c.precio)}</p>
            <dl class="claves">${claves(c).map((d) => html`<div>${icono(d.icono)}<dt>${d.titulo}</dt><dd>${d.valor}</dd></div>`)}</dl>
            ${c.vendido ? html`<button class="b lleno" type="button" id="otros">Ver los que quedan</button>` : html`<form class="pagar" id="fcarro">${formularioDePago(c, predio)}</form>`}
            <div class="tratos">
              ${!c.vendido && telefono && html`<a class="b hueco" href="tel:+${telefono}">${icono('telefono')}Llamar</a>`}
              ${predio.direccion && html`<a class="b hueco" href="${enElMapa(predio)}" target="_blank" rel="noopener">${icono('lugar')}Cómo llegar</a>`}
            </div>
          </aside>
          <div class="partes">
            ${(c.descripcion || c.tiktok) &&
            html`<section><h3>Descripción</h3>${c.descripcion && html`<p>${c.descripcion}</p>`}${c.tiktok && html`<a class="b hueco" href="${c.tiktok}" target="_blank" rel="noopener">${icono('video')}Ver el video en TikTok</a>`}</section>`}
            <section><h3>Cómo está</h3><dl class="esta">${comoEsta(c).map((f) => html`<div><dt>${f.titulo}</dt><dd class="${f.tono ?? ''}">${f.valor}</dd></div>`)}</dl></section>
            <section><h3>Especificaciones</h3><dl class="datos">${especificaciones(c).map((f) => html`<div><dt>${f.titulo}</dt><dd>${f.valor}</dd></div>`)}</dl></section>
            ${trae.length > 0 && html`<section><h3>Accesorios</h3><ul class="fichas">${trae.map((t) => html`<li>${t}</li>`)}</ul></section>`}
          </div>
        </div>
        ${!c.vendido && html`<div class="pegado" id="pegado"><b>${quetzales(c.precio)}</b><a class="b verde">${icono('mensaje')}Preguntar</a></div>`}`,
    )
    el('cierra').addEventListener('click', volver)
    document.getElementById('comparte')?.addEventListener('click', () => void compartir(c))
    document.getElementById('otros')?.addEventListener('click', volver)

    carrusel = null
    if (c.fotos.length) {
      carrusel = ponerCarrusel(el('vista'), c, (i) => {
        poner(lupa, html`<div id="grande"></div><button class="flecha cierra" type="button" aria-label="Cerrar">${icono('cerrar')}</button>`)
        const grande = ponerCarrusel(el('grande'), c)
        lupa.querySelector('.cierra')!.addEventListener('click', () => lupa.close())
        lupa.onclose = () => carrusel?.ir(grande.actual(), true)
        lupa.showModal()
        grande.ir(i, true)
      })
    }
    if (!c.vendido) {
      const pegado = el('pegado')
      const [barra] = todos<HTMLAnchorElement>('a', pegado)
      activarPago(el<HTMLFormElement>('fcarro'), c, predio, [barra])
      // La barra de abajo sobra cuando el botón grande ya está a la vista.
      new IntersectionObserver(([v]) => pegado.classList.toggle('sobra', v.isIntersecting), { root: ficha }).observe(ficha.querySelector('#fcarro .verde')!)
    }
    acomodar()
  }

  /** La hoja del precio se queda fija. Si es más alta que la pantalla, se fija por abajo: el botón de WhatsApp siempre se alcanza. */
  function acomodar() {
    const hoja = document.getElementById('hoja')
    if (hoja) hoja.style.top = `${Math.min(86, innerHeight - hoja.offsetHeight - 24)}px`
  }
  addEventListener('resize', acomodar)

  async function compartir(c: Carro) {
    const url = enlaceDe(c.id)
    const datos = { title: nombre(c), text: `${nombre(c)} en ${quetzales(c.precio)}`, url }
    if (navigator.share && matchMedia('(hover: none)').matches) return void (await navigator.share(datos).catch(() => {}))
    try {
      await navigator.clipboard.writeText(url)
      avisar('Enlace copiado. Pégalo donde lo quieras mandar.')
    } catch {
      avisar(`Copia este enlace: ${url}`)
    }
  }

  async function mostrar(c: Carro) {
    const desde = fotoDe(c.id)
    if (!abierto) lugar = scrollY
    abierto = c.id
    document.title = `${nombre(c)} · ${predio.nombre}`
    llenar(c)
    // Se espera la foto grande un momento: si la transición empieza sin ella, se ve un hueco.
    const foto = ficha.querySelector<HTMLImageElement>('.cuadro img')
    await Promise.race([foto?.decode().catch(() => {}), new Promise((r) => setTimeout(r, 400))])
    if (abierto !== c.id) return
    if (desde) desde.style.viewTransitionName = 'foto'
    const cuadro = ficha.querySelector<HTMLElement>('.cuadro, .foto')!
    await conTransicion(() => {
      if (desde) desde.style.viewTransitionName = ''
      if (!ficha.open) ficha.showModal()
      ficha.scrollTop = 0
      cuadro.style.viewTransitionName = 'foto'
      document.documentElement.style.overflow = 'hidden'
      acomodar()
    })
    cuadro.style.viewTransitionName = ''
  }

  async function quitar() {
    const id = abierto!
    const volverAlLugar = () => (desdeAqui ? scrollTo({ top: lugar, behavior: 'instant' }) : tarjetaDe(id)?.scrollIntoView({ block: 'center', behavior: 'instant' }))
    if (lupa.open) lupa.close()
    volverAlLugar()
    const hasta = fotoDe(id)
    const cuadro = ficha.querySelector<HTMLElement>('.cuadro.esta, .foto')
    abierto = null
    document.title = titulo
    if (hasta && cuadro) cuadro.style.viewTransitionName = 'foto'
    await conTransicion(() => {
      if (cuadro) cuadro.style.viewTransitionName = ''
      document.body.append(el('aviso'))
      ficha.close()
      document.documentElement.style.overflow = ''
      volverAlLugar()
      if (hasta) hasta.style.viewTransitionName = 'foto'
    })
    desdeAqui = false
    if (hasta) hasta.style.viewTransitionName = ''
  }

  /** Pone la página como dice la dirección. */
  function seguirRuta() {
    const id = idDeRuta(rutaActual())
    const c = carros.find((x) => x.id === id)
    if (c && c.id !== abierto) void mostrar(c)
    else if (!c && abierto) void quitar()
    return !id || !!c
  }

  function volver() {
    if (desdeAqui) return history.back()
    history.replaceState(null, '', inicio())
    seguirRuta()
  }

  // Un toque abre el carro aquí mismo; abrirlo en otra pestaña sigue funcionando.
  document.addEventListener('click', (e) => {
    const enlace = (e.target as Element).closest<HTMLAnchorElement>(`a[href^="${rutaDe('')}"]`)
    if (!enlace || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    const c = carros.find((x) => rutaDe(x.id) === enlace.getAttribute('href'))
    if (!c) return
    e.preventDefault()
    history.pushState(null, '', rutaDe(c.id))
    desdeAqui = true
    void mostrar(c)
  })
  ficha.addEventListener('cancel', (e) => {
    if (e.target !== ficha) return
    e.preventDefault()
    volver()
  })
  addEventListener('popstate', seguirRuta)

  /** El carro que alguien está viendo cambió: se pone al día sin moverle la página ni la foto. */
  function ponerAlDia(antes: Carro, c: Carro) {
    const [bajado, foto] = [ficha.scrollTop, carrusel?.actual() ?? 0]
    llenar(c)
    carrusel?.ir(foto, true)
    ficha.scrollTop = bajado
    if (c.vendido && !antes.vendido) avisar('Este carro se acaba de vender.')
  }

  return (nuevos: Carro[], nuevo: Predio) => {
    const [antes, primera] = [carros.find((c) => c.id === abierto), !predio]
    const igual = JSON.stringify(predio) === JSON.stringify(nuevo)
    carros = nuevos
    predio = nuevo
    const ahora = carros.find((c) => c.id === abierto)
    if (primera) {
      if (seguirRuta()) return
      history.replaceState(null, '', inicio())
      el('carros').scrollIntoView({ behavior: 'instant' })
      avisar('Ese carro ya no está en el catálogo. Estos son los que hay.')
    } else if (antes && !ahora) {
      volver()
      avisar('Ese carro ya no está en el catálogo.')
    } else if (antes && ahora && !(igual && JSON.stringify(antes) === JSON.stringify(ahora))) ponerAlDia(antes, ahora)
  }
}
