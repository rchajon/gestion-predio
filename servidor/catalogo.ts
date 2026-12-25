import type { Entorno } from './index.ts'
import type { Carro, Predio } from '../src/catalogo/tipos.ts'
import { consultar } from './base.ts'

const CLAVE = 'catalogo'

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Copia el catálogo de la base a Cloudflare. El público lee esa copia y nunca despierta la base. */
export async function publicarCatalogo(env: Entorno): Promise<string> {
  for (let intento = 1; ; intento++) {
    const datos = await consultar(env, 'select app.catalogo_publico()::text', [])
    try {
      await env.ARCHIVOS.put(CLAVE, datos)
      return datos
    } catch (error) {
      // Cloudflare acepta un cambio por segundo en la misma clave. Se vuelve a leer la base para publicar lo más nuevo.
      if (intento === 4) throw error
      await esperar(1100 * intento)
    }
  }
}

export async function leerCatalogo(env: Entorno): Promise<Response> {
  const datos = (await env.ARCHIVOS.get(CLAVE)) ?? (await publicarCatalogo(env))
  return new Response(datos, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=30' } })
}

const quetzales = (n: number) => `Q${Math.round(n).toLocaleString('en-US')}`

/**
 * La página del catálogo con el título, la foto y el precio del carro ya escritos.
 * WhatsApp y Facebook no ejecutan JavaScript: solo leen estas etiquetas.
 */
export async function paginaConVistaPrevia(url: URL, env: Entorno, idCarro?: string): Promise<Response> {
  const pagina = await env.ASSETS.fetch(new URL('/', url))
  const texto = await env.ARCHIVOS.get(CLAVE)
  if (!texto) return pagina

  const { predio, carros } = JSON.parse(texto) as { predio: Predio; carros: Carro[] }
  const carro = idCarro ? carros.find((c) => c.id === idCarro.toLowerCase()) : undefined
  const disponibles = carros.filter((c) => !c.vendido)
  const titulo = carro ? `${carro.marca} ${carro.modelo} ${carro.anio} en ${quetzales(carro.precio)}` : `${predio.nombre}: ${disponibles.length} carros disponibles`
  const descripcion = carro
    ? `${carro.km.toLocaleString('en-US')} km. Mira las fotos y las cuotas. ${predio.nombre}.`
    : 'Mira fotos, precios y cuotas de cada carro.'
  const pregunta = predio.whatsapp ? ' Pregunta por WhatsApp.' : ''
  const foto = carro?.fotos[0] ?? disponibles.find((c) => c.fotos.length)?.fotos[0]

  const etiquetas: Record<string, string> = {
    'og:title': titulo,
    'og:description': descripcion + pregunta,
    'og:url': url.origin + url.pathname,
    'og:site_name': predio.nombre,
    ...(foto && { 'og:image': url.origin + foto }),
  }
  const encabezados = new Headers(pagina.headers)
  encabezados.delete('etag') // La página cambia con el catálogo, aunque el archivo sea el mismo.
  return new HTMLRewriter()
    .on('title', { element: (e) => void e.setInnerContent(carro ? `${titulo} · ${predio.nombre}` : predio.nombre) })
    .on('meta[name="description"]', { element: (e) => void e.setAttribute('content', descripcion + pregunta) })
    .on('meta[property]', { element: (e) => void e.remove() })
    .on('head', {
      element(e) {
        for (const [propiedad, contenido] of Object.entries(etiquetas))
          e.append(`<meta property="${propiedad}" content="${contenido.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">`, { html: true })
      },
    })
    .transform(new Response(pagina.body, { status: idCarro && !carro ? 404 : 200, headers: encabezados }))
}
