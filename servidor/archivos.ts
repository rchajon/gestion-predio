import type { Entorno } from './index.ts'
import { consultar } from './base.ts'
import { separar } from '../src/par.ts'
import { esPaquete } from '../src/vuelta.ts'
import { ErrorApi } from './errores.ts'

const MAXIMO = 1.5 * 1024 * 1024
const MAXIMO_VUELTA = 9 * 1024 * 1024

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

/** La foto de anochecer, en grande y en chico. */
export async function parDeFotos(datos: ArrayBuffer): Promise<[Imagen, Imagen]> {
  const par = separar(datos)
  if (!par) throw new ErrorApi(400, 'La foto llegó incompleta. Vuelve a intentarlo.')
  return [await esImagen(par[0]), await esImagen(par[1])]
}

/** La vuelta al carro, en grande y en chico. */
export function parDeVueltas(datos: ArrayBuffer): [Imagen, Imagen] {
  const par = separar(datos)
  if (!par?.every((p) => esPaquete(p))) throw new ErrorApi(422, 'La vuelta llegó incompleta. Vuelve a crearla.')
  if (par.some((p) => p.byteLength > MAXIMO_VUELTA)) throw new ErrorApi(413, 'La vuelta pesa demasiado. Usa un video más corto.')
  return par.map((datos) => ({ datos, tipo: 'application/octet-stream' })) as [Imagen, Imagen]
}

/** Los dos tamaños quedan con el mismo nombre; el de celular termina en -m. */
export async function guardarPar(env: Entorno, id: string, [grande, chico]: [Imagen, Imagen]): Promise<void> {
  await Promise.all([guardarArchivo(env, `carro/${id}`, grande), guardarArchivo(env, `carro/${id}-m`, chico)])
}

export const borrarArchivos = (env: Entorno, archivos: string[]) => Promise.all(archivos.map((id) => env.ARCHIVOS.delete(`carro/${id}`)))

export async function guardarArchivo(env: Entorno, clave: string, { datos, tipo }: Imagen): Promise<void> {
  await env.ARCHIVOS.put(clave, datos, { metadata: { tipo } })
}

export async function leerArchivo(req: Request, env: Entorno, ctx: ExecutionContext, clave: string, cache: string): Promise<Response> {
  if (!/^(carro|nota)\/[0-9a-f-]{36}(-m)?$/.test(clave)) return new Response('No existe', { status: 404 })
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

/** Al acercarse al límite gratis, de los carros vendidos hace más de un mes solo queda la portada. Primero los archivos y después la base: así, si algo falla, se repite mañana. */
export async function liberarEspacio(env: Entorno): Promise<void> {
  const lista = await consultar(env, 'select app.fotos_sobrantes($1)::text', [env.MB_FOTOS * 1_000_000])
  const sobrantes = JSON.parse(lista) as { archivos: string[] }[]
  if (!sobrantes.length) return
  await borrarArchivos(env, sobrantes.flatMap((s) => s.archivos))
  console.log('Espacio liberado:', await consultar(env, 'select app.olvidar_fotos($1::jsonb)::text', [lista]))
}
