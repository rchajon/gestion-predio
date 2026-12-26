import { neon, neonConfig } from '@neondatabase/serverless'
import type { Entorno } from './index.ts'
import { traducirError } from './errores.ts'

/** Un texto corto y siempre igual para el mismo contenido. No se puede devolver al original. */
export async function huella(texto: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * El resultado de una consulta tal como lo manda Neon, sin leerlo: {"rows":[["…"]]}.
 * Es para la copia nocturna. Pesa varios megas, y solo leerla ya gastaría los 10 ms de procesador del plan gratis.
 */
export async function descargar(env: Entorno, sql: string): Promise<ReadableStream> {
  const direccion = env.BASE_LOCAL ?? `https://${new URL(env.BASE).hostname.replace(/^[^.]+/, 'api')}/sql`
  const r = await fetch(direccion, {
    method: 'POST',
    headers: { 'Neon-Connection-String': env.BASE, 'Neon-Raw-Text-Output': 'true', 'Neon-Array-Mode': 'true' },
    body: JSON.stringify({ query: sql, params: [] }),
  })
  if (!r.ok || !r.body) throw new Error(`La base respondió ${r.status} al pedir la copia.`)
  return r.body
}

/** Hace una consulta que devuelve un solo JSON y lo entrega como texto: así no se gasta procesador en leerlo y volverlo a escribir. */
export async function consultar(env: Entorno, sql: string, valores: unknown[]): Promise<string> {
  if (env.BASE_LOCAL) neonConfig.fetchEndpoint = () => env.BASE_LOCAL!
  try {
    const filas = (await neon(env.BASE, { arrayMode: true }).query(sql, valores)) as [string | null][]
    return filas[0]?.[0] ?? 'null'
  } catch (error) {
    throw traducirError(error)
  }
}
