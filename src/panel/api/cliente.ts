/** Habla con la API. Es el único archivo que hace peticiones. */

/** Error con un mensaje listo para mostrar. `campos` trae el de cada campo del formulario. */
export class ErrorApi extends Error {
  estado: number
  campos?: Record<string, string>
  constructor(estado: number, mensaje: string, campos?: Record<string, string>) {
    super(mensaje)
    this.estado = estado
    if (campos) this.campos = campos
  }
}

/** Con esto el servidor sabe qué ventana hizo un cambio, y no se lo avisa a ella misma (ver main.tsx). */
export const VENTANA = Math.random().toString(36).slice(2)

let alTerminarSesion = () => {}
/** Qué hacer cuando la sesión ya no vale (ver main.tsx). */
export const avisarSinSesion = (fn: () => void) => void (alTerminarSesion = fn)

export async function llamar<T>(operacion: string, datos: unknown = {}): Promise<T> {
  const binario = datos instanceof Blob || datos instanceof FormData
  let r: Response
  try {
    r = await fetch(`/api/${operacion}`, {
      method: 'POST',
      body: binario ? datos : JSON.stringify(datos),
      headers: { 'x-ventana': VENTANA, ...(!binario && { 'content-type': 'application/json' }) },
    })
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el sistema. Revisa tu internet y vuelve a intentarlo.')
  }
  const cuerpo = (await r.json().catch(() => null)) as (T & { error?: string; campos?: Record<string, string> }) | null
  if (r.ok) return cuerpo as T
  if (r.status === 401 && operacion !== 'entrar') alTerminarSesion()
  throw new ErrorApi(r.status, cuerpo?.error ?? 'Algo falló de nuestro lado. Vuelve a intentarlo.', cuerpo?.campos)
}
