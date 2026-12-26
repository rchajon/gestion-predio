/**
 * Dos archivos en un solo envío: el de pantalla grande y el de celular.
 * Van pegados, y los primeros 4 bytes dicen dónde termina el primero. Así se guardan los dos o ninguno.
 */
export function juntar(grande: Blob, chico: Blob): Blob {
  const largo = new DataView(new ArrayBuffer(4))
  largo.setUint32(0, grande.size)
  return new Blob([largo.buffer, grande, chico])
}

export function separar(datos: ArrayBuffer): [grande: ArrayBuffer, chico: ArrayBuffer] | null {
  if (datos.byteLength < 6) return null
  const corte = 4 + new DataView(datos).getUint32(0)
  return corte > 4 && corte < datos.byteLength ? [datos.slice(4, corte), datos.slice(corte)] : null
}
