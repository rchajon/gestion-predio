/**
 * `npm run importar carros.csv` o `npm run importar clientes.csv`: carga lo que el predio ya tiene en Excel, guardado como CSV.
 * Usa plantilla-carros.csv y plantilla-clientes.csv como guía; el programa reconoce cuál es por sus columnas. Si una sola fila está mal no carga nada y dice cuál corregir.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { CARROCERIAS, COMBUSTIBLES } from '../src/panel/api/tipos.ts'
import { validarCliente, validarVin, type DatosCliente } from '../src/panel/lib/validar.ts'
import { conectar, type Base } from './conexion.ts'

const normal = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Excel guarda con coma o punto y coma según el país, y a veces en la codificación vieja de Windows. */
export function leerCsv(datos: Buffer): string[][] {
  let texto: string
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(datos)
  } catch {
    texto = new TextDecoder('windows-1252').decode(datos)
  }
  const primera = texto.slice(0, texto.search(/[\r\n]|$/))
  const separador = [';', '\t', ','].sort((a, b) => primera.split(b).length - primera.split(a).length)[0]
  const filas: string[][] = [[]]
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
  return filas.filter((f) => f.some(Boolean))
}

const numero = (t: string) => {
  const limpio = t.replace(/[^\d.,-]/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.')
  return limpio && Number.isFinite(Number(limpio)) ? Number(limpio) : null
}

function fecha(t: string): string | null {
  const partes = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t) ?? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (!partes) return null
  const [a, m, d] = partes[1].length === 4 ? [partes[1], partes[2], partes[3]] : [partes[3], partes[2], partes[1]]
  const f = new Date(Date.UTC(Number(a), Number(m) - 1, Number(d)))
  return f.getUTCDate() === Number(d) && f.getUTCMonth() === Number(m) - 1 ? f.toISOString().slice(0, 10) : null
}

const SINONIMOS: Record<string, string> = {
  camioneta: 'SUV', agricola: 'SUV', 'pick up': 'Pickup', 'pick-up': 'Pickup', van: 'Microbús', panel: 'Microbús', microbus: 'Microbús',
  diesel: 'Diésel', hibrido: 'Híbrido', electrico: 'Eléctrico', manual: 'Mecánica', mecanico: 'Mecánica', automatico: 'Automática',
}
const opcion = (t: string, validas: readonly string[]) => validas.find((v) => normal(v) === normal(t)) ?? validas.find((v) => v === SINONIMOS[normal(t)])

/** Convierte la hoja en carros. `errores` dice la fila como la ve la persona en Excel. */
export function leerCarros(filas: string[][], hoy = new Date().toISOString().slice(0, 10)) {
  const errores: string[] = []
  const titulos = (filas[0] ?? []).map(normal)
  const faltan = ['marca', 'modelo', 'año', 'tipo', 'color', 'kilometraje', 'fecha de ingreso', 'precio de compra'].filter((t) => !titulos.includes(normal(t)))
  if (faltan.length) return { carros: [], errores: [`Faltan columnas: ${faltan.join(', ')}.`] }

  const vistos = new Map<string, number>()
  const carros = filas.slice(1).map((fila, i) => {
    const mal = (texto: string) => void errores.push(`Fila ${i + 2}: ${texto}`)
    const celda = (titulo: string) => fila[titulos.indexOf(normal(titulo))] ?? ''
    const obligatorio = <T>(valor: T | null | undefined, texto: string) => {
      if (valor === null || valor === undefined || valor === '') mal(texto)
      return valor
    }
    const vin = validarVin(celda('vin'))
    if (!vin.ok) mal(vin.error)
    else if (vin.valor && vistos.has(vin.valor)) mal(`el VIN está repetido (fila ${vistos.get(vin.valor)}).`)
    else if (vin.valor) vistos.set(vin.valor, i + 2)
    const anio = numero(celda('año'))
    if (!anio || !Number.isInteger(anio) || anio < 1980 || anio > Number(hoy.slice(0, 4)) + 1) mal(`el año «${celda('año')}» no es válido.`)
    const ingreso = obligatorio(fecha(celda('fecha de ingreso')), `la fecha «${celda('fecha de ingreso')}» no se entiende. Usa día/mes/año.`)
    if (ingreso && ingreso > hoy) mal('la fecha de ingreso es futura.')
    const compra = numero(celda('precio de compra'))
    if (!compra || compra <= 0) mal('falta el precio de compra.')
    const venta = numero(celda('precio de venta'))
    if (venta !== null && venta <= 0) mal('el precio de venta debe ser mayor que cero.')
    const km = numero(celda('kilometraje'))
    if (km === null || km < 0 || km >= 2_000_000) mal('revisa el kilometraje.')
    return {
      marca: obligatorio(celda('marca'), 'falta la marca.'),
      modelo: obligatorio(celda('modelo'), 'falta el modelo.'),
      anio,
      carroceria: obligatorio(opcion(celda('tipo'), CARROCERIAS), `el tipo «${celda('tipo')}» no es ${CARROCERIAS.join(', ')}.`),
      placa: celda('placa').toUpperCase(),
      modalidad: /^consig/.test(normal(celda('modalidad'))) ? 'consignacion' : 'propio',
      color: obligatorio(celda('color'), 'falta el color.'),
      combustible: obligatorio(opcion(celda('combustible') || 'Gasolina', COMBUSTIBLES), `el combustible «${celda('combustible')}» no se reconoce.`),
      transmision: obligatorio(opcion(celda('caja') || 'Mecánica', ['Mecánica', 'Automática']), `la caja «${celda('caja')}» no es Mecánica ni Automática.`),
      motor: celda('motor'),
      kilometraje: Math.round(km ?? 0),
      vin: vin.ok ? vin.valor : '',
      descripcion: celda('descripción').slice(0, 600),
      ingreso,
      compra,
      venta,
    }
  })
  return { carros, errores }
}

export async function importar(base: Base, carros: ReturnType<typeof leerCarros>['carros']) {
  // El carro entra a mediodía de Guatemala, como lo guarda el panel. Con precio de venta, queda publicado desde su ingreso.
  await base.consultar(
    `with nuevos as (
       insert into app.vehiculos (marca, modelo, anio, carroceria, placa, modalidad, color, combustible, transmision, motor, kilometraje, vin, descripcion,
                                  fecha_compra, precio_compra, fecha_disponible, precio_pedido)
       select marca, modelo, anio, carroceria, placa, modalidad, color, combustible, transmision, motor, kilometraje, vin, descripcion,
              app.utc(ingreso + time '12:00'), compra, case when venta is not null then app.utc(ingreso + time '12:00') end, venta
         from jsonb_to_recordset($1::jsonb) as x(marca text, modelo text, anio int, carroceria text, placa text, modalidad text, color text, combustible text,
              transmision text, motor text, kilometraje int, vin text, descripcion text, ingreso date, compra numeric, venta numeric)
        order by ingreso
       returning id)
     insert into app.historial (vehiculo_id, texto) select id, 'Se importó de la lista anterior del predio' from nuevos`,
    [JSON.stringify(carros)],
  )
}

// ------------------------------------------------------------------ Clientes

export function leerClientes(filas: string[][]) {
  const errores: string[] = []
  const titulos = (filas[0] ?? []).map(normal)
  const faltan = ['nombres', 'apellidos', 'documento', 'nit', 'teléfono'].filter((t) => !titulos.includes(normal(t)))
  if (faltan.length) return { clientes: [], errores: [`Faltan columnas: ${faltan.join(', ')}.`] }

  const vistos = new Map<string, number>()
  const clientes = filas.slice(1).map((fila, i): DatosCliente => {
    const celda = (titulo: string) => fila[titulos.indexOf(normal(titulo))] ?? ''
    const tipo = normal(celda('tipo'))
    const { errores: malos, datos } = validarCliente({
      tipoDoc: tipo === 'empresa' ? 'empresa' : tipo === 'pasaporte' ? 'pasaporte' : 'dpi',
      nombres: celda('nombres'),
      apellidos: celda('apellidos'),
      documento: celda('documento'),
      nit: celda('nit') || 'CF',
      telefono: celda('teléfono'),
      correo: celda('correo'),
      direccion: celda('dirección'),
    })
    for (const texto of Object.values(malos)) errores.push(`Fila ${i + 2}: ${texto}`)
    const clave = `${datos.tipoDoc} ${datos.tipoDoc === 'empresa' ? datos.nit : datos.documento}`
    if (vistos.has(clave) && !Object.keys(malos).length) errores.push(`Fila ${i + 2}: el cliente está repetido (fila ${vistos.get(clave)}).`)
    vistos.set(clave, i + 2)
    return datos
  })
  return { clientes, errores }
}

export async function importarClientes(base: Base, clientes: DatosCliente[]) {
  await base.consultar(
    `insert into app.clientes (tipo_doc, nombres, apellidos, documento, nit, telefono, correo, direccion)
     select "tipoDoc", nombres, apellidos, documento, nit, telefono, correo, direccion
       from jsonb_to_recordset($1::jsonb) as x("tipoDoc" text, nombres text, apellidos text, documento text, nit text, telefono text, correo text, direccion text)`,
    [JSON.stringify(clientes)],
  )
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const archivo = process.argv[2]
  if (!archivo) throw new Error('Escribe qué archivo importar: npm run importar carros.csv')
  const filas = leerCsv(readFileSync(archivo))
  const sonClientes = filas[0]?.map(normal).includes('nombres')
  const { clientes, errores } = sonClientes ? leerClientes(filas) : { clientes: [], ...leerCarros(filas) }
  const carros = sonClientes ? [] : leerCarros(filas).carros
  if (errores.length) {
    console.error(`No se importó nada. Corrige esto en la hoja y vuelve a intentarlo:\n\n${errores.join('\n')}`)
    process.exit(1)
  }
  const base = await conectar()
  try {
    if (sonClientes) {
      await importarClientes(base, clientes)
      console.log(`Se importaron ${clientes.length} clientes.`)
    } else {
      await importar(base, carros)
      console.log(`Se importaron ${carros.length} carros. El catálogo se actualiza con el siguiente cambio que hagas en el panel.`)
    }
  } catch (e) {
    console.error((e as { code?: string }).code === '23505' ? `No se importó nada: ${sonClientes ? 'uno de estos clientes' : 'uno de estos VIN'} ya está en el sistema.` : e)
    process.exitCode = 1
  } finally {
    await base.cerrar()
  }
}
