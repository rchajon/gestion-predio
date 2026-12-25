import type { Carro } from '../tipos'
import { fmtPrecio } from './formato'

const PREFIJO = '/carro/'

/** Una dirección real y no un #ancla: así WhatsApp puede leer la foto y el precio de ese carro. */
export const rutaDe = (id: string) => PREFIJO + id

export function idDeRuta(ruta: string): string | null {
  const id = ruta.startsWith(PREFIJO) ? ruta.slice(PREFIJO.length).replace(/\/$/, '') : ''
  return id ? decodeURIComponent(id).toLowerCase() : null
}

/** El enlace al final le muestra la foto del carro a quien contesta. */
export const mensajeDe = (c: Carro, sitio: string) =>
  `Hola, me interesa el ${c.marca} ${c.modelo} ${c.anio} de ${fmtPrecio(c.precio)}. ¿Sigue disponible? ${sitio}${rutaDe(c.id)}`

export const enlaceWhatsapp = (telefono: string, mensaje: string) => `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`
