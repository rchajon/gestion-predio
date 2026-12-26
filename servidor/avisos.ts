/**
 * Avisa a las páginas abiertas que algo cambió, para que se pongan al día sin recargar. Hay uno solo para todo el predio.
 * Entre un aviso y otro Cloudflare lo duerme sin cortar las conexiones: tener muchas páginas abiertas no gasta.
 */
import { DurableObject } from 'cloudflare:workers'
import { publicarCatalogo } from './catalogo.ts'
import type { Entorno } from './index.ts'

const ULTIMO = 'ultimo'

export class Avisos extends DurableObject<Entorno> {
  private publicando: Promise<void> | null = null
  private falta = false

  constructor(ctx: DurableObjectState, env: Entorno) {
    super(ctx, env)
    // Con esto cada página comprueba que su conexión sigue viva. Lo contesta Cloudflare, sin despertar este objeto.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** Conecta una página. La del catálogo dice qué versión tiene: si no es la última, la recibe de una vez. */
  async fetch(req: Request): Promise<Response> {
    const datos = new URL(req.url).searchParams
    const { 0: suya, 1: nuestra } = new WebSocketPair()
    this.ctx.acceptWebSocket(nuestra, [datos.has('panel') ? 'panel' : 'catalogo'])
    if (datos.has('version')) {
      const ultimo = await this.ctx.storage.get<string>(ULTIMO)
      if (ultimo && !ultimo.startsWith(`{"version":"${datos.get('version')}"`)) nuestra.send(ultimo)
    }
    return new Response(null, { status: 101, webSocket: suya })
  }

  /** Les dice a los paneles que vuelvan a pedir lo que tienen en pantalla. `ventana`: la que hizo el cambio, que ya lo sabe. */
  cambio(ventana: string): void {
    this.mandar('panel', ventana)
  }

  /** Publica el catálogo y se lo manda a quien lo tenga abierto. Si piden varias a la vez se hacen en orden, y la última lleva todo. */
  publicar(): Promise<void> {
    this.falta = true
    return (this.publicando ??= this.ponerAlDia())
  }

  private async ponerAlDia() {
    try {
      while (this.falta) {
        this.falta = false
        const datos = await publicarCatalogo(this.env)
        if (datos === (await this.ctx.storage.get<string>(ULTIMO))) continue
        await this.ctx.storage.put(ULTIMO, datos)
        this.mandar('catalogo', datos)
      }
    } finally {
      this.publicando = null
    }
  }

  private mandar(a: 'panel' | 'catalogo', mensaje: string) {
    for (const enlace of this.ctx.getWebSockets(a)) {
      try {
        enlace.send(mensaje)
      } catch {
        // Esa página se acaba de cerrar.
      }
    }
  }
}

const deTodos = (env: Entorno) => env.AVISOS.get(env.AVISOS.idFromName('predio'))

/** Si Cloudflare no deja usar los avisos (también tienen un límite gratis), el catálogo se publica igual: quien lo tenga abierto lo verá al recargar. */
export const publicar = (env: Entorno): Promise<unknown> => deTodos(env).publicar().catch(() => publicarCatalogo(env))

export const avisarCambio = (env: Entorno, ventana: string): Promise<unknown> => deTodos(env).cambio(ventana).catch(() => {})

export const conectar = (env: Entorno, req: Request): Promise<Response> => deTodos(env).fetch(req)
