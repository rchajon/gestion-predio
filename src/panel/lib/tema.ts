import { useSyncExternalStore } from 'react'
import { limpiarTokens } from '@/components/charts/chart-theme'

/**
 * De noche o de día. El panel abre de noche, como el catálogo; quien lo use al sol lo pasa a claro
 * y se recuerda en ese navegador. La clase `dark` en <html> activa los colores (index.css),
 * y panel/index.html la quita antes de pintar: mantener la misma clave.
 */
export type Tema = 'claro' | 'oscuro'

const CLAVE = 'panel-tema'
const raiz = document.documentElement
const oyentes = new Set<() => void>()

let actual: Tema = raiz.classList.contains('dark') ? 'oscuro' : 'claro'

function aplicar(tema: Tema) {
  if (tema === actual) return
  actual = tema
  raiz.classList.toggle('dark', tema === 'oscuro')
  limpiarTokens() // los gráficos (canvas) leen los colores del tema activo
  oyentes.forEach((o) => o())
}

export function alternarTema() {
  const siguiente: Tema = actual === 'oscuro' ? 'claro' : 'oscuro'
  try {
    localStorage.setItem(CLAVE, siguiente)
  } catch {
    /* sin almacenamiento: el cambio vale solo para esta sesión */
  }
  aplicar(siguiente)
}

// El reporte mensual se imprime siempre en claro, esté el tema que esté.
window.addEventListener('beforeprint', () => raiz.classList.remove('dark'))
window.addEventListener('afterprint', () => raiz.classList.toggle('dark', actual === 'oscuro'))

function suscribir(cb: () => void) {
  oyentes.add(cb)
  return () => oyentes.delete(cb)
}

/** Tema activo; re-renderiza al cambiar. Úsalo también como dependencia de las opciones de gráficos. */
export function useTema(): Tema {
  return useSyncExternalStore(suscribir, () => actual)
}
