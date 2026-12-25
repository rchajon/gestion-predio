/** Lo que el predio publica. Sale de `app.catalogo_publico()` en base/funciones.sql. */

export type Tipo = 'Sedán' | 'Hatchback' | 'SUV' | 'Pickup' | 'Microbús'
export type Caja = 'Mecánica' | 'Automática'

export interface Carro {
  /** Código del carro en el panel. También es su enlace: /carro/v-00012 */
  id: string
  marca: string
  modelo: string
  anio: number
  precio: number
  km: number
  tipo: Tipo
  caja: Caja
  combustible: string
  motor: string
  color: string
  descripcion: string
  vendido: boolean
  /** Día en que se puso a la venta (aaaa-mm-dd) */
  desde: string
  /** La primera es la portada. Sin fotos se muestra un dibujo */
  fotos: string[]
}

/** Lo que el dueño edita en el panel, en Ajustes. */
export interface Predio {
  nombre: string
  direccion: string
  horario: string
  /** Con código de país y sin espacios: 502XXXXXXXX. Vacío: el botón no aparece */
  whatsapp: string
  /** Tasa anual para la calculadora de cuotas: 0.16 es 16 % */
  tasa: number
  tema: 'noche' | 'dia'
  /** El predio y sus carros son inventados */
  ejemplo: boolean
}
