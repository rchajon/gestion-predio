/**
 * La dirección de cada carro. En el sitio es /carro/v-00012, una dirección real y no un #ancla: así WhatsApp puede leer la foto y el precio de ese carro.
 * En una copia suelta de la página, que se abre sin servidor (npm run suelta), sí es un ancla.
 */
export const suelta = typeof document !== 'undefined' && 'suelta' in document.documentElement.dataset

const PREFIJO = suelta ? '#' : '/carro/'
export const rutaDe = (id: string) => PREFIJO + id
export const rutaActual = () => (suelta ? location.hash : location.pathname)
export const inicio = () => (suelta ? location.pathname + location.search : '/')

/** «/carro/v-00012» → «v-00012». Lo que no es la dirección de un carro da null. */
export function idDeRuta(ruta: string): string | null {
  const id = ruta.startsWith(PREFIJO) ? ruta.slice(PREFIJO.length).replace(/\/$/, '') : ''
  if (!id || (suelta && !/^v-\d+$/i.test(id))) return null
  return decodeURIComponent(id).toLowerCase()
}

/** La dirección completa, para mandarla. Una copia suelta no tiene una que sirva afuera. */
export const enlaceDe = (id: string) => (suelta ? '' : location.origin + rutaDe(id))
