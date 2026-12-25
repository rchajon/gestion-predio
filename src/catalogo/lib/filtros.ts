import type { Caja, Carro, Tipo } from '../tipos'
import { normalizar, TIPOS } from './formato'

export type Orden = 'recientes' | 'precio-asc' | 'precio-desc' | 'anio' | 'km'

export interface Filtros {
  texto: string
  tipo: Tipo | ''
  marca: string
  caja: Caja | ''
  /** null: sin límite */
  precioMaximo: number | null
  orden: Orden
}

export const SIN_FILTROS: Filtros = { texto: '', tipo: '', marca: '', caja: '', precioMaximo: null, orden: 'recientes' }

const COMPARAR: Record<Orden, (a: Carro, b: Carro) => number> = {
  recientes: (a, b) => b.desde.localeCompare(a.desde),
  'precio-asc': (a, b) => a.precio - b.precio,
  'precio-desc': (a, b) => b.precio - a.precio,
  anio: (a, b) => b.anio - a.anio,
  km: (a, b) => a.km - b.km,
}

function coincide(c: Carro, texto: string) {
  const tipo = TIPOS.find((t) => t.valor === c.tipo)?.etiqueta
  const datos = normalizar([c.marca, c.modelo, c.anio, c.color, c.motor, c.combustible, tipo, c.id].join(' '))
  return normalizar(texto)
    .split(' ')
    .every((palabra) => datos.includes(palabra))
}

/** Los vendidos siguen a la vista unos días, porque muestran que el predio vende, pero siempre van al final. */
export const filtrar = (carros: Carro[], f: Filtros) =>
  carros
    .filter(
      (c) =>
        (!f.tipo || c.tipo === f.tipo) &&
        (!f.marca || c.marca === f.marca) &&
        (!f.caja || c.caja === f.caja) &&
        (f.precioMaximo === null || c.precio <= f.precioMaximo) &&
        coincide(c, f.texto),
    )
    .sort((a, b) => Number(a.vendido) - Number(b.vendido) || COMPARAR[f.orden](a, b))

export const hayFiltros = (f: Filtros) => Boolean(f.texto || f.tipo || f.marca || f.caja || f.precioMaximo !== null)

export const marcasDe = (carros: Carro[]) => [...new Set(carros.map((c) => c.marca))].sort((a, b) => a.localeCompare(b, 'es'))

/** Redondea a los siguientes Q10,000 para que el control termine en un número limpio. */
export const topeDePrecio = (carros: Carro[]) => Math.ceil(Math.max(0, ...carros.map((c) => c.precio)) / 10_000) * 10_000
