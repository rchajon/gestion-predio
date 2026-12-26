/** Lo que el predio publica. Sale de `app.catalogo_publico()` en base/funciones.sql. */
import type { Revision } from '../revision.ts'

export type Tipo = 'Sedán' | 'Hatchback' | 'SUV' | 'Pickup' | 'Deportivo' | 'Microbús'
export type Caja = 'Mecánica' | 'Automática'

export interface Foto {
  url: string
  /** Pasada a anochecer: existe también en chico, con -m al final de la dirección */
  noche: boolean
}

export interface Carro {
  /** Código del carro en el panel. También es su enlace: /carro/v-00012 */
  id: string
  marca: string
  /** Lo que en Guatemala se llama línea: Corolla, Hilux */
  modelo: string
  /** LE, TRD, EX… o vacío */
  version: string
  anio: number
  precio: number
  km: number | null
  tipo: Tipo
  caja: Caja
  cuatroPorCuatro: boolean
  combustible: string
  motor: string
  color: string
  puertas: number | null
  asientos: number | null
  cilindros: number | null
  /** «Particular», «Comercial» o vacío */
  uso: string
  /** Lo que trae de más: «Aros de aleación», «Cámara de retroceso» */
  equipo: string[]
  /** Solo si el predio decidió enseñarlos (Ajustes) */
  placa?: string
  vin?: string
  descripcion: string
  revision: Revision
  inactivo: boolean
  soloEfectivo: boolean
  /** Enlace del video, o vacío */
  tiktok: string
  destacado: boolean
  vendido: boolean
  /** Día en que se puso a la venta (aaaa-mm-dd) */
  desde: string
  /** Archivo de la vuelta al carro (ver src/vuelta.ts), si tiene */
  vuelta: string | null
  /** La primera es la portada */
  fotos: Foto[]
}

/** Lo que el dueño edita en el panel, en Ajustes. Los teléfonos van con código de país y sin espacios: 502XXXXXXXX. */
export interface Predio {
  nombre: string
  direccion: string
  /** Enlace de Google Maps, o vacío */
  mapa: string
  horario: string
  correo: string
  whatsapp: string
  whatsappOtro: string
  /** A dónde escribe quien le quiere vender su carro */
  whatsappCompra: string
  tiktok: string
  /** Las otras redes, con su dirección completa, o vacías */
  facebook: string
  instagram: string
  youtube: string
  /** Datos de muestra: los botones de WhatsApp no le escriben al predio, sino a `whatsappPrueba` */
  ejemplo: boolean
  whatsappPrueba: string
  /** Hay cuentas para recorrer el panel sin guardar nada */
  visitas?: boolean
}

export interface Publicado {
  /** Cambia cuando cambia algo de lo demás. Una copia suelta no la tiene */
  version?: string
  predio: Predio
  carros: Carro[]
}
