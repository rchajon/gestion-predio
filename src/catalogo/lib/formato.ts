import type { Tipo } from '../tipos'

const entero = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** 189900 → "Q189,900" */
export const fmtPrecio = (n: number) => `Q${entero.format(Math.round(n))}`

/** 84000 → "84,000 km" */
export const fmtKm = (n: number) => `${entero.format(n)} km`

/** 1 → "1 carro", 14 → "14 carros" */
export const contarCarros = (n: number) => `${n} ${n === 1 ? 'carro' : 'carros'}`

/** Minúsculas, sin acentos y con un solo espacio: «Mecánica » encuentra «mecanica». */
export const normalizar = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/** Como los busca la gente en Guatemala. */
export const TIPOS: { valor: Tipo; etiqueta: string }[] = [
  { valor: 'Sedán', etiqueta: 'Sedán' },
  { valor: 'Hatchback', etiqueta: 'Hatchback' },
  { valor: 'SUV', etiqueta: 'Camioneta' },
  { valor: 'Pickup', etiqueta: 'Pickup' },
  { valor: 'Microbús', etiqueta: 'Microbús' },
]
