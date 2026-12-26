/**
 * `npm run importar carros.xlsx`: lo mismo que «Traer tu lista de Excel» en Ajustes, pero desde la terminal.
 * Acepta .xlsx y .csv, de carros o de clientes: lo reconoce por las columnas. Si una sola fila está mal no guarda nada y dice cuál corregir.
 */
import { readFileSync } from 'node:fs'
import { leerCarros, leerClientes, leerHoja, tipoDeHoja } from '../src/panel/lib/hojas.ts'
import { conectar } from './conexion.ts'

function terminar(mensaje: string): never {
  console.error(mensaje)
  process.exit(1)
}

const archivo = process.argv[2]
if (!archivo) terminar('Escribe qué archivo importar: npm run importar carros.xlsx')
const hoja = await leerHoja(new Uint8Array(readFileSync(archivo))).catch((e: Error) => terminar(e.message))
const tipo = tipoDeHoja(hoja)
if (!tipo) terminar('No se reconoce la lista. Usa los títulos de plantilla-carros.csv o plantilla-clientes.csv.')
const { errores, lista } = tipo === 'carros' ? ((r) => ({ errores: r.errores, lista: r.carros as object[] }))(leerCarros(hoja)) : ((r) => ({ errores: r.errores, lista: r.clientes as object[] }))(leerClientes(hoja))
if (errores.length) terminar(`No se importó nada. Corrige esto en la hoja y vuelve a intentarlo:\n\n${errores.join('\n')}`)

const base = await conectar()
try {
  const [[r]] = await base.consultar(`select app.guardar_${tipo}(null, $1::jsonb)::text`, [JSON.stringify(lista)])
  const { nuevos, repetidos } = JSON.parse(r!) as { nuevos: number; repetidos?: number }
  console.log(`Se importaron ${nuevos} ${tipo}.${repetidos ? ` Otros ${repetidos} ya estaban.` : ''}`)
  if (tipo === 'carros') console.log('El catálogo se actualiza con el siguiente cambio que hagas en el panel.')
} catch (e) {
  const { code, message } = e as { code?: string; message: string }
  if (!code?.startsWith('PA')) throw e
  console.error(`No se importó nada. ${message}`)
  process.exitCode = 1
} finally {
  await base.cerrar()
}
