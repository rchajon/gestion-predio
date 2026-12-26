/**
 * El servidor del sistema: entrega el catálogo, el panel, las fotos y la API.
 * Corre en Cloudflare Workers. No contiene reglas del negocio: esas viven en base/funciones.sql.
 */
import { avisarCambio, conectar, publicar, type Avisos } from './avisos.ts'
import { consultar, descargar, huella } from './base.ts'
import { ErrorApi } from './errores.ts'
import { borrarArchivos, esImagen, guardarArchivo, guardarPar, leerArchivo, liberarEspacio, parDeFotos, parDeVueltas } from './archivos.ts'
import { leerCatalogo, paginaConVistaPrevia } from './catalogo.ts'
import { preparar } from './validar.ts'

export { Avisos } from './avisos.ts'

export interface Entorno {
  /** Conexión a la base con el usuario «api». Es un secreto: nunca va en el código. */
  BASE: string
  /** Solo en la computadora de quien programa: dónde está la base de prueba. */
  BASE_LOCAL?: string
  /** Fotos y catálogo publicado (Cloudflare KV). */
  ARCHIVOS: KVNamespace
  /** Las páginas abiertas, para avisarles cuando algo cambia. */
  AVISOS: DurableObjectNamespace<Avisos>
  /** Cuántos MB pueden ocupar las fotos antes de quitar las de carros vendidos. */
  MB_FOTOS: number
  ASSETS: Fetcher
}

const COOKIE = 'sesion'

/** Las operaciones que acepta la API. «lee» no cambia nada, «cambia» solo se ve en el panel y «publica» también cambia lo que ve el público. */
const OPERACIONES: Record<string, 'lee' | 'cambia' | 'publica'> = {
  yo: 'lee', cambiar_clave: 'lee',
  resumen: 'lee', meses_reporte: 'lee', reporte_mes: 'lee', reporte_inventario: 'lee',
  inventario: 'lee', vehiculo: 'lee',
  registrar_compra: 'cambia', actualizar_ficha: 'publica', guardar_publicacion: 'publica', a_la_venta: 'publica', sacar_de_venta: 'publica',
  registrar_venta: 'publica', corregir_venta: 'publica', anular_venta: 'publica',
  agregar_gasto: 'cambia', anular_gasto: 'cambia', asignar_cliente: 'cambia',
  clientes: 'lee', buscar_clientes: 'lee', cliente: 'lee', guardar_cliente: 'cambia',
  portada: 'publica',
  ajustes: 'lee', guardar_ajustes: 'publica', vendedores: 'lee', guardar_usuario: 'publica', importar: 'publica',
}
/** Las que tienen su propio código más abajo y no cambian nada que otro panel esté enseñando. */
const SIN_AVISO = new Set(['entrar', 'salir'])
/** Lo normal son unos cientos de letras; una lista de Excel trae varios carros en una sola petición. */
const LARGO_MAXIMO: Record<string, number> = { importar: 400_000 }

/** Ejecuta una función de la base con la sesión de quien pide. */
const llamar = (env: Entorno, funcion: string, sesion: string, datos: unknown) =>
  consultar(env, `select app.${funcion}($1, $2::jsonb)::text`, [sesion, JSON.stringify(datos ?? {})])

export default {
  async fetch(req, env, ctx): Promise<Response> {
    const url = new URL(req.url)
    try {
      return await atender(req, url, env, ctx)
    } catch (error) {
      if (error instanceof ErrorApi) return json({ error: error.message, campos: error.campos }, error.estado)
      console.error(error)
      return json({ error: 'Algo falló de nuestro lado. Vuelve a intentarlo.' }, 500)
    }
  },

  /** Cada madrugada (ver wrangler.jsonc): pone al día los datos de ejemplo, guarda una copia de la base, libera espacio si hace falta y vuelve a publicar el catálogo, que oculta los vendidos de hace días. */
  async scheduled(_evento, env, ctx): Promise<void> {
    await consultar(env, 'select app.avanzar_ejemplo()::text', [])
    const dia = new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10)
    await env.ARCHIVOS.put(`copia/${dia}.json`, await descargar(env, 'select app.copia()::text'), { expirationTtl: 14 * 24 * 60 * 60 })
    await liberarEspacio(env)
    ctx.waitUntil(publicar(env))
  },
} satisfies ExportedHandler<Entorno>

async function atender(req: Request, url: URL, env: Entorno, ctx: ExecutionContext): Promise<Response> {
  const [, primero, segundo, tercero] = url.pathname.split('/')

  if (primero === 'api') {
    const operacion = segundo ?? ''
    const r = await api(req, url, env, ctx, operacion, tercero ?? '')
    // Los demás paneles abiertos se ponen al día.
    if (req.method === 'POST' && OPERACIONES[operacion] !== 'lee' && !SIN_AVISO.has(operacion)) ctx.waitUntil(avisarCambio(env, req.headers.get('x-ventana') ?? ''))
    return r
  }
  if (primero === 'fotos' && segundo) return leerArchivo(req, env, ctx, `carro/${segundo}`, 'public, max-age=31536000, immutable')

  if (primero === 'panel') {
    const archivo = await env.ASSETS.fetch(new Request(new URL('/panel/', url), { headers: req.headers }))
    const r = new Response(archivo.body, archivo)
    r.headers.set('x-robots-tag', 'noindex')
    return protegida(r)
  }
  if (primero === 'carro' || !primero) return protegida(await paginaConVistaPrevia(url, env, segundo))
  return Response.redirect(`${url.origin}/`, 302)
}

async function api(req: Request, url: URL, env: Entorno, ctx: ExecutionContext, operacion: string, id: string): Promise<Response> {
  // Otra página no puede usar la sesión de quien está en el panel.
  const origen = req.headers.get('origin')
  if (origen && origen !== url.origin) throw new ErrorApi(403, 'Petición rechazada.')

  if (req.method === 'GET') {
    if (operacion === 'catalogo') return leerCatalogo(env)
    if (operacion === 'avisos' && req.headers.get('upgrade') === 'websocket') {
      if (url.searchParams.has('panel')) await llamar(env, 'yo', await sesionDe(req), {})
      return conectar(env, req)
    }
    if (operacion === 'nota-foto' && id) {
      const r = JSON.parse(await llamar(env, 'foto_de_nota', await sesionDe(req), { foto: id })) as { existe: boolean }
      if (!r.existe) throw new ErrorApi(404, 'Esa foto ya no existe.')
      return leerArchivo(req, env, ctx, `nota/${id}`, 'private, max-age=86400')
    }
    throw new ErrorApi(404, 'Esa dirección no existe.')
  }
  if (req.method !== 'POST') throw new ErrorApi(405, 'Método no permitido.')

  if (operacion === 'entrar') {
    const token = nuevoToken()
    const r = await llamar(env, 'entrar', await huella(token), await cuerpo(req))
    const { error } = JSON.parse(r) as { error?: string }
    if (error) throw new ErrorApi(401, error)
    return json(r, 200, { 'set-cookie': cookie(token, url) })
  }
  if (operacion === 'salir') {
    // El panel también lo pide al abrirse, por si quedó una sesión de una página que ya se cerró. Si no hay, no es un error.
    const sesion = await sesionDe(req).catch(() => null)
    if (sesion) await llamar(env, 'salir', sesion, {})
    return json({ ok: true }, 200, { 'set-cookie': `${cookie('', url)}; Max-Age=0` })
  }
  const sesion = await sesionDe(req)

  if (operacion === 'subir-foto') {
    const imagen = await esImagen(await req.arrayBuffer())
    // Primero la base, que revisa la sesión y el máximo de fotos; después el archivo.
    const foto = crypto.randomUUID()
    await llamar(env, 'agregar_foto', sesion, { id, foto, peso: imagen.datos.byteLength })
    try {
      await guardarArchivo(env, `carro/${foto}`, imagen)
    } catch (error) {
      await llamar(env, 'quitar_foto', sesion, { id, foto })
      throw error
    }
    return json({ id: foto })
  }
  if (operacion === 'subir-noche' || operacion === 'subir-vuelta') {
    // Aquí primero van los archivos: mientras la base no los conozca, el público sigue viendo lo de antes.
    const { visita } = JSON.parse(await llamar(env, 'yo', sesion, {})) as { visita: boolean }
    if (visita) throw new ErrorApi(403, 'Estás de visita: puedes recorrer todo, pero no se guardan cambios.')
    const datos = await req.arrayBuffer()
    const nuevo = crypto.randomUUID()
    const par = operacion === 'subir-noche' ? await parDeFotos(datos) : parDeVueltas(datos)
    await guardarPar(env, nuevo, par)
    try {
      const pedido = operacion === 'subir-noche' ? { foto: id, noche: nuevo } : { id, vuelta: nuevo }
      const { sobran } = JSON.parse(await llamar(env, operacion.replace('subir-', 'poner_'), sesion, { ...pedido, peso: datos.byteLength })) as { sobran: string[] }
      // Lo que se reemplazó se borra cuando el catálogo ya enseña lo nuevo. Si no había nada, publica el panel al terminar.
      if (sobran.length) ctx.waitUntil(publicar(env).then(() => borrarArchivos(env, sobran)))
    } catch (error) {
      ctx.waitUntil(borrarArchivos(env, [nuevo, `${nuevo}-m`]))
      throw error
    }
    return json({ id: nuevo })
  }
  if (operacion === 'quitar_foto' || operacion === 'quitar_noche' || operacion === 'quitar_vuelta') {
    const funcion = operacion === 'quitar_foto' ? operacion : operacion.replace('quitar', 'poner')
    const { id, foto } = await cuerpo(req)
    const { sobran } = JSON.parse(await llamar(env, funcion, sesion, { id, foto })) as { sobran: string[] }
    ctx.waitUntil(publicar(env).then(() => borrarArchivos(env, sobran)))
    return json({ ok: true })
  }
  if (operacion === 'agregar_nota') {
    const datos = await req.formData()
    const adjunto = datos.get('foto') as unknown
    const imagen = adjunto instanceof File && adjunto.size > 0 ? await esImagen(await adjunto.arrayBuffer()) : null
    const foto = imagen ? crypto.randomUUID() : null
    const r = await llamar(env, 'agregar_nota', sesion, { id, texto: String(datos.get('texto') ?? ''), foto })
    if (imagen) await guardarArchivo(env, `nota/${foto}`, imagen)
    return json(r)
  }
  if (operacion === 'eliminar_nota') {
    const r = JSON.parse(await llamar(env, 'eliminar_nota', sesion, await cuerpo(req))) as { foto?: string | null }
    if (r.foto) ctx.waitUntil(env.ARCHIVOS.delete(`nota/${r.foto}`))
    return json({ ok: true })
  }
  if (operacion === 'publicar') {
    // El panel lo pide al terminar de subir varias fotos, para publicar una sola vez.
    const { visita } = JSON.parse(await llamar(env, 'yo', sesion, {})) as { visita: boolean }
    if (!visita) ctx.waitUntil(publicar(env))
    return json({ ok: true })
  }

  const definida = Object.hasOwn(OPERACIONES, operacion) ? OPERACIONES[operacion] : undefined
  if (!definida) throw new ErrorApi(404, 'Esa operación no existe.')
  const r = await llamar(env, operacion, sesion, preparar(operacion, await cuerpo(req, LARGO_MAXIMO[operacion])))
  if (definida === 'publica') ctx.waitUntil(publicar(env))
  return json(r)
}

// ------------------------------------------------------------------ Piezas

async function cuerpo(req: Request, maximo = 20_000): Promise<Record<string, unknown>> {
  const texto = await req.text()
  if (texto.length > maximo) throw new ErrorApi(413, 'Son demasiados datos en una sola petición.')
  try {
    const datos: unknown = JSON.parse(texto || '{}')
    if (datos && typeof datos === 'object' && !Array.isArray(datos)) return datos as Record<string, unknown>
  } catch {
    // Se responde abajo.
  }
  throw new ErrorApi(400, 'La petición no se entiende.')
}

function json(datos: unknown, estado = 200, encabezados: Record<string, string> = {}): Response {
  return new Response(typeof datos === 'string' ? datos : JSON.stringify(datos), {
    status: estado,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...encabezados },
  })
}

function protegida(r: Response): Response {
  const nueva = new Response(r.body, r)
  nueva.headers.set('x-content-type-options', 'nosniff')
  nueva.headers.set('referrer-policy', 'strict-origin-when-cross-origin')
  nueva.headers.set('x-frame-options', 'DENY')
  nueva.headers.set('cache-control', 'no-cache')
  return nueva
}

function nuevoToken(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!)
}

async function sesionDe(req: Request): Promise<string> {
  // En la base solo se guarda la huella: con una copia de la tabla no se puede entrar.
  const token = /(?:^|;\s*)sesion=([\w-]{20,100})/.exec(req.headers.get('cookie') ?? '')?.[1]
  if (!token) throw new ErrorApi(401, 'Entra para continuar.')
  return huella(token)
}

/** JavaScript no puede leer esta cookie y otras páginas no la pueden usar. No lleva fecha: se borra al cerrar el navegador. */
function cookie(valor: string, url: URL): string {
  return `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`
}
