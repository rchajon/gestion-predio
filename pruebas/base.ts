import { conectarLocal, type Base } from '../scripts/conexion.ts'
import { migrar } from '../scripts/migraciones.ts'

/** Una base nueva en memoria y cómo llamarla igual que el servidor: con el usuario «api» y sus permisos. */
export async function baseDePrueba() {
  const base = await conectarLocal()
  await migrar(base)
  const comoApi = async (sql: string, valores: unknown[] = []) => {
    await base.ejecutar('begin; set local role api')
    try {
      const filas = await base.consultar(sql, valores)
      await base.ejecutar('commit')
      return JSON.parse(filas[0][0] ?? 'null')
    } catch (e) {
      await base.ejecutar('rollback')
      throw e
    }
  }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada operación responde algo distinto */
  const pedir = (sesion: string, operacion: string, datos: unknown = {}): Promise<any> =>
    comoApi(`select app.${operacion}($1, $2::jsonb)::text`, [sesion, JSON.stringify(datos)])
  return { base, comoApi, pedir }
}

export async function crearEquipo(base: Base) {
  await base.consultar(
    `insert into app.usuarios (nombre, correo, clave, rol) values ('Dueño', 'dueno@prueba.com', crypt('clave-dueno', gen_salt('bf', 4)), 'dueno'),
      ('Vendedora', 'ventas@prueba.com', crypt('clave-ventas', gen_salt('bf', 4)), 'vendedor')`,
  )
}

/** El código con que la base rechaza algo: PA409, PA403… */
export const rechazo = (p: Promise<unknown>) =>
  p.then(
    () => 'aceptado',
    (e: { code?: string }) => e.code,
  )

export const DIA = 86_400_000
/** Mediodía de hace n días, como lo guarda el formulario. */
export const hace = (dias: number) => new Date(Date.now() - dias * DIA).setHours(12, 0, 0, 0)
