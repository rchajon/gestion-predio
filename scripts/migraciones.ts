import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { RAIZ, type Base } from './conexion.ts'

const leer = (...ruta: string[]) => readFileSync(path.join(RAIZ, 'base', ...ruta), 'utf8')

/** Pone la base al día: las tablas nuevas una sola vez; las funciones y los permisos, siempre. Todo o nada. */
export async function migrar(base: Base): Promise<string[]> {
  await base.ejecutar('create table if not exists public.migraciones (archivo text primary key, fecha timestamptz not null default now())')
  const hechas = new Set((await base.consultar('select archivo from public.migraciones')).map(([a]) => a))
  const nuevas = readdirSync(path.join(RAIZ, 'base', 'tablas')).filter((a) => a.endsWith('.sql') && !hechas.has(a)).sort()
  const partes = nuevas.map((a) => `${leer('tablas', a)}\ninsert into public.migraciones (archivo) values ('${a}');`)
  await base.ejecutar(['begin;', ...partes, leer('funciones.sql'), leer('permisos.sql'), 'commit;'].join('\n'))
  return nuevas
}
