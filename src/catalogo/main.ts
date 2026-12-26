import { escuchar } from '../enlace.ts'
import { elegirDestacados } from './lib/carro.ts'
import { enOrden } from './lib/filtros.ts'
import { el } from './lib/html.ts'
import { suelta } from './lib/rutas.ts'
import { enSuLugar, entradas, medir } from './movimiento.ts'
import { iniciarAlcance } from './partes/alcance.ts'
import { iniciarContacto } from './partes/contacto.ts'
import { iniciarDestacados } from './partes/destacados.ts'
import { iniciarBuscador, iniciarMenu, pintarFranja } from './partes/encabezado.ts'
import { iniciarFicha } from './partes/ficha.ts'
import { iniciarGiro } from './partes/giro.ts'
import { iniciarLista } from './partes/lista.ts'
import { iniciarPortada } from './partes/portada.ts'
import { iniciarTratos } from './partes/tratos.ts'
import type { Publicado } from './tipos.ts'

async function pedir(): Promise<Publicado | null> {
  try {
    const r = await fetch('/api/catalogo')
    return r.ok ? ((await r.json()) as Publicado) : null
  } catch {
    return null
  }
}

/** El servidor deja los carros adentro de la página (servidor/catalogo.ts). Si no están, se piden. */
async function cargar(): Promise<Publicado | null> {
  const puesto = document.getElementById('publicado')?.textContent
  return puesto ? (JSON.parse(puesto) as Publicado) : pedir()
}

/** Dibuja una parte solo si cambió lo que enseña: lo que alguien está viendo no debe parpadear. */
function siCambia<T>(dibujar: (datos: T) => void) {
  let antes: string | undefined
  return (datos: T) => {
    const ahora = JSON.stringify(datos)
    if (ahora !== antes) dibujar(datos)
    antes = ahora
  }
}

iniciarMenu()
iniciarPortada()

const publicado = await cargar()
if (publicado) {
  const lista = iniciarLista()
  const franja = siCambia(pintarFranja)
  const giro = siCambia(iniciarGiro())
  const destacados = siCambia(iniciarDestacados())
  const alcance = siCambia(iniciarAlcance(lista.hasta))
  const buscador = iniciarBuscador(lista.buscar)
  const tratos = siCambia(iniciarTratos())
  const contacto = siCambia(iniciarContacto())
  const ficha = iniciarFicha()

  const mostrar = ({ predio, carros: todos }: Publicado) => {
    const carros = enOrden(todos)
    const conVuelta = carros.find((c) => c.vuelta && !c.vendido)
    franja(predio)
    giro(conVuelta)
    destacados(elegirDestacados(carros, conVuelta))
    lista.mostrar(carros)
    buscador(carros)
    alcance(carros)
    tratos(predio)
    contacto(predio)
    ficha(carros, predio)
  }
  mostrar(publicado)

  if (!suelta) {
    let { version } = publicado
    const ponerAlDia = (nuevo: Publicado | null) => {
      if (!nuevo || nuevo.version === version) return
      version = nuevo.version
      enSuLugar(() => mostrar(nuevo))
    }
    escuchar({
      ruta: () => `/api/avisos?version=${version ?? ''}`,
      alLlegar: (mensaje) => ponerAlDia(JSON.parse(mensaje) as Publicado),
      alFallar: () => void pedir().then(ponerAlDia),
    })
    // Quien está en el panel puede venir a ver el catálogo en la misma pestaña y regresar sin volver a entrar (src/panel/lib/sesion.ts).
    addEventListener('pagehide', () => {
      if (sessionStorage.getItem('panel')) sessionStorage.setItem('panel', String(Date.now()))
    })
  }
} else {
  el('filas').hidden = true
  el('filtro').hidden = true
  el('pagar').hidden = true
  el('vender').hidden = true
  el('contacto').hidden = true
  el('busca').hidden = true
  el('lema').textContent = 'No se pudieron cargar los carros. Revisa tu internet y vuelve a abrir la página.'
}
entradas()
medir()
