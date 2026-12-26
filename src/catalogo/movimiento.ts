/** Lo que cambia al bajar por la página. La posición se persigue con un poco de retraso: por eso se siente suave. */

export const calma = matchMedia('(prefers-reduced-motion: reduce)')

export const limitar = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
/** Pasa de 0 a 1 entre a y b, sin esquinas. */
export function suave(a: number, b: number, x: number) {
  const t = limitar((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Dónde empieza un elemento, contando desde arriba de la página. */
export function lugarDe(e: HTMLElement) {
  let y = 0
  for (let n: Element | null = e; n instanceof HTMLElement; n = n.offsetParent) y += n.offsetTop
  return y
}

interface Tarea {
  /** Se llama al abrir y cuando cambia el tamaño de la pantalla */
  medir?: (alto: number) => void
  pintar: (y: number, alto: number) => void
}
const tareas: Tarea[] = []
let alto = innerHeight
let y = scrollY
let corre = false

function cuadro() {
  const destino = scrollY
  const falta = destino - y
  // Un salto grande (el menú, volver de un carro) no se persigue: se llega de una vez.
  y = calma.matches || Math.abs(falta) > alto * 2.5 ? destino : y + falta * 0.16
  if (Math.abs(destino - y) < 0.4) y = destino
  for (const t of tareas) t.pintar(y, alto)
  if (y !== destino) requestAnimationFrame(cuadro)
  else corre = false
}

export function mover() {
  if (corre) return
  corre = true
  requestAnimationFrame(cuadro)
}

export function medir() {
  alto = innerHeight
  for (const t of tareas) t.medir?.(alto)
  mover()
}

/** Hace un cambio sin que se mueva lo que se está viendo, aunque arriba aparezca o se quite una parte entera. */
export function enSuLugar(cambio: () => void) {
  const partes = [...document.querySelectorAll<HTMLElement>('main > section, .pie')]
  const ancla = partes.find((p) => p.getBoundingClientRect().bottom > innerHeight / 2)
  const antes = ancla?.getBoundingClientRect().top ?? 0
  cambio()
  // Si la parte que se veía es la que se quitó, queda a la vista la que sigue.
  const queda = partes.slice(partes.indexOf(ancla!)).find((p) => p.offsetHeight > 0)
  if (queda) scrollBy({ top: queda.getBoundingClientRect().top - (queda === ancla ? antes : 0), behavior: 'instant' })
  y = scrollY
  medir()
}

export function alBajar(tarea: Tarea) {
  tareas.push(tarea)
}

addEventListener('scroll', mover, { passive: true })
addEventListener('resize', medir)
addEventListener('load', medir)
void document.fonts.ready.then(medir)

/** Hace un cambio con transición donde el navegador sabe hacerla; donde no, cambia de una vez. */
export function conTransicion(cambio: () => void): Promise<void> {
  if (!document.startViewTransition || calma.matches) {
    cambio()
    return Promise.resolve()
  }
  const t = document.startViewTransition(cambio)
  // Si llega otra antes de terminar, el navegador corta esta. No es un error.
  t.ready.catch(() => {})
  return t.finished.catch(() => {})
}

/** Los elementos con la clase «sube» entran la primera vez que se ven. */
export function entradas() {
  const elementos = [...document.querySelectorAll<HTMLElement>('.sube:not(.ya)')]
  if (calma.matches || !('IntersectionObserver' in window)) return elementos.forEach((e) => e.classList.add('ya'))
  const vigia = new IntersectionObserver(
    (vistos) => {
      for (const v of vistos) {
        if (!v.isIntersecting) continue
        const e = v.target as HTMLElement
        vigia.unobserve(e)
        // En la lista, cada columna entra un poco después de la anterior.
        if (e.classList.contains('carro')) e.style.setProperty('--d', `${[0, 0.09, 0.18][Math.round((v.boundingClientRect.left / innerWidth) * 3)] ?? 0}s`)
        e.classList.add('ya')
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  elementos.forEach((e) => vigia.observe(e))
}
