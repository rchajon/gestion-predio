/** Cómo se dice cada carro en la página. */
import { PARTES } from '../../revision.ts'
import type { Carro } from '../tipos.ts'

const entero = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
/** 189900 → «Q189,900» */
export const quetzales = (n: number) => `Q${entero.format(Math.round(n))}`
/** «Toyota Tacoma TRD» */
export const sinAnio = (c: Carro) => [c.marca, c.modelo, c.version].filter(Boolean).join(' ')
export const nombre = (c: Carro) => `${sinAnio(c)} ${c.anio}`

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** «a, b y c» */
export const enLista = (cosas: string[]) => (cosas.length < 2 ? (cosas[0] ?? '') : `${cosas.slice(0, -1).join(', ')} y ${cosas.at(-1)}`)

/** Una camioneta o un pickup son «la»: la RAV4, la Hilux. Los demás, «el». */
const esElla = (c: Carro) => c.tipo === 'SUV' || c.tipo === 'Pickup'
const caja = (c: Carro) => (c.caja === 'Automática' ? 'Automátic' : 'Mecánic') + (esElla(c) ? 'a' : 'o') + (c.cuatroPorCuatro ? ' 4x4' : '')
const inactivo = (c: Carro) => (esElla(c) ? 'Inactiva' : 'Inactivo')
const combustible = (c: Carro) => (c.combustible === 'Gasolina' ? '' : c.combustible.toLowerCase())

/** «Automática 4x4, motor 3.5» */
export const enCorto = (c: Carro) => [caja(c), c.motor && `motor ${c.motor}`, combustible(c)].filter(Boolean).join(', ')

const conDetalle = (c: Carro) => PARTES.filter(({ parte }) => c.revision[parte]?.bien === false)

/** Lo que hay que saber antes de venir, en una línea. */
export const advertencia = (c: Carro) =>
  [c.inactivo && inactivo(c), ...conDetalle(c).map(({ parte, etiqueta }) => (parte === 'carroceria' ? c.revision[parte]!.detalle : `${etiqueta}: ${minuscula(c.revision[parte]!.detalle)}`))]
    .filter(Boolean)
    .join('. ')

export type Estado = 'todos' | 'bueno' | 'detalle' | 'inactivo'
export const ESTADOS: { valor: Estado; etiqueta: string; cumple: (c: Carro) => boolean }[] = [
  { valor: 'todos', etiqueta: 'Todos', cumple: () => true },
  // Solo se dice «a toda prueba» de un carro que se revisó.
  { valor: 'bueno', etiqueta: 'A toda prueba', cumple: (c) => !c.inactivo && !!c.revision.motor?.bien && conDetalle(c).length === 0 },
  { valor: 'detalle', etiqueta: 'Con detalle', cumple: (c) => conDetalle(c).length > 0 },
  { valor: 'inactivo', etiqueta: 'Inactivos', cumple: (c) => c.inactivo },
]
export const aTodaPrueba = ESTADOS[1].cumple

/** En qué estado está, en dos palabras. Va arriba del nombre. */
export function etiquetas(c: Carro): { texto: string; tono: 'bien' | 'ojo' }[] {
  if (c.vendido) return []
  return [
    aTodaPrueba(c) && { texto: 'A toda prueba', tono: 'bien' as const },
    conDetalle(c).length > 0 && { texto: 'Con detalle', tono: 'ojo' as const },
    c.inactivo && { texto: inactivo(c), tono: 'ojo' as const },
    c.soloEfectivo && { texto: 'Solo efectivo', tono: 'ojo' as const },
  ].filter((e) => e !== false)
}

export interface Fila {
  titulo: string
  valor: string
  tono?: 'bien' | 'ojo' | 'falta'
}

/** Parte por parte, más lo que hay que saber antes de cerrar el trato. Lo que no se ha revisado se dice. */
export function comoEsta(c: Carro): Fila[] {
  const filas = PARTES.map(({ parte, etiqueta, bien }): Fila => {
    const r = c.revision[parte]
    return !r ? { titulo: etiqueta, valor: 'Pregunta al escribirnos', tono: 'falta' } : r.bien ? { titulo: etiqueta, valor: bien, tono: 'bien' } : { titulo: etiqueta, valor: r.detalle, tono: 'ojo' }
  })
  if (c.inactivo) filas.push({ titulo: 'Papeles', valor: `${inactivo(c)} en la SAT`, tono: 'ojo' })
  if (c.soloEfectivo) filas.push({ titulo: 'Pago', valor: 'Solo efectivo', tono: 'ojo' })
  return [...filas, { titulo: 'Traspaso', valor: 'Obligatorio' }]
}

const km = (c: Carro) => (c.km === null ? '' : `${entero.format(c.km)} km`)

/** Los cuatro datos que todos preguntan primero. */
export const claves = (c: Carro) =>
  [
    { icono: 'calendario' as const, titulo: 'Año', valor: String(c.anio) },
    { icono: 'tablero' as const, titulo: 'Kilometraje', valor: km(c) },
    { icono: 'motor' as const, titulo: 'Motor', valor: c.motor },
    { icono: 'palanca' as const, titulo: 'Caja', valor: `${c.caja}${c.cuatroPorCuatro ? ' 4x4' : ''}` },
    { icono: 'gasolina' as const, titulo: 'Combustible', valor: c.combustible },
  ]
    .filter((d) => d.valor)
    .slice(0, 4)

/** La ficha completa. Lo que el predio no ha escrito no se enseña vacío. */
export const especificaciones = (c: Carro): Fila[] =>
  [
    { titulo: 'Marca', valor: c.marca },
    { titulo: 'Línea', valor: c.modelo },
    { titulo: 'Versión', valor: c.version },
    { titulo: 'Año', valor: String(c.anio) },
    { titulo: 'Tipo', valor: c.tipo },
    { titulo: 'Color', valor: c.color },
    { titulo: 'Motor', valor: c.motor },
    { titulo: 'Cilindros', valor: c.cilindros ? String(c.cilindros) : '' },
    { titulo: 'Caja', valor: c.caja },
    { titulo: 'Tracción', valor: c.cuatroPorCuatro ? '4x4' : '' },
    { titulo: 'Combustible', valor: c.combustible },
    { titulo: 'Kilometraje', valor: km(c) },
    { titulo: 'Puertas', valor: c.puertas ? String(c.puertas) : '' },
    { titulo: 'Asientos', valor: c.asientos ? String(c.asientos) : '' },
    { titulo: 'Uso', valor: c.uso },
    { titulo: 'Placa', valor: c.placa ?? '' },
    { titulo: 'VIN', valor: c.vin ?? '' },
    { titulo: 'Código', valor: c.id.toUpperCase() },
  ].filter((f) => f.valor)

/** El aire y las bolsas salen de la revisión: si no funcionan, no se anuncian. */
export const accesorios = (c: Carro) => [...new Set([c.revision.aire?.bien && 'Aire acondicionado', c.revision.bolsas?.bien && 'Bolsas de aire', ...c.equipo].filter((t) => typeof t === 'string'))]

/** Los cuatro momentos de la vuelta al carro. El último lleva los botones. */
export function momentos(c: Carro): { titulo: string; texto: string }[] {
  const { carroceria, aire, bolsas } = c.revision
  const trae = [carroceria?.bien && 'sin picaduras', aire?.bien && 'con aire', bolsas?.bien && 'con sus bolsas intactas'].filter((t) => typeof t === 'string')
  const ojo = advertencia(c)
  return [
    { titulo: sinAnio(c), texto: String(c.anio) },
    { titulo: c.motor ? mayuscula(c.motor) : caja(c), texto: `${mayuscula(enLista([combustible(c), c.motor && caja(c).toLowerCase()].filter(Boolean) as string[]) || c.color)}.` },
    ojo
      ? { titulo: 'Lo que hay que saber', texto: `${ojo}.` }
      : { titulo: aTodaPrueba(c) ? 'A toda prueba' : 'Míralo de cerca', texto: trae.length ? `${mayuscula(enLista(trae))}.` : c.descripcion.split(/(?<=\.)\s/)[0] || `Color ${c.color.toLowerCase()}.` },
    { titulo: quetzales(c.precio), texto: '' },
  ]
}

/** Los que están a la venta, del más barato al más caro. Si son muchos, una muestra repartida: el primero y el último siempre están. */
export function enEscalera(carros: Carro[], caben = 24): Carro[] {
  const orden = carros.filter((c) => !c.vendido && c.fotos.length > 0).sort((a, b) => a.precio - b.precio)
  return orden.length <= caben ? orden : Array.from({ length: caben }, (_, i) => orden[Math.round((i * (orden.length - 1)) / (caben - 1))])
}

/** «te alcanza para 6 de los 11 carros» */
export function alcanzaPara(carros: Carro[], precio: number): string {
  const venta = carros.filter((c) => !c.vendido)
  const n = venta.filter((c) => c.precio <= precio).length
  return n === venta.length ? `te alcanza para cualquiera de los ${n}` : `te alcanza para ${n} de los ${venta.length} carros`
}

/** Cuántos se enseñan grandes. */
const CABEN = 4

/** Los que marcó el dueño. Si no marcó ninguno, los más caros con foto de anochecer: así la página nunca queda sin esa parte. */
export function elegirDestacados(carros: Carro[], menos?: Carro): Carro[] {
  const pueden = carros.filter((c) => !c.vendido && c.fotos.length > 0 && c !== menos)
  const marcados = pueden.filter((c) => c.destacado)
  return (marcados.length ? marcados : pueden.filter((c) => c.fotos[0].noche).sort((a, b) => b.precio - a.precio)).slice(0, CABEN)
}
