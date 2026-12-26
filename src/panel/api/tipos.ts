/**
 * Tipos y catálogos compartidos entre la capa de datos y las pantallas.
 * Es liviano a propósito: se importa en el bundle inicial.
 */

import type { Revision } from '../../revision.ts'

export type Carroceria = 'SUV' | 'Pickup' | 'Sedán' | 'Hatchback' | 'Deportivo' | 'Microbús'
export const CARROCERIAS: Carroceria[] = ['SUV', 'Pickup', 'Sedán', 'Hatchback', 'Deportivo', 'Microbús']

export type FormaPago = 'Contado' | 'Financiamiento' | 'Trade-in'
export const FORMAS_PAGO: FormaPago[] = ['Contado', 'Financiamiento', 'Trade-in']

export type TipoGasto =
  | 'mecanica'
  | 'pintura'
  | 'llantas'
  | 'limpieza'
  | 'tramites'
  | 'traslado'
  | 'publicidad'
  | 'comision'
  | 'otro'

export const TIPOS_GASTO: { valor: TipoGasto; etiqueta: string }[] = [
  { valor: 'mecanica', etiqueta: 'Mecánica' },
  { valor: 'pintura', etiqueta: 'Pintura y enderezado' },
  { valor: 'llantas', etiqueta: 'Llantas' },
  { valor: 'limpieza', etiqueta: 'Limpieza y detallado' },
  { valor: 'tramites', etiqueta: 'Trámites y traspaso' },
  { valor: 'traslado', etiqueta: 'Traslado' },
  { valor: 'publicidad', etiqueta: 'Publicidad' },
  { valor: 'comision', etiqueta: 'Comisión de venta' },
  { valor: 'otro', etiqueta: 'Otro' },
]

export const etiquetaGasto = (t: TipoGasto) => TIPOS_GASTO.find((x) => x.valor === t)?.etiqueta ?? 'Otro'

/** Fases de un vehículo: se compra, se prepara, se pone a la venta y se vende. En cualquier momento puede pasar por el taller. */
export type Fase = 'preparacion' | 'reparacion' | 'disponible' | 'vendido'

export const FASES: { valor: Fase; etiqueta: string; plural: string }[] = [
  { valor: 'preparacion', etiqueta: 'En preparación', plural: 'En preparación' },
  { valor: 'reparacion', etiqueta: 'En reparación', plural: 'En reparación' },
  { valor: 'disponible', etiqueta: 'A la venta', plural: 'A la venta' },
  { valor: 'vendido', etiqueta: 'Vendido', plural: 'Vendidos' },
]

export const etiquetaFase = (f: Fase) => FASES.find((x) => x.valor === f)!.etiqueta

export interface Gasto {
  id: string
  fecha: number
  tipo: TipoGasto
  descripcion: string
  monto: number
  /** La comisión nace con la venta: se cambia corrigiendo la venta */
  deVenta: boolean
}

export interface Venta {
  fecha: number
  precio: number
  /** Vendedor del predio que hizo la venta */
  vendedor: string
  vendedorId: number
  formaPago: FormaPago
  /** Cliente que compró el vehículo */
  compradorId: string
}

/** Alguien del equipo del predio. */
export interface Usuario {
  id: number
  nombre: string
  correo: string | null
  rol: Rol
  activo: boolean
  /** Tiene clave, así que puede entrar al panel */
  entra: boolean
  /** Entra a la demostración: ve todo y no guarda nada */
  visita: boolean
}

export type Rol = 'dueno' | 'vendedor'

// ------------------------------------------------------------------ Ficha técnica

export type Combustible = 'Gasolina' | 'Diésel' | 'Híbrido' | 'Eléctrico'
export const COMBUSTIBLES: Combustible[] = ['Gasolina', 'Diésel', 'Híbrido', 'Eléctrico']

/** Propio: el predio lo compró. Consignación: sigue siendo del dueño y se le paga lo acordado al venderse. */
export type Modalidad = 'propio' | 'consignacion'
export const MODALIDADES: { valor: Modalidad; etiqueta: string }[] = [
  { valor: 'propio', etiqueta: 'Propio del predio' },
  { valor: 'consignacion', etiqueta: 'En consignación' },
]
export const etiquetaModalidad = (m: Modalidad) => MODALIDADES.find((x) => x.valor === m)!.etiqueta

export const COLORES = ['Blanco', 'Negro', 'Gris', 'Plateado', 'Rojo', 'Azul', 'Verde', 'Beige', 'Café', 'Vino']

export type Transmision = 'Mecánica' | 'Automática'
export const TRANSMISIONES: Transmision[] = ['Mecánica', 'Automática']

export type Uso = 'Particular' | 'Comercial'
export const USOS: Uso[] = ['Particular', 'Comercial']

export interface FichaTecnica {
  color: string
  combustible: Combustible
  transmision: Transmision
  cuatroPorCuatro: boolean
  /** Como lo busca la gente: 2.8, 1.5 turbo */
  motor: string
  /** null si no se ha registrado */
  cilindros: number | null
  puertas: number | null
  asientos: number | null
  /** Como dice la tarjeta de circulación; vacío si no se ha registrado */
  uso: Uso | ''
  /** Lo que marca el tablero; null si no se sabe o no es confiable */
  kilometraje: number | null
  /** Número de identificación vehicular (chasis), 17 caracteres */
  vin: string
  numeroMotor: string
}

/** Cómo se enseña el carro en el catálogo público. */
export interface Publicacion {
  descripcion: string
  revision: Revision
  /** Accesorios. El aire y las bolsas no van aquí: salen de la revisión */
  equipo: string[]
  /** Inactivo ante la SAT: no puede circular hasta que se active */
  inactivo: boolean
  soloEfectivo: boolean
  /** Enlace del video, o vacío */
  tiktok: string
  /** Se enseña grande, antes de la lista */
  destacado: boolean
}

export interface Foto {
  id: string
  /** La misma foto de anochecer, si se le hizo. Es la que ve el público */
  noche: string | null
}
/** La que ve el público. */
export const fotoVisible = (f: Foto) => f.noche ?? f.id

// ------------------------------------------------------------------ Anotaciones (bitácora)

export interface Nota {
  id: string
  fecha: number
  texto: string
  /** Id de su foto, si tiene (ver urlFotoNota) */
  foto: string | null
  autor: string | null
}

/** Cambio importante de un vehículo: quién hizo qué y cuándo. Nadie lo puede editar. */
export interface Cambio {
  id: string
  fecha: number
  texto: string
  autor: string | null
}

export const urlFoto = (id: string) => `/fotos/${id}`
export const urlFotoNota = (id: string) => `/api/nota-foto/${id}`
export const MAX_FOTOS = 20

// ------------------------------------------------------------------ Clientes

export type TipoDocumento = 'dpi' | 'pasaporte' | 'empresa'
export const TIPOS_DOCUMENTO: { valor: TipoDocumento; etiqueta: string }[] = [
  { valor: 'dpi', etiqueta: 'Persona con DPI' },
  { valor: 'pasaporte', etiqueta: 'Extranjero con pasaporte' },
  { valor: 'empresa', etiqueta: 'Empresa' },
]

/** Persona o empresa que le vende un auto al predio o que le compra uno. */
export interface Cliente {
  id: string
  tipoDoc: TipoDocumento
  /** En una empresa, su razón social */
  nombres: string
  apellidos: string
  /** CUI del DPI (13 dígitos) o número de pasaporte; vacío en una empresa */
  documento: string
  /** 8 dígitos sin espacios, o con + y código de país si es de otro país */
  telefono: string
  correo: string
  /** NIT sin guion (p. ej. 12345678K) o "CF" */
  nit: string
  direccion: string
  creado: number
}

export const nombreCliente = (c: Pick<Cliente, 'nombres' | 'apellidos'>) => `${c.nombres} ${c.apellidos}`.trim()

/**
 * Vehículo como lo devuelve la API, con sus totales ya calculados.
 * Los campos marcados «solo dueño» no le llegan a un vendedor: las pantallas los muestran solo con `useEsDueno()`.
 */
export interface Vehiculo {
  id: string
  marca: string
  /** Lo que la tarjeta de circulación llama línea: Corolla, Hilux */
  modelo: string
  /** LE, TRD, EX… o vacía */
  version: string
  anio: number
  carroceria: Carroceria
  placa: string
  modalidad: Modalidad
  ficha: FichaTecnica
  publicacion: Publicacion
  fase: Fase
  /** Días desde la compra hasta la venta (o hasta hoy si no se ha vendido) */
  dias: number
  fechaCompra: number
  /** Fecha en que terminó la preparación y se puso a la venta */
  fechaDisponible: number | null
  /** Precio que se pide. Si salió de la venta, el último que pedía */
  precioPedido: number | null
  venta: Venta | null
  /** Id de la foto de portada */
  portada: string | null

  /** Solo dueño. En consignación es lo acordado con el dueño del carro */
  precioCompra: number
  /** Solo dueño */
  totalGastos: number
  /** Solo dueño. Compra + gastos */
  costoTotal: number
  /** Solo dueño. Venta − costo total; null si no se ha vendido */
  ganancia: number | null
  /** Solo dueño. Cliente que le vendió (o dejó en consignación) el vehículo; null si se importó sin ese dato */
  proveedorId: string | null
}

export const nombreVehiculo = (v: Pick<Vehiculo, 'marca' | 'modelo' | 'version' | 'anio'>) => [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ')

export const DIA = 86_400_000

/** Días en el predio a partir de los cuales un vehículo necesita atención. */
export const DIAS_ALERTA = 60

/** Comisión sugerida al registrar una venta. */
export const COMISION_SUGERIDA = 0.015
