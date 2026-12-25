import { useEffect, useState } from 'react'
import type { Carro, Predio } from '../tipos'

interface Publicado {
  predio: Predio
  carros: Carro[]
}

export type Estado = { origen: 'cargando' | 'error'; predio: null; carros: Carro[] } | { origen: 'actual' | 'guardado'; predio: Predio; carros: Carro[] }

const CLAVE = 'catalogo.v2'

function leerGuardado(): Publicado | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Publicado | null
  } catch {
    return null
  }
}

/** Baja lo que publicó el predio. Sin internet, muestra la última copia que vio este teléfono. */
export function usePublicado(): Estado {
  const [estado, setEstado] = useState<Estado>({ origen: 'cargando', predio: null, carros: [] })

  useEffect(() => {
    const cancelar = new AbortController()
    fetch('/api/catalogo', { signal: cancelar.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<Publicado>
      })
      .then((datos) => {
        setEstado({ origen: 'actual', ...datos })
        try {
          localStorage.setItem(CLAVE, JSON.stringify(datos))
        } catch {
          // Modo privado o sin espacio: el catálogo funciona igual sin la copia.
        }
      })
      .catch(() => {
        if (cancelar.signal.aborted) return
        const copia = leerGuardado()
        setEstado(copia ? { origen: 'guardado', ...copia } : { origen: 'error', predio: null, carros: [] })
      })
    return () => cancelar.abort()
  }, [])

  return estado
}
