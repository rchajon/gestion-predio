/** `npm run restaurar respaldos/archivo.json`: carga una copia en una base nueva y vacía. Después, `npm run dueno` para poner la clave. */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { conectar, type Base } from './conexion.ts'
import { migrar } from './migraciones.ts'

const TABLAS = ['usuarios', 'clientes', 'vehiculos', 'ventas', 'gastos', 'notas', 'fotos', 'historial']

/** Acepta las dos copias: la de `npm run respaldar` y la nocturna de Cloudflare, que viene dentro de la respuesta de Neon. */
export function leerCopia(texto: string): Record<string, unknown> {
  const datos = JSON.parse(texto) as Record<string, unknown>
  return Array.isArray(datos.rows) ? (JSON.parse((datos.rows as string[][])[0][0]) as Record<string, unknown>) : datos
}

export async function restaurar(base: Base, copia: Record<string, unknown>) {
  if (copia.version !== 1) throw new Error('Este archivo no es una copia del sistema.')
  const [fila] = await base.consultar('select (select count(*) from app.usuarios) + (select count(*) from app.vehiculos)')
  if (fila[0] !== '0') throw new Error('La base ya tiene datos. Una copia solo se restaura en una base vacía.')
  await base.ejecutar('begin')
  try {
    await base.ejecutar('delete from app.configuracion')
    for (const tabla of ['configuracion', ...TABLAS]) {
      const filas = copia[tabla] as Record<string, unknown>[]
      // Una copia de hace tiempo no trae las columnas que se agregaron después: esas quedan con su valor normal.
      const deHoy = await base.consultar(`select column_name from information_schema.columns where table_schema = 'app' and table_name = $1`, [tabla])
      const columnas = deHoy.map(([c]) => c!).filter((c) => filas[0] && c in filas[0])
      if (filas.length)
        await base.consultar(
          `insert into app.${tabla} (${columnas.join(', ')}) overriding system value select ${columnas.join(', ')} from jsonb_populate_recordset(null::app.${tabla}, $1::jsonb)`,
          [JSON.stringify(filas)],
        )
      if (tabla !== 'configuracion' && tabla !== 'fotos')
        await base.consultar(`select setval(pg_get_serial_sequence('app.${tabla}', 'id'), greatest(1, (select max(id) from app.${tabla})))`)
    }
    await base.ejecutar('commit')
  } catch (error) {
    await base.ejecutar('rollback')
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const archivo = process.argv[2]
  if (!archivo) throw new Error('Escribe qué archivo restaurar: npm run restaurar respaldos/archivo.json')
  const base = await conectar()
  await migrar(base)
  await restaurar(base, leerCopia(readFileSync(archivo, 'utf8')))
  await base.cerrar()
  console.log('Copia restaurada. Ahora corre `npm run dueno` para ponerle clave al dueño.')
}
