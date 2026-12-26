/**
 * Lee las listas de Excel con las que llega un predio. Lo usan el panel, el servidor y `npm run importar`,
 * así que no depende del navegador ni de Node.
 */
import { CARROCERIAS, COMBUSTIBLES, TRANSMISIONES, type Carroceria, type Combustible, type Modalidad, type Transmision } from '../api/tipos.ts'
import { validarCliente, validarVin, type DatosCliente } from './validar.ts'

/** Las filas tal como están en la hoja, con las vacías: así el número de fila de un error es el que se ve en Excel. */
export type Hoja = string[][]

/** Cuántas filas viajan en una petición. Revisar 200 carros gasta unos 5 de los 10 ms de procesador que da el plan gratis. */
export const FILAS_POR_ENVIO = 200

const normal = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[.:*]/g, '').replace(/\s+/g, ' ').trim()

// ------------------------------------------------------------------ Archivos

/** Un .xlsx es un .zip: se reconoce por sus primeros bytes y no por el nombre. */
export async function leerHoja(datos: Uint8Array<ArrayBuffer>): Promise<Hoja> {
  if (datos[0] === 0x50 && datos[1] === 0x4b) return leerXlsx(datos)
  if (datos[0] === 0xd0 && datos[1] === 0xcf) throw new Error('Ese archivo es del Excel antiguo (.xls) o tiene clave. Ábrelo y guárdalo como Libro de Excel (.xlsx).')
  return leerCsv(datos)
}

/** Excel guarda con coma o punto y coma según el país, y a veces en la codificación vieja de Windows. */
export function leerCsv(datos: Uint8Array): Hoja {
  let texto: string
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(datos)
  } catch {
    texto = new TextDecoder('windows-1252').decode(datos)
  }
  const primera = texto.slice(0, texto.search(/[\r\n]|$/))
  const separador = [';', '\t', ','].sort((a, b) => primera.split(b).length - primera.split(a).length)[0]
  const filas: Hoja = [[]]
  let celda = ''
  let entreComillas = false
  const cerrar = () => {
    filas.at(-1)!.push(celda.trim())
    celda = ''
  }
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (entreComillas) {
      if (c !== '"') celda += c
      else if (texto[i + 1] === '"') celda += texto[++i]
      else entreComillas = false
    } else if (c === '"') entreComillas = true
    else if (c === separador) cerrar()
    else if (c === '\n') {
      cerrar()
      filas.push([])
    } else if (c !== '\r') celda += c
  }
  cerrar()
  return filas
}

const DANADO = 'No se pudo leer el archivo. Ábrelo en Excel, guárdalo como CSV y sube ese.'
/** Ninguna lista de un predio se acerca a esto. Evita que un archivo hecho para dañar llene la memoria. */
const MAXIMO_XML = 40 * 1024 * 1024

/** Saca un archivo del .zip. El índice está al final y dice dónde empieza cada uno. */
async function extraer(zip: Uint8Array<ArrayBuffer>): Promise<(nombre: string) => Promise<string | null>> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  let fin = zip.length - 22
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--
  if (fin < 0) throw new Error(DANADO)
  const archivos = new Map<string, { metodo: number; pesa: number; abierto: number; inicio: number }>()
  let p = v.getUint32(fin + 16, true)
  for (let i = v.getUint16(fin + 10, true); i > 0; i--) {
    const largo = v.getUint16(p + 28, true)
    const nombre = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + largo))
    archivos.set(nombre, { metodo: v.getUint16(p + 10, true), pesa: v.getUint32(p + 20, true), abierto: v.getUint32(p + 24, true), inicio: v.getUint32(p + 42, true) })
    p += 46 + largo + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return async (nombre) => {
    const a = archivos.get(nombre)
    if (!a) return null
    if (a.abierto > MAXIMO_XML) throw new Error('La hoja es demasiado grande. Deja solo la lista y vuelve a guardarla.')
    const desde = a.inicio + 30 + v.getUint16(a.inicio + 26, true) + v.getUint16(a.inicio + 28, true)
    const datos = zip.subarray(desde, desde + a.pesa)
    if (a.metodo === 0) return new TextDecoder().decode(datos)
    return new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
  }
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const sinXml = (t: string) =>
  t.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (todo, hex?: string, dec?: string, nombre?: string) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (ENTIDADES[nombre!] ?? todo),
  )
const atributo = (etiqueta: string, nombre: string) => new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`).exec(etiqueta)?.[1]
/** Los trozos de texto de una celda. Uno en negrita y otro normal son dos trozos. Las guías de lectura del japonés (rPh) no cuentan. */
const textoDe = (xml: string) =>
  sinXml([...xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => m[1]).join(''))

/** La primera hoja visible del libro. De una fórmula se toma su último resultado. */
async function leerXlsx(datos: Uint8Array<ArrayBuffer>): Promise<Hoja> {
  let libro: string | null, rutas: string | null, textos: string | null, hoja: string | null
  try {
    const abrir = await extraer(datos)
    libro = await abrir('xl/workbook.xml')
    rutas = await abrir('xl/_rels/workbook.xml.rels')
    if (!libro || !rutas) throw new Error(DANADO)
    const visible = [...libro.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)].map((m) => m[1]).find((s) => !/hidden/i.test(atributo(s, 'state') ?? ''))
    const id = visible && atributo(visible, '(?:\\w+:)?id')
    const relacion = [...rutas.matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)].map((m) => m[1]).find((r) => atributo(r, 'Id') === id)
    const destino = relacion && atributo(relacion, 'Target')
    hoja = destino ? await abrir(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`) : null
    textos = await abrir('xl/sharedStrings.xml')
  } catch (e) {
    throw e instanceof Error && e.message.startsWith('La hoja es') ? e : new Error(DANADO, { cause: e })
  }
  if (!hoja) throw new Error(DANADO)
  // Los Excel viejos de Mac cuentan los días desde 1904: las fechas saldrían cuatro años atrás.
  if (/date1904="(1|true)"/.test(libro)) throw new Error('Este libro usa el sistema de fechas de 1904. Guárdalo como CSV y sube ese.')

  const compartidos = [...(textos ?? '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textoDe(m[1]))
  const filas: Hoja = []
  for (const [, propiedades, contenido] of hoja.matchAll(/<(?:\w+:)?row((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    const numero = Number(atributo(propiedades, 'r') ?? filas.length + 1)
    if (numero > 20_000) break
    while (filas.length < numero) filas.push([])
    const fila = filas[numero - 1]
    for (const [, celda, dentro] of (contenido ?? '').matchAll(/<(?:\w+:)?c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const letras = /^[A-Z]+/.exec(atributo(celda, 'r') ?? '')?.[0]
      const columna = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : fila.length
      if (columna > 200 || !dentro) continue
      const tipo = atributo(celda, 't')
      const valor = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(dentro)?.[1] ?? ''
      const texto = tipo === 's' ? (compartidos[Number(valor)] ?? '') : tipo === 'inlineStr' ? textoDe(dentro) : tipo === 'e' ? '' : tipo === 'str' ? sinXml(valor) : redondo(valor)
      while (fila.length < columna) fila.push('')
      fila[columna] = texto.trim()
    }
  }
  return filas
}

/** Excel guarda 0.1 + 0.2 como 0.30000000000000004. Con dos decimales basta para dinero y kilómetros. */
const redondo = (t: string) => (/[.eE]/.test(t) && Number.isFinite(Number(t)) ? String(Math.round(Number(t) * 100) / 100) : t)

// ------------------------------------------------------------------ Valores

const numero = (t: string) => {
  const limpio = t.replace(/[^\d.,-]/g, '').replace(/^[.,]+/, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.')
  return limpio && Number.isFinite(Number(limpio)) ? Number(limpio) : null
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function fecha(t: string): string | null {
  // En un .xlsx una fecha es la cantidad de días desde el 30 de diciembre de 1899.
  if (/^\d{5}(\.\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30 + Math.floor(Number(t)))).toISOString().slice(0, 10)
  const corta = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t)
  const larga = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t)
  const conMes = /^(\d{1,2})[/ -](?:de )?([a-z]{3})[a-z]*[/ -](?:del? )?(\d{4}|\d{2})$/.exec(normal(t))
  const partes = corta ? [corta[3], corta[2], corta[1]] : larga ? larga.slice(1, 4) : conMes ? [conMes[3], String(MESES.indexOf(conMes[2]) + 1), conMes[1]] : null
  if (!partes) return null
  const [a, m, d] = partes.map(Number)
  const f = new Date(Date.UTC(a < 100 ? 2000 + a : a, m - 1, d))
  return f.getUTCDate() === d && f.getUTCMonth() === m - 1 ? f.toISOString().slice(0, 10) : null
}

const SINONIMOS: Record<string, string> = {
  camioneta: 'SUV', agricola: 'SUV', camionetilla: 'SUV', 'pick up': 'Pickup', 'pick-up': 'Pickup', van: 'Microbús', panel: 'Microbús', bus: 'Microbús',
  automovil: 'Sedán', coupe: 'Deportivo', convertible: 'Deportivo', diesel: 'Diésel', gas: 'Gasolina', manual: 'Mecánica', mecanico: 'Mecánica', estandar: 'Mecánica', automatico: 'Automática', aut: 'Automática', mec: 'Mecánica',
}
/** Arma una sola vez la lista de formas de escribir cada opción: se busca en ella por cada fila. */
function opciones<T extends string>(validas: readonly T[]) {
  const formas = new Map<string, T>(validas.map((v) => [normal(v), v]))
  for (const [forma, valor] of Object.entries(SINONIMOS)) if ((validas as readonly string[]).includes(valor)) formas.set(forma, valor as T)
  return (t: string) => formas.get(normal(t))
}
const tipoDe = opciones(CARROCERIAS)
const combustibleDe = opciones(COMBUSTIBLES)
const cajaDe = opciones(TRANSMISIONES)

// ------------------------------------------------------------------ Columnas

/** Cómo le dicen los predios a cada columna. La primera es la de la plantilla. */
const COLUMNAS_CARRO = {
  marca: ['Marca'],
  modelo: ['Modelo', 'Línea'],
  version: ['Versión', 'Edición'],
  anio: ['Año', 'Year'],
  tipo: ['Tipo', 'Tipo de vehículo', 'Carrocería', 'Clase'],
  placa: ['Placa', 'Placas', 'No placa'],
  color: ['Color'],
  combustible: ['Combustible'],
  caja: ['Caja', 'Transmisión'],
  motor: ['Motor', 'Cilindraje'],
  kilometraje: ['Kilometraje', 'Km', 'Kms', 'Kilómetros', 'Recorrido'],
  vin: ['VIN', 'Chasis', 'No de chasis', 'Número de chasis'],
  modalidad: ['Modalidad'],
  ingreso: ['Fecha de ingreso', 'Ingreso', 'Fecha ingreso', 'Fecha de compra', 'Fecha compra', 'Fecha'],
  compra: ['Precio de compra', 'Precio compra', 'Compra', 'Costo', 'Precio costo'],
  venta: ['Precio de venta', 'Precio venta', 'Venta', 'Precio', 'Precio pedido'],
  descripcion: ['Descripción'],
}
const COLUMNAS_CLIENTE = {
  tipo: ['Tipo'],
  nombres: ['Nombres', 'Nombre'],
  apellidos: ['Apellidos', 'Apellido'],
  documento: ['Documento', 'DPI', 'CUI', 'No de DPI'],
  nit: ['NIT'],
  telefono: ['Teléfono', 'Celular', 'Tel', 'WhatsApp'],
  correo: ['Correo', 'Correo electrónico', 'Email'],
  direccion: ['Dirección'],
}

/** Encuentra los títulos, aunque arriba esté el nombre del predio, y arma una función para leer cada fila por su columna. */
function ubicar<C extends string>(hoja: Hoja, columnas: Record<C, string[]>, clave: NoInfer<C>[], obligatorias: NoInfer<C>[]) {
  const nombres = Object.fromEntries(Object.entries<string[]>(columnas).map(([c, lista]) => [c, lista.map(normal)])) as Record<C, string[]>
  const buscar = (titulos: string[], c: C) => {
    for (const nombre of nombres[c]) if (titulos.includes(nombre)) return titulos.indexOf(nombre)
    return -1
  }
  const candidatas = hoja.slice(0, 15).map((f) => f.map(normal))
  const inicio = candidatas.findIndex((t) => clave.every((c) => buscar(t, c) >= 0))
  const titulos = candidatas[Math.max(0, inicio)] ?? []
  // En la tarjeta de circulación «línea» es Corolla y «modelo» es 2018. Muchos predios lo escriben igual.
  if (titulos.includes('linea') && titulos.includes('modelo') && !titulos.includes('ano')) titulos[titulos.indexOf('modelo')] = 'ano'
  if (titulos.includes('linea') && titulos.includes('modelo')) titulos[titulos.indexOf('modelo')] = ''
  const donde = Object.fromEntries((Object.keys(columnas) as C[]).map((c) => [c, buscar(titulos, c)])) as Record<C, number>
  const faltan = obligatorias.filter((c) => donde[c] < 0).map((c) => columnas[c][0].toLowerCase())
  const filas = hoja.flatMap((fila, i) => (i > inicio && fila.some(Boolean) ? [{ fila: i + 1, celda: (c: C) => fila[donde[c]] ?? '' }] : []))
  return { faltan, filas }
}

/** De qué es la lista, según sus columnas. */
export function tipoDeHoja(hoja: Hoja): 'carros' | 'clientes' | null {
  const titulos = new Set(hoja.slice(0, 15).flatMap((f) => f.map(normal)))
  if (titulos.has('marca')) return 'carros'
  return titulos.has('nombres') || titulos.has('nombre') ? 'clientes' : null
}

// ------------------------------------------------------------------ Carros

export interface CarroDeLista {
  marca: string
  modelo: string
  version: string
  anio: number
  carroceria: Carroceria
  placa: string
  modalidad: Modalidad
  color: string
  combustible: Combustible
  transmision: Transmision
  motor: string
  /** null si la hoja no lo trae */
  kilometraje: number | null
  vin: string
  descripcion: string
  /** aaaa-mm-dd */
  ingreso: string
  compra: number
  /** Sin precio de venta el carro queda en preparación. */
  venta: number | null
}

const hoyGuatemala = () => new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10)

/** Convierte la hoja en carros. Si hay errores no se debe guardar ninguno. */
export function leerCarros(hoja: Hoja, hoy = hoyGuatemala()): { carros: CarroDeLista[]; errores: string[] } {
  const { faltan, filas } = ubicar(hoja, COLUMNAS_CARRO, ['marca'], ['marca', 'modelo', 'anio', 'tipo', 'color', 'ingreso', 'compra'])
  if (faltan.length) return { carros: [], errores: [`Faltan columnas: ${faltan.join(', ')}.`] }

  const errores: string[] = []
  const vistos = new Map<string, number>()
  const carros = filas.map(({ fila, celda }) => {
    const mal = (texto: string) => void errores.push(`Fila ${fila}: ${texto}`)
    const obligatorio = <T>(valor: T | null | undefined, texto: string) => {
      if (valor === null || valor === undefined || valor === '') mal(texto)
      return valor as T
    }
    const unico = (valor: string, texto: string) => {
      if (valor && vistos.has(valor)) mal(`${texto} (fila ${vistos.get(valor)}).`)
      else if (valor) vistos.set(valor, fila)
    }
    const vin = validarVin(celda('vin'))
    if (!vin.ok) mal(vin.error)
    else unico(vin.valor, 'el VIN está repetido')
    const placa = celda('placa').toUpperCase()
    // Solo una placa de verdad (P123ABC): «S/P» o «en trámite» sí se pueden repetir.
    unico(/\d{3}[A-Z]{3}$/.test(placa.replace(/[\s-]/g, '')) ? placa.replace(/[\s-]/g, '') : '', 'la placa está repetida')
    const anio = numero(celda('anio'))
    if (!anio || !Number.isInteger(anio) || anio < 1980 || anio > Number(hoy.slice(0, 4)) + 1) mal(`el año «${celda('anio')}» no es válido.`)
    const ingreso = obligatorio(fecha(celda('ingreso')), `la fecha «${celda('ingreso')}» no se entiende. Usa día/mes/año.`)
    if (ingreso && ingreso > hoy) mal('la fecha de ingreso es futura.')
    const compra = numero(celda('compra'))
    if (!compra || compra <= 0) mal('falta el precio de compra.')
    const venta = numero(celda('venta'))
    if (venta !== null && venta <= 0) mal('el precio de venta debe ser mayor que cero.')
    const km = numero(celda('kilometraje'))
    if (km === null ? celda('kilometraje') !== '' : km < 0 || km >= 2_000_000) mal('revisa el kilometraje.')
    return {
      marca: obligatorio(celda('marca'), 'falta la marca.'),
      modelo: obligatorio(celda('modelo'), 'falta el modelo.'),
      version: celda('version').slice(0, 30),
      anio: anio ?? 0,
      carroceria: obligatorio(tipoDe(celda('tipo')), `el tipo «${celda('tipo')}» no es ${CARROCERIAS.join(', ')}.`),
      placa,
      modalidad: /^consig/.test(normal(celda('modalidad'))) ? ('consignacion' as const) : ('propio' as const),
      color: obligatorio(celda('color'), 'falta el color.'),
      combustible: obligatorio(combustibleDe(celda('combustible') || 'Gasolina'), `el combustible «${celda('combustible')}» no se reconoce.`),
      transmision: obligatorio(cajaDe(celda('caja') || 'Mecánica'), `la caja «${celda('caja')}» no es Mecánica ni Automática.`),
      motor: celda('motor'),
      kilometraje: km === null ? null : Math.round(km),
      vin: vin.ok ? vin.valor : '',
      descripcion: celda('descripcion').slice(0, 600),
      ingreso,
      compra: compra ?? 0,
      venta,
    }
  })
  return { carros, errores }
}

// ------------------------------------------------------------------ Clientes

export function leerClientes(hoja: Hoja): { clientes: DatosCliente[]; errores: string[] } {
  const { faltan, filas } = ubicar(hoja, COLUMNAS_CLIENTE, ['nombres'], ['nombres', 'apellidos', 'documento', 'nit', 'telefono'])
  if (faltan.length) return { clientes: [], errores: [`Faltan columnas: ${faltan.join(', ')}.`] }

  const errores: string[] = []
  const vistos = new Map<string, number>()
  const clientes = filas.map(({ fila, celda }) => {
    const tipo = normal(celda('tipo'))
    const { errores: malos, datos } = validarCliente({
      tipoDoc: tipo === 'empresa' ? 'empresa' : tipo === 'pasaporte' ? 'pasaporte' : 'dpi',
      nombres: celda('nombres'),
      apellidos: celda('apellidos'),
      documento: celda('documento'),
      nit: celda('nit') || 'CF',
      telefono: celda('telefono'),
      correo: celda('correo'),
      direccion: celda('direccion'),
    })
    for (const texto of Object.values(malos)) errores.push(`Fila ${fila}: ${texto}`)
    const clave = `${datos.tipoDoc} ${datos.tipoDoc === 'empresa' ? datos.nit : datos.documento}`
    if (vistos.has(clave) && !Object.keys(malos).length) errores.push(`Fila ${fila}: el cliente está repetido (fila ${vistos.get(clave)}).`)
    vistos.set(clave, fila)
    return datos
  })
  return { clientes, errores }
}
