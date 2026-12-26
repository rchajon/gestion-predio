/** Los mensajes que la página deja escritos en WhatsApp. */
import type { Carro, Predio } from '../tipos.ts'
import { enLista, nombre, quetzales } from './carro.ts'

export const PAGOS = ['Efectivo', 'Visacuotas', 'Credicuotas', 'Mi carro', 'Mi moto', 'Oro'] as const
export type Pago = (typeof PAGOS)[number]

/** Visacuotas y Credicuotas son nombres; lo demás va en minúscula a media frase. */
const comoSeDice = (p: Pago) => (p.endsWith('cuotas') ? p : p.toLowerCase())

/** El código le dice al vendedor qué carro es, y con el enlace ve su foto. */
export function paraComprar(carro: Carro | null, pagos: readonly Pago[], enlace: string): string {
  const con = pagos.length ? ` Quiero pagar con ${enLista(pagos.map(comoSeDice))}.` : ''
  return carro
    ? `Hola, me interesa el ${nombre(carro)} de ${quetzales(carro.precio)}, código ${carro.id.toUpperCase()}.${con} ¿Todavía está?${enlace && ` ${enlace}`}`
    : `Hola, busco un carro del predio.${con} ¿Cuáles tienen?`
}

export const COMO_ESTA = {
  Camina: 'camina',
  Inactivo: 'está inactivo',
  Chocado: 'está chocado',
  Fundido: 'está fundido',
  'Caja mala': 'tiene la caja mala',
  Abandonado: 'está abandonado',
}
export type ComoEsta = keyof typeof COMO_ESTA

export function paraVender(cual: string, como: ComoEsta, pide: string): string {
  const carro = cual.trim() ? `un ${cual.trim()}` : 'mi carro'
  return `Hola, quiero vender ${carro} que ${COMO_ESTA[como]}.${pide.trim() ? ` Pido ${pide.trim()}.` : ' ¿Cuánto me dan?'}`
}

export function paraPreguntar(quien: string, que: string): string {
  const saludo = quien.trim() ? `Hola, soy ${quien.trim()}.` : 'Hola.'
  return `${saludo} ${que.trim() || 'Quiero más información.'}`
}

// ------------------------------------------------------------------ Teléfonos

/** Sin número, WhatsApp deja elegir a quién mandarle el mensaje. */
export const enlaceWhatsapp = (telefono: string, mensaje: string) => `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`
/** Con datos de muestra nada le llega al predio: se usa el número de prueba, si hay. */
export const aQuien = (predio: Predio, telefono: string) => (predio.ejemplo ? predio.whatsappPrueba : telefono)
/** 50230801286 → «3080-1286» */
export const fmtTelefono = (t: string) => t.replace(/^502(\d{4})(\d{4})$/, '$1-$2')
