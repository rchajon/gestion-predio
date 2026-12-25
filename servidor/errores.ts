export class ErrorApi extends Error {
  estado: number
  campos?: Record<string, string>
  constructor(estado: number, mensaje: string, campos?: Record<string, string>) {
    super(mensaje)
    this.estado = estado
    this.campos = campos
  }
}

/** Las funciones de la base avisan con códigos PA4xx, donde 4xx es el estado HTTP. Lo demás no se le muestra a nadie. */
export function traducirError(error: unknown): unknown {
  const { code, message, detail } = (error ?? {}) as { code?: string; message?: string; detail?: string }
  if (code?.startsWith('PA4')) {
    let campos: Record<string, string> | undefined
    try {
      campos = detail ? (JSON.parse(detail) as Record<string, string>) : undefined
    } catch {
      campos = undefined
    }
    return new ErrorApi(Number(code.slice(2)), message ?? 'No se pudo guardar.', campos)
  }
  if (code === '25006') return new ErrorApi(403, 'Estás de visita: puedes recorrer todo, pero no se guardan cambios.')
  // Clase 22 y 23: un dato con mal formato o que rompe una regla de las tablas.
  if (code && /^2[23]/.test(code)) {
    console.warn(code, message)
    return new ErrorApi(422, 'Revisa los datos: alguno no es válido.')
  }
  return error
}
