/** Conexión de los programas de esta carpeta a la base: la de Neon (con `pg`) o la de prueba de tu computadora (PGlite). */
import { existsSync } from 'node:fs'
import path from 'node:path'

export const RAIZ = path.resolve(import.meta.dirname, '..')

export interface Base {
  /** Una consulta con valores. Las filas vienen como texto. */
  consultar(sql: string, valores?: unknown[]): Promise<(string | null)[][]>
  /** Un archivo SQL completo. */
  ejecutar(sql: string): Promise<void>
  cerrar(): Promise<void>
}

/** La base de Neon con la conexión del dueño de la base, que está en .env como BASE_DUENO. */
export async function conectar(url?: string): Promise<Base> {
  const env = path.join(RAIZ, '.env')
  if (!url && existsSync(env)) process.loadEnvFile(env)
  const conexion = url ?? process.env.BASE_DUENO
  if (!conexion) {
    console.error('Falta la conexión a la base. Corre primero `npm run migrar`, que la pide y la guarda.')
    process.exit(1)
  }
  const { default: pg } = await import('pg')
  // Para crear tablas, Neon pide la conexión directa: la misma dirección sin «-pooler».
  // `pg` ya trata sslmode=require como verify-full; escrito así no imprime una advertencia.
  const directa = conexion.replace('-pooler.', '.').replace('sslmode=require', 'sslmode=verify-full')
  const cliente = new pg.Client({ connectionString: directa, types: { getTypeParser: () => (v: unknown) => v } as never })
  await cliente.connect().catch((e: Error & { code?: string }) => {
    const bloqueada = ['ETIMEDOUT', 'ECONNREFUSED', 'EHOSTUNREACH'].includes(e.code ?? '')
    console.error(`No se pudo entrar a la base: ${e.message || e.code}`)
    console.error(bloqueada ? 'Puede que tu red no deje salir por el puerto 5432. Prueba con otra, como la de tu celular.' : 'Copia otra vez la dirección completa en Neon. Si ya la tenías guardada, corrige BASE_DUENO en .env.')
    process.exit(1)
  })
  return {
    consultar: async (text, values) => (await cliente.query({ text, values: values as unknown[], rowMode: 'array' })).rows as (string | null)[][],
    ejecutar: async (sql) => void (await cliente.query(sql)),
    cerrar: () => cliente.end(),
  }
}

/** Postgres completo dentro de Node: no hay que instalar nada. `carpeta` vacía: todo en memoria. */
export async function conectarLocal(carpeta?: string): Promise<Base> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { pgcrypto } = await import('@electric-sql/pglite/contrib/pgcrypto')
  const bd = await PGlite.create({ dataDir: carpeta, extensions: { pgcrypto } })
  const comoTexto = new Proxy({}, { get: () => (v: string) => v, has: () => true })
  return {
    consultar: async (sql, valores) => (await bd.query(sql, valores, { rowMode: 'array', parsers: comoTexto })).rows as (string | null)[][],
    ejecutar: async (sql) => void (await bd.exec(sql)),
    cerrar: () => bd.close(),
  }
}
