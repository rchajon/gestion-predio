/** Arma HTML sin que un texto escrito en el panel se pueda colar como código: todo lo que se inserta se limpia, menos otro html``. */
export class Marcado {
  readonly texto: string
  constructor(texto: string) {
    this.texto = texto
  }
}
type Valor = Marcado | Marcado[] | string | number | false | null | undefined

const CAMBIOS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const limpiar = (v: Valor): string =>
  v instanceof Marcado ? v.texto : Array.isArray(v) ? v.map(limpiar).join('') : v === false || v == null ? '' : String(v).replace(/[&<>"']/g, (c) => CAMBIOS[c])

export const html = (partes: TemplateStringsArray, ...valores: Valor[]) => new Marcado(partes.reduce((t, parte, i) => t + limpiar(valores[i - 1]) + parte))

export const poner = (donde: Element, contenido: Marcado) => void (donde.innerHTML = contenido.texto)

const puesto = new WeakMap<Element, string>()
/** Igual que `poner`, pero si ya tiene eso mismo no lo toca: así una foto que se está viendo no parpadea. */
export function ponerSiCambia(donde: Element, contenido: Marcado) {
  if (puesto.get(donde) === contenido.texto) return false
  puesto.set(donde, contenido.texto)
  poner(donde, contenido)
  return true
}

/** Un elemento que siempre está en index.html. */
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const todos = <T extends HTMLElement = HTMLElement>(selector: string, dentro: ParentNode = document) => [...dentro.querySelectorAll<T>(selector)]
