import type { Entorno } from './index.ts'
import { ErrorApi } from './errores.ts'

const MAXIMO = 1.5 * 1024 * 1024

export interface Imagen {
  datos: ArrayBuffer
  tipo: string
}

/** No se confía en lo que dice el navegador: el tipo se decide por los primeros bytes. */
export async function esImagen(datos: ArrayBuffer): Promise<Imagen> {
  if (datos.byteLength > MAXIMO) throw new ErrorApi(413, 'La foto pesa demasiado.')
  const b = new Uint8Array(datos, 0, Math.min(12, datos.byteLength))
  const texto = String.fromCharCode(...b)
  const tipo =
    b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
      ? 'image/jpeg'
      : texto.startsWith('\x89PNG')
        ? 'image/png'
        : texto.startsWith('RIFF') && texto.slice(8, 12) === 'WEBP'
          ? 'image/webp'
          : null
  if (!tipo) throw new ErrorApi(422, 'El archivo no es una foto JPG, PNG o WebP.')
  return { datos, tipo }
}

export async function guardarArchivo(env: Entorno, clave: string, { datos, tipo }: Imagen): Promise<void> {
  await env.ARCHIVOS.put(clave, datos, { metadata: { tipo } })
}

export async function leerArchivo(req: Request, env: Entorno, ctx: ExecutionContext, clave: string, cache: string): Promise<Response> {
  if (!/^(carro|nota)\/[0-9a-f-]{36}$/.test(clave)) return new Response('No existe', { status: 404 })
  const publica = cache.startsWith('public')
  const guardada = publica ? await caches.default.match(req) : undefined
  if (guardada) return guardada

  const { value, metadata } = await env.ARCHIVOS.getWithMetadata<{ tipo: string }>(clave, 'stream')
  if (!value) return new Response('No existe', { status: 404 })
  const r = new Response(value, {
    headers: { 'content-type': metadata?.tipo ?? 'image/jpeg', 'cache-control': cache, 'x-content-type-options': 'nosniff' },
  })
  if (publica) ctx.waitUntil(caches.default.put(req, r.clone()))
  return r
}
