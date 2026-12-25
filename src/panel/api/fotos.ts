/** Prepara una foto antes de subirla: una de celular pesa 5 MB y así queda en unos 150 kB. */
const LADO_MAX = 1200
const TAMANO_MAX = 25 * 1024 * 1024

export async function reducirFoto(archivo: File): Promise<Blob> {
  if (!archivo.type.startsWith('image/')) throw new Error('El archivo no es una imagen. Usa una foto JPG o PNG.')
  if (archivo.size > TAMANO_MAX) throw new Error('La foto pesa más de 25 MB. Usa una más liviana.')
  let imagen: ImageBitmap
  try {
    imagen = await createImageBitmap(archivo)
  } catch {
    throw new Error('No se pudo leer la foto. Usa una foto JPG o PNG.')
  }
  const escala = Math.min(1, LADO_MAX / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  imagen.close()
  // Volver a dibujarla también borra los datos ocultos de la foto, como el lugar donde se tomó.
  const reducida = await new Promise<Blob | null>((r) => lienzo.toBlob(r, 'image/jpeg', 0.8))
  if (!reducida) throw new Error('No se pudo preparar la foto. Prueba con otra.')
  return reducida
}
