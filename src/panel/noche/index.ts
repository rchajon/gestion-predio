/** Fotos y videos de anochecer, hechos en el navegador de quien los sube. Lo pesado se descarga solo la primera vez que se usa. */
import { juntar } from '../../par.ts'
import type { Pedido, Respuesta } from './trabajador.ts'

let trabajador: Worker | undefined

async function pedir(pedido: Pedido): Promise<Blob | undefined> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') throw new Error('Este navegador es muy viejo para hacer la foto de anochecer. Actualízalo o usa otro teléfono.')
  const t = (trabajador ??= new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' }))
  const r = await new Promise<Respuesta>((listo) => {
    t.onmessage = (e: MessageEvent<Respuesta>) => listo(e.data)
    t.onerror = () => {
      // Un trabajador que falló así ya no contesta: el siguiente intento abre otro.
      t.terminate()
      trabajador = undefined
      listo({ listo: false, mensaje: '' })
    }
    t.postMessage(pedido, 'imagen' in pedido ? [pedido.imagen] : [])
  })
  if (!r.listo) throw new Error(r.mensaje || 'No se pudo pasar a anochecer. Revisa tu internet y vuelve a intentarlo.')
  return r.archivos && juntar(...r.archivos)
}

/** Una cosa a la vez: dos fotos juntas llenarían la memoria del teléfono. */
let turno: Promise<unknown> = Promise.resolve()
function enTurno<T>(tarea: () => Promise<T>): Promise<T> {
  const mia = turno.then(tarea)
  turno = mia.catch(() => {})
  return mia
}

/** La foto de anochecer en sus dos tamaños, lista para subir. */
export const anochecerFoto = (foto: Blob) =>
  enTurno(async () => {
    const imagen = await createImageBitmap(foto).catch(() => {
      throw new Error('No se pudo leer la foto. Usa una foto JPG o PNG.')
    })
    return (await pedir({ que: 'foto', imagen }))!
  })

export const CUADROS = 72

/** Espera a que el video enseñe el instante pedido. */
function irA(video: HTMLVideoElement, segundo: number) {
  return new Promise<void>((listo, falla) => {
    const mal = () => falla(new Error('El video se cortó. Prueba con otro.'))
    video.addEventListener('error', mal, { once: true })
    video.addEventListener(
      'seeked',
      () => {
        video.removeEventListener('error', mal)
        listo()
      },
      { once: true },
    )
    video.currentTime = segundo
  })
}

/** Convierte un tramo del video en la vuelta al carro. Da dos pasadas: primero ve por dónde pasa el carro y después lo pinta. */
export const vueltaDeVideo = (video: HTMLVideoElement, desde: number, hasta: number, onAvance: (parte: number) => void, seguir: () => boolean) =>
  enTurno(async () => {
    for (const que of ['mirar', 'pintar'] as const)
      for (let cuadro = 0; cuadro < CUADROS; cuadro++) {
        if (!seguir()) throw new Error('Se canceló.')
        await irA(video, desde + ((hasta - desde) * cuadro) / (CUADROS - 1))
        await pedir({ que, cuadro, imagen: await createImageBitmap(video) })
        onAvance((cuadro + 1 + (que === 'pintar' ? CUADROS : 0)) / (CUADROS * 2))
      }
    return (await pedir({ que: 'terminar' }))!
  })
