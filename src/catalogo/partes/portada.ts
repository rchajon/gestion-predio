import { el } from '../lib/html.ts'
import { alBajar, limitar, lugarDe, suave } from '../movimiento.ts'

/** La pantalla parada, o la de un celular: cambia la escena de la portada. */
export const parada = matchMedia('(max-width: 820px), (max-aspect-ratio: 1/1)')

/** Dónde están los faros de los carros en cada escena, en porcentaje. */
const FAROS = {
  ancha: [[39.8, 41.5], [59.9, 41.6], [13.2, 32.3], [74.9, 41.2]],
  parada: [[11.5, 59], [88.5, 59.4]],
}

export function iniciarPortada() {
  const escena = el('escena')
  const faros = el('faros')
  const encender = () => {
    faros.replaceChildren(
      ...FAROS[parada.matches ? 'parada' : 'ancha'].map(([x, y]) => {
        const faro = document.createElement('i')
        faro.className = 'faro'
        faro.style.left = `${x}%`
        faro.style.top = `${y}%`
        return faro
      }),
    )
  }
  encender()
  parada.addEventListener('change', encender)

  let desde = 0
  let mide = 0
  alBajar({
    medir() {
      desde = lugarDe(escena)
      mide = escena.offsetHeight
    },
    pintar(y, alto) {
      el('cab').classList.toggle('baja', y > alto * 0.5)
      if (y > desde + mide + alto) return
      const p = limitar(y / (desde + mide * 0.5))
      escena.style.setProperty('--luz', suave(0.02, 0.5, p).toFixed(3))
      document.documentElement.style.setProperty('--ocaso', (suave(0.15, 1, p) * 0.86).toFixed(3))
    },
  })
}
