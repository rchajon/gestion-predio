import { elegirDestacados } from './lib/carro.ts'
import { enOrden } from './lib/filtros.ts'
import { el } from './lib/html.ts'
import { entradas, medir } from './movimiento.ts'
import { iniciarAlcance } from './partes/alcance.ts'
import { iniciarContacto } from './partes/contacto.ts'
import { iniciarDestacados } from './partes/destacados.ts'
import { iniciarBuscador, iniciarFranja, iniciarMenu } from './partes/encabezado.ts'
import { iniciarFicha } from './partes/ficha.ts'
import { iniciarGiro } from './partes/giro.ts'
import { iniciarLista } from './partes/lista.ts'
import { iniciarPortada } from './partes/portada.ts'
import { iniciarTratos } from './partes/tratos.ts'
import type { Publicado } from './tipos.ts'

/** El servidor deja los carros adentro de la página (servidor/catalogo.ts). Si no están, se piden. */
async function cargar(): Promise<Publicado | null> {
  const puesto = document.getElementById('publicado')?.textContent
  if (puesto) return JSON.parse(puesto) as Publicado
  try {
    const r = await fetch('/api/catalogo')
    return r.ok ? ((await r.json()) as Publicado) : null
  } catch {
    return null
  }
}

iniciarMenu()
iniciarPortada()

const publicado = await cargar()
if (publicado) {
  const { predio } = publicado
  const carros = enOrden(publicado.carros)
  const conVuelta = carros.find((c) => c.vuelta && !c.vendido)
  iniciarFranja(predio)
  if (conVuelta) iniciarGiro(conVuelta)
  iniciarDestacados(elegirDestacados(carros, conVuelta))
  const lista = iniciarLista(carros)
  iniciarBuscador(carros, lista.buscar)
  iniciarAlcance(carros, lista.hasta)
  iniciarTratos(predio)
  iniciarContacto(predio)
  iniciarFicha(carros, predio)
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
