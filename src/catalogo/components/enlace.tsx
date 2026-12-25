import type { ReactNode } from 'react'
import { irA } from '../hooks/ruta'
import { rutaDe } from '../lib/enlaces'

/** Un toque abre la ficha aquí mismo; abrirla en otra pestaña sigue funcionando. */
export function EnlaceCarro({ id, children }: { id: string; children: ReactNode }) {
  return (
    <a
      href={rutaDe(id)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        irA(rutaDe(id))
      }}
    >
      {children}
    </a>
  )
}
