import type { Entorno } from './index.ts'
import type { Carro, Predio } from '../src/catalogo/tipos.ts'
import { consultar, huella } from './base.ts'

const CLAVE = 'catalogo'

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Copia el catálogo de la base a Cloudflare. El público lee esa copia y nunca despierta la base. */
export async function publicarCatalogo(env: Entorno): Promise<string> {
  for (let intento = 1; ; intento++) {
    const texto = await consultar(env, 'select app.catalogo_publico()::text', [])
    // La versión va adentro: así una página abierta sabe si el que tiene es el último.
    const datos = `{"version":"${(await huella(texto)).slice(0, 16)}",${texto.slice(1)}`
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
 * La página del catálogo con los carros ya adentro, para que se vea sin esperar otra petición,
 * y con el título, la foto y el precio del carro escritos para WhatsApp y Facebook, que no ejecutan JavaScript.
 */
export async function paginaConVistaPrevia(url: URL, env: Entorno, idCarro?: string): Promise<Response> {
  const pagina = await env.ASSETS.fetch(new URL('/', url))
  const texto = await env.ARCHIVOS.get(CLAVE)
  if (!texto) return pagina

  const { predio, carros } = JSON.parse(texto) as { predio: Predio; carros: Carro[] }
  const carro = idCarro ? carros.find((c) => c.id === idCarro.toLowerCase()) : undefined
  const disponibles = carros.filter((c) => !c.vendido)
  const titulo = carro
    ? `${[carro.marca, carro.modelo, carro.version, carro.anio].filter(Boolean).join(' ')}${carro.vendido ? ', vendido' : ` en ${quetzales(carro.precio)}`}`
    : `${predio.nombre}: ${disponibles.length} ${disponibles.length === 1 ? 'carro' : 'carros'} a la venta`
  const descripcion = carro ? `Mira sus fotos y lo que trae. ${predio.nombre}.` : 'El precio, las fotos y lo que trae cada carro.'
  const pregunta = predio.whatsapp && !carro?.vendido ? ' Pregunta por WhatsApp.' : ''
  const foto = carro?.fotos[0] ?? disponibles.find((c) => c.fotos.length)?.fotos[0]

  const etiquetas: Record<string, string> = {
    'og:title': titulo,
    'og:description': descripcion + pregunta,
    'og:url': url.origin + url.pathname,
    'og:site_name': predio.nombre,
    'og:type': 'website',
    ...(foto && { 'og:image': url.origin + foto.url }),
  }
  const encabezados = new Headers(pagina.headers)
  encabezados.delete('etag') // La página cambia con el catálogo, aunque el archivo sea el mismo.
  // Una muestra no debe salir en Google con precios que ya no son.
  if (predio.ejemplo) encabezados.set('x-robots-tag', 'noindex')
  return new HTMLRewriter()
    .on('title', { element: (e) => void e.setInnerContent(carro ? `${titulo} · ${predio.nombre}` : predio.nombre) })
    .on('meta[name="description"]', { element: (e) => void e.setAttribute('content', descripcion + pregunta) })
    .on('meta[property]', { element: (e) => void e.remove() })
    .on('head', {
      element(e) {
        for (const [propiedad, contenido] of Object.entries(etiquetas))
          e.append(`<meta property="${propiedad}" content="${contenido.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">`, { html: true })
        // Un «</script>» escrito en una descripción no puede cerrar esta etiqueta.
        e.append(`<script type="application/json" id="publicado">${texto.replace(/</g, '\\u003c')}</script>`, { html: true })
      },
    })
    .transform(new Response(pagina.body, { status: idCarro && !carro ? 404 : 200, headers: encabezados }))
}
