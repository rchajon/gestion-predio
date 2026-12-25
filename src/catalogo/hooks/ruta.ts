import { useSyncExternalStore } from 'react'

const oyentes = new Set<() => void>()

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  window.addEventListener('popstate', avisar)
  return () => {
    oyentes.delete(avisar)
    window.removeEventListener('popstate', avisar)
  }
}

export const useRuta = () => useSyncExternalStore(suscribir, () => window.location.pathname)

/** Cambia la dirección sin recargar la página. */
export function irA(ruta: string) {
  if (ruta !== window.location.pathname) window.history.pushState(null, '', ruta)
  oyentes.forEach((avisar) => avisar())
}
