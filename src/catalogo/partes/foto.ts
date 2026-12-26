import { nombre } from '../lib/carro.ts'
import { html, type Marcado } from '../lib/html.ts'
import type { Carro, Foto } from '../tipos.ts'

/** El mismo archivo para pantallas chicas: termina en -m. «/fotos/abc» → «/fotos/abc-m», «abc.webp» → «abc-m.webp». */
export const chica = (url: string) => url.replace(/(\.\w+)?$/, '-m$1')

/** La foto en grande o en chico, según la pantalla. Solo las de anochecer existen en chico. */
export function imagen(c: Carro, foto: Foto, lugares: string): Marcado {
  return foto.noche
    ? html`<img src="${chica(foto.url)}" srcset="${chica(foto.url)} 640w, ${foto.url} 1080w" sizes="${lugares}" alt="${nombre(c)}" loading="lazy" decoding="async" />`
    : html`<img src="${foto.url}" alt="${nombre(c)}" loading="lazy" decoding="async" />`
}
