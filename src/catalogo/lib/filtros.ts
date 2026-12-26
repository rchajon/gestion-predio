/** Qué carros quedan en la lista y en qué orden. */
import type { Carro } from '../tipos.ts'
import { accesorios, ESTADOS, type Estado } from './carro.ts'

/** Vacío o cero: sin ese filtro. */
export interface Filtros {
  texto: string
  estado: Estado
  marca: string
  tipo: string
  caja: string
  combustible: string
  anioDesde: number
  anioHasta: number
  precioDesde: number
  precioHasta: number
}
export const SIN_FILTROS: Filtros = { texto: '', estado: 'todos', marca: '', tipo: '', caja: '', combustible: '', anioDesde: 0, anioHasta: 0, precioDesde: 0, precioHasta: 0 }

/** Un rango cuenta como un solo filtro. */
export const cuantosFiltros = (f: Filtros) =>
  [f.texto, f.estado !== 'todos', f.marca, f.tipo, f.caja, f.combustible, f.anioDesde || f.anioHasta, f.precioDesde || f.precioHasta].filter(Boolean).length

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** Todo lo que alguien podría escribir para encontrarlo. «CR-V» también se encuentra como «crv». */
function loQueDice(c: Carro) {
  const texto = plano([c.marca, c.modelo, c.version, c.anio, c.tipo, c.color, c.motor, c.caja, c.combustible, c.cuatroPorCuatro ? '4x4' : '', c.id, ...accesorios(c)].join(' '))
  return `${texto} ${texto.replace(/-/g, '')}`
}

/** Cada palabra tiene que aparecer. «Automático» encuentra lo que dice «automática». */
export function coincide(c: Carro, texto: string): boolean {
  const dice = loQueDice(c)
  return plano(texto)
    .split(/\s+/)
    .filter(Boolean)
    .every((p) => dice.includes(/^[a-z]{5,}[oa]$/.test(p) ? p.slice(0, -1) : p))
}

/** Un vendido ya no enseña su precio: al filtrar por precio no aparece. Así la cuenta es la misma que la de «¿Con cuánto cuentas?». */
export const pasa = (c: Carro, f: Filtros): boolean =>
  !(c.vendido && (f.precioDesde || f.precioHasta)) &&
  ESTADOS.find((e) => e.valor === f.estado)!.cumple(c) &&
  (!f.marca || c.marca === f.marca) &&
  (!f.tipo || c.tipo === f.tipo) &&
  (!f.caja || c.caja === f.caja) &&
  (!f.combustible || c.combustible === f.combustible) &&
  c.anio >= f.anioDesde &&
  (!f.anioHasta || c.anio <= f.anioHasta) &&
  c.precio >= f.precioDesde &&
  (!f.precioHasta || c.precio <= f.precioHasta) &&
  (!f.texto || coincide(c, f.texto))

export const ORDENES = [
  { valor: 'recientes', etiqueta: 'Más recientes', antes: () => 0 },
  { valor: 'barato', etiqueta: 'Precio, de menor a mayor', antes: (a: Carro, b: Carro) => a.precio - b.precio },
  { valor: 'caro', etiqueta: 'Precio, de mayor a menor', antes: (a: Carro, b: Carro) => b.precio - a.precio },
  { valor: 'nuevo', etiqueta: 'Año, del más nuevo', antes: (a: Carro, b: Carro) => b.anio - a.anio },
] as const
export type Orden = (typeof ORDENES)[number]['valor']

/** Los vendidos siguen a la vista unos días, porque enseñan que el predio vende, pero siempre van al final. */
export const enOrden = (carros: Carro[], orden: Orden = 'recientes') => {
  const { antes } = ORDENES.find((o) => o.valor === orden)!
  return [...carros].sort((a, b) => Number(a.vendido) - Number(b.vendido) || antes(a, b))
}

/** Paradas del control de precio. Se reparten entre los carros que hay, para que cada una cambie algo. */
export function escala(precios: number[]): number[] {
  const orden = [...new Set(precios)].sort((a, b) => a - b)
  if (!orden.length) return []
  const n = Math.min(8, orden.length)
  const paso = (p: number) => (p < 20_000 ? 1_000 : p < 60_000 ? 2_000 : 10_000)
  const abajo = Math.floor(orden[0] / paso(orden[0])) * paso(orden[0])
  const arriba = Array.from({ length: n }, (_, i) => orden[Math.round(((i + 1) / n) * orden.length) - 1]).map((p) => Math.ceil(p / paso(p)) * paso(p))
  return [...new Set([abajo, ...arriba])]
}
