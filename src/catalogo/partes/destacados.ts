/** Los carros que el dueño quiere enseñar grandes, uno por pantalla. */
import { quetzales, sinAnio } from '../lib/carro.ts'
import { el, html, poner, todos } from '../lib/html.ts'
import { rutaDe } from '../lib/rutas.ts'
import { alBajar, limitar, lugarDe } from '../movimiento.ts'
import type { Carro } from '../tipos.ts'
import { imagen } from './foto.ts'

export function iniciarDestacados() {
  const seccion = el('filas')
  let filas: HTMLElement[] = []
  let desde = 0
  let mide = 0
  alBajar({
    medir() {
      desde = lugarDe(seccion)
      mide = filas[0]?.offsetHeight ?? 0
    },
    pintar(y, alto) {
      filas.forEach((fila, i) => {
        const t = (y - desde - i * mide) / alto
        if (t > -1.1 && t < 1.1) fila.style.setProperty('--p', limitar(0.5 + t * 0.5).toFixed(3))
      })
    },
  })

  return (carros: Carro[]) => {
    seccion.hidden = !carros.length
    poner(
      seccion,
      html`${carros.map((c) => {
        // Si la segunda foto también es de anochecer, se enseña esa: la portada ya sale en la lista.
        const foto = c.fotos[1]?.noche ? c.fotos[1] : c.fotos[0]
        return html`<article class="fila">
          <div class="lamina">${imagen(c, foto, '(max-width: 820px) 100vw, 68vw')}</div>
          <div class="rotulo">
            <h2>${sinAnio(c)}</h2>
            <p class="precio">${quetzales(c.precio)}</p>
            <p>${[`${c.anio}.`, c.descripcion].join(' ')}</p>
            <a class="b hueco" href="${rutaDe(c.id)}">Ver este carro</a>
          </div>
        </article>`
      })}`,
    )
    filas = todos('.fila', seccion)
  }
}
