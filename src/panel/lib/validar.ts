/**
 * Validaciones de documentos de Guatemala y datos de contacto.
 * Devuelven el valor normalizado o un mensaje de error para mostrar junto al campo.
 */

export type Resultado = { ok: true; valor: string } | { ok: false; error: string }

const ok = (valor: string): Resultado => ({ ok: true, valor })
const error = (e: string): Resultado => ({ ok: false, error: e })

/** Municipios por departamento (01 Guatemala … 22 Jutiapa). */
const MUNICIPIOS = [17, 8, 16, 16, 14, 14, 19, 8, 24, 21, 9, 30, 33, 21, 8, 17, 14, 5, 11, 11, 7, 17]

/** Dígito verificador del CUI: los 8 primeros dígitos, ponderados de 2 a 9, módulo 11. */
export function verificadorCui(ocho: string) {
  let suma = 0
  for (let i = 0; i < 8; i++) suma += Number(ocho[i]) * (i + 2)
  return suma % 11
}

/** DPI (CUI): 13 dígitos = 8 de correlativo, 1 verificador, 2 de departamento y 2 de municipio. */
export function validarDpi(entrada: string): Resultado {
  const d = entrada.replace(/[\s-]/g, '')
  if (!d) return error('Escribe el número de DPI.')
  if (!/^\d{13}$/.test(d)) return error('El DPI tiene 13 dígitos.')
  const depto = Number(d.slice(9, 11))
  const muni = Number(d.slice(11, 13))
  if (depto < 1 || depto > 22 || muni < 1 || muni > MUNICIPIOS[depto - 1] || verificadorCui(d.slice(0, 8)) !== Number(d[8]))
    return error('Este número de DPI no es válido. Revísalo en el documento.')
  return ok(d)
}

/** Dígito verificador del NIT (módulo 11; 10 se escribe K). */
export function verificadorNit(cuerpo: string) {
  let suma = 0
  for (let i = 0; i < cuerpo.length; i++) suma += Number(cuerpo[cuerpo.length - 1 - i]) * (i + 2)
  const v = (11 - (suma % 11)) % 11
  return v === 10 ? 'K' : String(v)
}

/** NIT con su verificador (p. ej. 1234567-9) o CF si es consumidor final. */
export function validarNit(entrada: string, permitirCf = true): Resultado {
  const n = entrada.replace(/[\s-]/g, '').toUpperCase()
  if (!n) return error(permitirCf ? 'Escribe el NIT o CF si es consumidor final.' : 'Escribe el NIT.')
  if (n === 'CF' || n === 'C/F') return permitirCf ? ok('CF') : error('Escribe el NIT.')
  // Para una persona, la SAT también acepta su CUI como NIT.
  if (n.length === 13 && validarDpi(n).ok) return ok(n)
  if (!/^\d{2,12}[\dK]$/.test(n)) return error('El NIT son números y al final un dígito o K, por ejemplo 1234567-9.')
  if (verificadorNit(n.slice(0, -1)) !== n.slice(-1)) return error('Este NIT no es válido. Revisa el último dígito.')
  return ok(n)
}

/** Teléfono de Guatemala: 8 dígitos (con o sin +502). */
export function validarTelefono(entrada: string): Resultado {
  const t = entrada.replace(/[\s()-]/g, '').replace(/^(\+?502)/, '')
  if (!t) return error('Escribe el teléfono.')
  if (!/^[2-7]\d{7}$/.test(t)) return error('El teléfono tiene 8 dígitos, por ejemplo 5512 3456.')
  return ok(t)
}

/** Teléfono de un cliente: el de Guatemala o, con + y código de país, el de otro lugar. */
export function validarTelefonoCliente(entrada: string): Resultado {
  const t = entrada.replace(/[\s()-]/g, '')
  if (t.startsWith('+') && !t.startsWith('+502'))
    return /^\+\d{8,15}$/.test(t) ? ok(t) : error('Revisa el número: + y código de país, por ejemplo +503 7123 4567.')
  return validarTelefono(t)
}

export function validarPasaporte(entrada: string): Resultado {
  const p = entrada.replace(/[\s-]/g, '').toUpperCase()
  if (!p) return error('Escribe el número de pasaporte.')
  return /^[A-Z0-9]{5,20}$/.test(p) ? ok(p) : error('El pasaporte solo lleva letras y números.')
}

export function validarCorreo(entrada: string): Resultado {
  const c = entrada.trim().toLowerCase()
  if (!c) return ok('')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)) return error('Revisa el correo, por ejemplo nombre@gmail.com.')
  return ok(c)
}

/** VIN: 17 letras y números, sin I, O ni Q (se confunden con 1 y 0). */
export function validarVin(entrada: string): Resultado {
  const v = entrada.replace(/[\s-]/g, '').toUpperCase()
  if (!v) return ok('')
  if (v.length !== 17) return error(`El VIN tiene 17 caracteres; escribiste ${v.length}.`)
  if (/[IOQ]/.test(v)) return error('El VIN no lleva las letras I, O ni Q. Revisa si es 1 o 0.')
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return error('El VIN solo lleva letras y números.')
  return ok(v)
}

/** Enlace de un video de TikTok, sin lo que la aplicación le agrega para saber quién lo compartió. */
export function validarVideo(entrada: string): Resultado {
  const t = entrada.trim()
  if (!t) return ok('')
  const url = URL.parse(/^https?:\/\//i.test(t) ? t : `https://${t}`)
  if (!url || !/(^|\.)tiktok\.com$/.test(url.hostname) || url.pathname.length < 3) return error('Pega el enlace que da TikTok en «Compartir».')
  return ok(`https://${url.hostname}${url.pathname.replace(/\/$/, '')}`)
}

export type Red = 'facebook' | 'instagram' | 'youtube'

/** Qué parte de la dirección es la cuenta. El enlace de una sola publicación no sirve: lleva a un video, no al predio. */
const CUENTAS: Record<Red, { nombre: string; sitios: string[]; cuenta: RegExp }> = {
  facebook: { nombre: 'Facebook', sitios: ['facebook.com', 'fb.com'], cuenta: /^\/(?!(?:watch|reel|events|groups|marketplace|login|share\/[a-z])\/)(?:(?:share|people|pages|p)\/\S+|[\w.-]+(?=\/|$))/ },
  instagram: { nombre: 'Instagram', sitios: ['instagram.com'], cuenta: /^\/(?!(?:p|tv|reels?|stories|explore|accounts)\/)[\w.]+(?=\/|$)/ },
  youtube: { nombre: 'YouTube', sitios: ['youtube.com'], cuenta: /^\/(?:@[\w.-]+|(?:channel|c|user)\/[\w.-]+)/ },
}

/** La cuenta del predio en una red: el enlace que da la aplicación o solo su nombre. Se guarda la dirección completa. */
export function validarRed(red: Red, entrada: string): Resultado {
  const t = entrada.trim()
  if (!t) return ok('')
  const { nombre, sitios, cuenta } = CUENTAS[red]
  const solo = /^@?([\w.-]{2,60})$/.exec(t)?.[1]
  const enlace = solo && !solo.endsWith('.com') ? `${sitios[0]}/${red === 'youtube' ? '@' : ''}${solo}` : t.replace(/^https?:\/\//i, '')
  const url = URL.parse(`https://${enlace}`)
  const camino = url && sitios.includes(url.hostname.replace(/^(www|m|web|[a-z]{2}-[a-z]{2})\./, '')) ? cuenta.exec(url.pathname)?.[0].replace(/\/$/, '') : undefined
  // Una página de Facebook sin nombre propio se reconoce solo por su número.
  const numero = camino === '/profile.php' && /^\d+$/.exec(url!.searchParams.get('id') ?? '')?.[0]
  if (!camino || (camino === '/profile.php' && !numero)) return error(`Pega el enlace de la cuenta de ${nombre}, no el de una publicación.`)
  return ok(`https://www.${sitios[0]}${camino}${numero ? `?id=${numero}` : ''}`)
}

/** El punto del predio en el mapa, como lo da «Compartir» en Google Maps o en Waze. */
export function validarMapa(entrada: string): Resultado {
  const t = entrada.trim()
  if (!t) return ok('')
  const url = URL.parse(/^https?:\/\//i.test(t) ? t : `https://${t}`)
  const maps = url && (/^maps\.(app\.goo\.gl|google\.[a-z.]+)$/.test(url.hostname) || (/^(www\.)?google\.[a-z.]+$|^goo\.gl$/.test(url.hostname) && url.pathname.startsWith('/maps')))
  if (!url || !(maps || /^(www\.|ul\.)?waze\.com$/.test(url.hostname)) || url.pathname.length < 2) return error('Pega el enlace que da Google Maps o Waze en «Compartir».')
  return ok(url.href.replace(/^http:/, 'https:'))
}

/** Los números cortos de la ficha y hasta dónde llegan. Son los mismos límites de la base. */
export const NUMEROS = { cilindros: 16, puertas: 9, asientos: 60 } as const
export type Numero = keyof typeof NUMEROS

/** null si no se sabe; undefined si lo que se escribió no puede ser. */
export function leerNumero(campo: Numero, entrada: unknown): number | null | undefined {
  if (entrada === null || entrada === undefined || entrada === '') return null
  const n = Number(entrada)
  return Number.isInteger(n) && n >= 1 && n <= NUMEROS[campo] ? n : undefined
}

// ------------------------------------------------------------------ Cliente completo

export interface DatosCliente {
  tipoDoc: 'dpi' | 'pasaporte' | 'empresa'
  nombres: string
  apellidos: string
  documento: string
  nit: string
  telefono: string
  correo: string
  direccion: string
}

/** Las reglas de un cliente. Las usan el formulario y el servidor: no pueden ser distintas. */
export function validarCliente(d: DatosCliente): { errores: Record<string, string>; datos: DatosCliente } {
  const errores: Record<string, string> = {}
  const leer = (campo: string, r: Resultado) => {
    if (r.ok) return r.valor
    errores[campo] = r.error
    return ''
  }
  const limpio = (t: string) => t.trim().replace(/\s+/g, ' ')
  const empresa = d.tipoDoc === 'empresa'
  if (!['dpi', 'pasaporte', 'empresa'].includes(d.tipoDoc)) errores.tipoDoc = 'Elige el tipo de cliente.'
  if (!limpio(d.nombres)) errores.nombres = empresa ? 'Escribe el nombre de la empresa.' : 'Escribe los nombres.'
  if (!empresa && !limpio(d.apellidos)) errores.apellidos = 'Escribe los apellidos.'
  return {
    errores,
    datos: {
      tipoDoc: d.tipoDoc,
      nombres: limpio(d.nombres),
      apellidos: empresa ? '' : limpio(d.apellidos),
      documento: empresa ? '' : leer('documento', d.tipoDoc === 'pasaporte' ? validarPasaporte(d.documento) : validarDpi(d.documento)),
      nit: leer('nit', validarNit(d.nit, !empresa)),
      telefono: leer('telefono', validarTelefonoCliente(d.telefono)),
      correo: leer('correo', validarCorreo(d.correo)),
      direccion: limpio(d.direccion),
    },
  }
}

// ------------------------------------------------------------------ Formato para mostrar

/** 2546 78901 0101 */
export const fmtDpi = (d: string) => (d.length === 13 ? `${d.slice(0, 4)} ${d.slice(4, 9)} ${d.slice(9)}` : d)

/** 1234567-9 */
export const fmtNit = (n: string) => (n === 'CF' || !n ? n : n.length === 13 ? fmtDpi(n) : `${n.slice(0, -1)}-${n.slice(-1)}`)

/** DPI 2546 78901 0101, Pasaporte A1234567 o NIT 1234567-9 */
export const fmtDocumento = (c: { tipoDoc: string; documento: string; nit: string }) =>
  c.tipoDoc === 'empresa' ? `NIT ${fmtNit(c.nit)}` : c.tipoDoc === 'pasaporte' ? `Pasaporte ${c.documento}` : `DPI ${fmtDpi(c.documento)}`

/** Para llamar o escribir por WhatsApp: con código de país. */
export const telefonoCompleto = (t: string) => (t.startsWith('+') ? t : `+502${t}`)

/** 5512 3456 */
export const fmtTelefono = (t: string) => (t.length === 8 ? `${t.slice(0, 4)} ${t.slice(4)}` : t)
