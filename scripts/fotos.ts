/** Sube las fotos y la vuelta de los carros de muestra, por la misma puerta que usa el panel. Se puede repetir: un carro que ya tiene fotos no se toca. */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { juntar } from '../src/par.ts'
import { RAIZ } from './conexion.ts'
import { preguntar } from './preparar.ts'
import { CARROS } from './vegas.ts'

const archivo = async (...ruta: string[]) => new Blob([await readFile(path.join(RAIZ, 'datos', ...ruta))])

export async function subirFotos(sitio: string, correo: string, clave: string, alAvanzar: (van: number, de: number) => void = () => {}) {
  let cookie = ''
  async function pedir<T>(operacion: string, datos: object | Blob = {}): Promise<T> {
    const r = await fetch(`${sitio}/api/${operacion}`, { method: 'POST', headers: { cookie }, body: datos instanceof Blob ? datos : JSON.stringify(datos) })
    if (!r.ok) throw new Error(`No se pudieron subir las fotos de muestra: ${((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? r.status}`)
    cookie ||= r.headers.getSetCookie()[0]?.split(';')[0] ?? ''
    return (await r.json()) as T
  }
  await pedir('entrar', { correo, clave })

  for (const [i, c] of CARROS.entries()) {
    const { filas } = await pedir<{ filas: { id: string; portada: string | null; publicacion: { tiktok: string } }[] }>('inventario', { fase: c.vendido ? 'vendido' : 'disponible', q: `${c.marca} ${c.modelo} ${c.anio}` })
    const carro = filas.find((f) => f.publicacion.tiktok === c.tiktok)
    if (carro && !carro.portada) {
      for (let n = 1; n <= c.fotos; n++) {
        const nombre = `${c.clave}-${n}`
        // Las que tienen versión de día se suben de día, y encima la de anochecer: en el panel se puede volver a la original.
        const deDia = existsSync(path.join(RAIZ, 'datos', 'fotos', `${nombre}-dia.webp`))
        const { id: foto } = await pedir<{ id: string }>(`subir-foto/${carro.id}`, await archivo('fotos', `${nombre}${deDia ? '-dia' : ''}.webp`))
        if (deDia) await pedir(`subir-noche/${foto}`, juntar(await archivo('fotos', `${nombre}.webp`), await archivo('fotos', `${nombre}-m.webp`)))
      }
      if (existsSync(path.join(RAIZ, 'datos', 'vuelta', `${c.clave}.vuelta`)))
        await pedir(`subir-vuelta/${carro.id}`, juntar(await archivo('vuelta', `${c.clave}.vuelta`), await archivo('vuelta', `${c.clave}-m.vuelta`)))
    }
    alAvanzar(i + 1, CARROS.length)
  }
  await pedir('publicar')
}

// `npm run fotos https://…`: por si la subida se cortó al publicar.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const sitio = process.argv[2]?.replace(/\/$/, '')
  if (!sitio) throw new Error('Escribe la dirección del sitio: npm run fotos https://vegas-company.TU-CUENTA.workers.dev')
  const correo = await preguntar('Correo del dueño: ')
  await subirFotos(sitio, correo, await preguntar('Clave: '), (van, de) => console.log(`${van} de ${de}`))
}
