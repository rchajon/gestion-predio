/**
 * Lo que las pantallas le piden a la API: totales ya calculados y listas paginadas.
 * Las reglas y las cuentas viven en la base de datos (base/funciones.sql).
 */

import type { FaseReporte, Filtros, FiltrosClientes, FiltrosInventario } from '@/lib/filtros'
import type { Hoja } from '@/lib/hojas'
import { hayQueEntrar, marcarAbierta } from '@/lib/sesion'
import type { DatosCliente } from '@/lib/validar'
import { ErrorApi, llamar } from './cliente'
import {
  DIAS_ALERTA,
  etiquetaFase,
  etiquetaGasto,
  type Cambio,
  type Carroceria,
  type Cliente,
  type Fase,
  type FichaTecnica,
  type FormaPago,
  type Foto,
  type Gasto,
  type Modalidad,
  type Nota,
  type Publicacion,
  type Rol,
  type TipoGasto,
  type Usuario,
  type Vehiculo,
} from './tipos'

// ------------------------------------------------------------------ Sesión

export interface Sesion extends Usuario {
  predio: string
}

/** Quién está en el panel, o null si hay que entrar. */
export async function getYo(): Promise<Sesion | null> {
  try {
    if (await hayQueEntrar()) {
      await llamar('salir')
      return null
    }
    const yo = await llamar<Sesion>('yo')
    marcarAbierta()
    return yo
  } catch (e) {
    if (e instanceof ErrorApi && e.estado === 401) return null
    throw e
  }
}
export async function entrar(correo: string, clave: string) {
  await llamar<Usuario>('entrar', { correo, clave })
  marcarAbierta()
}
export const salir = () => llamar('salir')
export const cambiarClave = (actual: string, nueva: string) => llamar('cambiar_clave', { actual, nueva })

// ------------------------------------------------------------------ Resumen

export interface Totales {
  /** Dinero que entró por autos vendidos */
  ventas: number
  /** Compras de autos + todos los demás gastos */
  gastos: number
  /** Lo pagado por los autos: al comprarlos o, en consignación, al venderlos */
  compras: number
  otrosGastos: number
  /** Ventas menos el costo total de los autos vendidos */
  ganancia: number
  vendidos: number
  /** Costo total (compra + gastos) de los autos vendidos */
  costoVendidos: number
  /** Autos propios comprados: los de consignación no se compran */
  comprados: number
}

export interface FilaVendido {
  id: string
  nombre: string
  placa: string
  fecha: number
  precio: number
  costo: number
  ganancia: number
  dias: number
}

export interface FilaSinVender {
  id: string
  nombre: string
  placa: string
  fase: Fase
  dias: number
  costo: number
}

interface GastoDeTipo {
  clave: TipoGasto | 'compra'
  etiqueta: string
  monto: number
}

export interface ResumenData {
  periodo: { rango: Filtros['rango']; desde: number; hasta: number; comparacion: string }
  actual: Totales
  anterior: Totales
  /** Mes a mes; si el período es corto, se completan los últimos 6 meses */
  meses: { mes: number; ganancia: number; compras: number; otrosGastos: number; vendidos: number }[]
  mesesExtendidos: boolean
  gastosPorTipo: GastoDeTipo[]
  masRentables: FilaVendido[]
  menosRentables: FilaVendido[]
  sinVender: {
    /** Dinero que puso el predio: lo acordado en consignación no cuenta */
    invertido: number
    unidades: number
    enPreparacion: number
    enReparacion: number
    aLaVenta: number
    atrasados: { unidades: number; invertido: number }
    listaAtrasados: FilaSinVender[]
  }
}

const conEtiqueta = <T extends { gastosPorTipo: GastoDeTipo[] }>(r: T): T => ({
  ...r,
  gastosPorTipo: r.gastosPorTipo.map((g) => ({ ...g, etiqueta: g.clave === 'compra' ? 'Compra de vehículos' : etiquetaGasto(g.clave) })),
})

export const getResumen = async (f: Filtros) => conEtiqueta(await llamar<ResumenData>('resumen', f))

// ------------------------------------------------------------------ Inventario

export interface InventarioData {
  filas: Vehiculo[]
  total: number
  pagina: number
  paginas: number
  conteos: Record<'todos' | 'predio' | Fase, number>
}

/** Detalle: el vehículo con todo lo que se ha registrado sobre él. */
export interface DetalleVehiculo extends Vehiculo {
  fotos: Foto[]
  /** Archivo de la vuelta al carro, si tiene (ver src/vuelta.ts) */
  vuelta: string | null
  notas: Nota[]
  comprador: Cliente | null
  /** Solo dueño */
  proveedor: Cliente | null
  /** Solo dueño */
  gastos: Gasto[]
  /** Solo dueño */
  historial: Cambio[]
}

export const getInventario = ({ fase, orden, q, pagina }: FiltrosInventario) => llamar<InventarioData>('inventario', { fase, orden, q, pagina })
export const getVehiculo = (id: string) => llamar<DetalleVehiculo | null>('vehiculo', { id })

export interface FichaInput {
  marca: string
  modelo: string
  version: string
  anio: number
  carroceria: Carroceria
  placa: string
  modalidad: Modalidad
  ficha: FichaTecnica
  /** Para corregir lo que se escribió al ingresarlo; queda en el historial */
  precioCompra?: number
}
export interface CompraInput extends FichaInput {
  fechaCompra: number
  precioCompra: number
  proveedorId: string
}
export interface GastoInput {
  fecha: number
  tipo: TipoGasto
  descripcion: string
  monto: number
}
export interface VentaInput {
  fecha: number
  precio: number
  vendedorId: number
  formaPago: FormaPago
  comision: number
  compradorId: string
}

export const registrarCompra = async (i: CompraInput) => (await llamar<{ id: string }>('registrar_compra', i)).id
export const actualizarFicha = (id: string, i: FichaInput) => llamar('actualizar_ficha', { id, ...i })
export const ponerALaVenta = (id: string, i: { fecha: number; precioPedido: number }) => llamar('a_la_venta', { id, ...i })
/** Sale del catálogo, pero conserva el precio que pedía. */
export const sacarDeVenta = (id: string, fase: 'preparacion' | 'reparacion') => llamar('sacar_de_venta', { id, fase })
export const registrarVenta = (id: string, i: VentaInput) => llamar('registrar_venta', { id, ...i })
export const corregirVenta = (id: string, i: VentaInput & { motivo: string }) => llamar('corregir_venta', { id, ...i })
export const anularVenta = (id: string, motivo: string) => llamar('anular_venta', { id, motivo })
export const agregarGasto = (id: string, i: GastoInput) => llamar('agregar_gasto', { id, ...i })
export const anularGasto = (id: string, gastoId: string, motivo: string) => llamar('anular_gasto', { id, gastoId, motivo })
/** Cambia el cliente que le vendió el auto al predio o el que lo compró. */
export const asignarCliente = (id: string, rol: 'proveedor' | 'comprador', clienteId: string) => llamar('asignar_cliente', { id, rol, clienteId })

export function agregarNota(id: string, texto: string, foto: Blob | null) {
  const datos = new FormData()
  datos.set('texto', texto)
  if (foto) datos.set('foto', foto)
  return llamar(`agregar_nota/${id}`, datos)
}
export const eliminarNota = (id: string, notaId: string) => llamar('eliminar_nota', { id, notaId })

/** Responde con el id de la foto nueva. */
export const subirFoto = async (id: string, foto: Blob) => (await llamar<{ id: string }>(`subir-foto/${id}`, foto)).id
export const quitarFoto = (id: string, foto: string) => llamar('quitar_foto', { id, foto })
export const usarDePortada = (id: string, foto: string) => llamar('portada', { id, foto })
/** Actualiza el catálogo público. Se pide una sola vez al terminar de subir fotos. */
export const publicar = () => llamar('publicar')

/** `par`: la foto de anochecer en sus dos tamaños (ver src/par.ts). La original se queda guardada. */
export const subirNoche = (foto: string, par: Blob) => llamar(`subir-noche/${foto}`, par)
export const quitarNoche = (foto: string) => llamar('quitar_noche', { foto })
export const subirVuelta = (id: string, par: Blob) => llamar(`subir-vuelta/${id}`, par)
export const quitarVuelta = (id: string) => llamar('quitar_vuelta', { id })
export const guardarPublicacion = (id: string, i: Publicacion) => llamar('guardar_publicacion', { id, ...i })

// ------------------------------------------------------------------ Reporte de inventario

export interface FilaReporteInventario {
  id: string
  nombre: string
  detalle: string
  modalidad: Modalidad
  dias: number
  costo: number
  pedido: number | null
  ganancia: number | null
}

/** Sumas de un grupo de autos. La ganancia esperada solo cuenta los que ya tienen precio. */
export interface SumaInventario {
  unidades: number
  costo: number
  pedido: number
  ganancia: number
  sinPrecio: number
}

export interface ReporteInventarioData {
  fecha: number
  fase: FaseReporte
  /** Autos del predio: su costo sí es dinero que puso el predio */
  propios: SumaInventario
  /** En consignación: el costo es lo acordado con el dueño, que se paga al vender */
  consignacion: SumaInventario
  porFase: { etiqueta: string; unidades: number }[]
  porDias: { etiqueta: string; unidades: number; alerta: boolean }[]
  grupos: { fase: Fase; etiqueta: string; filas: FilaReporteInventario[]; total: SumaInventario }[]
}

interface FilaCruda extends Omit<FilaReporteInventario, 'detalle' | 'ganancia'> {
  fase: Fase
  placa: string
  color: string
  kilometraje: number | null
}

function sumar(filas: FilaCruda[]): SumaInventario {
  const s = { unidades: filas.length, costo: 0, pedido: 0, ganancia: 0, sinPrecio: 0 }
  for (const f of filas) {
    s.costo += f.costo
    if (f.pedido === null) s.sinPrecio++
    else {
      s.pedido += f.pedido
      s.ganancia += f.pedido - f.costo
    }
  }
  return s
}

export async function getReporteInventario(fase: FaseReporte): Promise<ReporteInventarioData> {
  const { fecha, filas } = await llamar<{ fecha: number; filas: FilaCruda[] }>('reporte_inventario', { fase })
  // El taller solo sale en el reporte de todo el predio cuando tiene algún carro.
  const fases: Fase[] = fase === 'predio' ? (['preparacion', 'reparacion', 'disponible'] as const).filter((f) => f !== 'reparacion' || filas.some((x) => x.fase === f)) : [fase]
  const contar = (cumple: (f: FilaCruda) => boolean) => filas.filter(cumple).length

  return {
    fecha,
    fase,
    propios: sumar(filas.filter((f) => f.modalidad === 'propio')),
    consignacion: sumar(filas.filter((f) => f.modalidad === 'consignacion')),
    porFase: fases.map((f) => ({ etiqueta: etiquetaFase(f), unidades: contar((x) => x.fase === f) })),
    porDias: [
      { etiqueta: '0 a 30 días', unidades: contar((f) => f.dias <= 30), alerta: false },
      { etiqueta: `31 a ${DIAS_ALERTA} días`, unidades: contar((f) => f.dias > 30 && f.dias <= DIAS_ALERTA), alerta: false },
      { etiqueta: `Más de ${DIAS_ALERTA} días`, unidades: contar((f) => f.dias > DIAS_ALERTA), alerta: true },
    ],
    grupos: fases.map((f) => {
      const grupo = filas.filter((x) => x.fase === f)
      return {
        fase: f,
        etiqueta: etiquetaFase(f),
        total: sumar(grupo),
        filas: grupo.map((x) => ({
          id: x.id,
          nombre: x.nombre,
          detalle: [x.placa || 'Sin placa', x.color, ...(x.kilometraje === null ? [] : [`${x.kilometraje.toLocaleString('es-GT')} km`])].join(', '),
          modalidad: x.modalidad,
          dias: x.dias,
          costo: x.costo,
          pedido: x.pedido,
          ganancia: x.pedido === null ? null : x.pedido - x.costo,
        })),
      }
    }),
  }
}

// ------------------------------------------------------------------ Reporte mensual

export interface FilaReporteVendido {
  id: string
  nombre: string
  placa: string
  fecha: number
  precio: number
  costo: number
  ganancia: number
}

export interface FilaReporteAtrasado {
  id: string
  nombre: string
  placa: string
  dias: number
  costo: number
}

export interface ReporteMesData {
  /** Primer día del mes */
  mes: number
  desde: number
  hasta: number
  /** false si el mes aún no termina (el reporte llega hasta hoy) */
  completo: boolean
  actual: Totales
  anterior: Totales
  /** Ganancia de los últimos 6 meses, terminando en el mes del reporte */
  meses: { mes: number; ganancia: number }[]
  gastosPorTipo: GastoDeTipo[]
  vendidos: FilaReporteVendido[]
  /** Autos en el predio al cierre del mes */
  predio: { unidades: number; invertido: number; atrasados: FilaReporteAtrasado[]; totalAtrasados: number }
  generado: number
}

/** Meses con datos, del más reciente al más antiguo, como 'AAAA-MM'. */
export const getMesesReporte = () => llamar<string[]>('meses_reporte')
export const getReporteMes = async (mes: string) => conEtiqueta(await llamar<ReporteMesData>('reporte_mes', { mes }))

// ------------------------------------------------------------------ Clientes

export type ClienteInput = DatosCliente

export interface FilaCliente extends Cliente {
  /** Cuántos autos le vendió (o dejó en consignación) al predio, cuánto suman y cómo se llama uno de ellos */
  vendio: number
  /** null si quien mira es un vendedor: es un costo */
  vendioMonto: number | null
  vendioAuto: string | null
  /** Lo mismo, de los que le compró al predio */
  compro: number
  comproMonto: number
  comproAuto: string | null
  /** Fecha del último negocio con el predio */
  ultimo: number
}

export interface ClientesData {
  filas: FilaCliente[]
  total: number
  pagina: number
  paginas: number
  conteos: Record<FiltrosClientes['tipo'], number>
}

export interface NegocioCliente {
  vehiculoId: string
  vehiculo: string
  tipo: 'vendio' | 'compro'
  modalidad: Modalidad
  fecha: number
  /** null si es un costo y quien mira es un vendedor */
  monto: number | null
}

export interface DetalleCliente extends Cliente {
  negocios: NegocioCliente[]
}

export const getClientes = (f: FiltrosClientes) => llamar<ClientesData>('clientes', f)
/** Búsqueda corta para elegir un cliente dentro de un formulario. */
export const buscarClientes = (q: string) => llamar<Cliente[]>('buscar_clientes', { q })
export const getCliente = (id: string) => llamar<DetalleCliente | null>('cliente', { id })
export const guardarCliente = (id: string | null, i: ClienteInput) => llamar<Cliente>('guardar_cliente', { id, ...i })

// ------------------------------------------------------------------ Ajustes

export interface AjustesInput {
  nombre: string
  direccion: string
  /** Su punto en Google Maps o Waze; vacío: se busca la dirección */
  mapa: string
  horario: string
  correo: string
  /** Con código de país: 502XXXXXXXX. Ahí llegan las preguntas del catálogo */
  whatsapp: string
  whatsappOtro: string
  /** A dónde escribe quien le quiere vender su carro al predio */
  whatsappCompra: string
  /** Nombre de la cuenta, sin @ */
  tiktok: string
  /** Como lo dice TikTok: 109.5K */
  /** Las otras redes: el enlace de la cuenta o su nombre. Se guarda la dirección completa */
  facebook: string
  instagram: string
  youtube: string
  /** El catálogo enseña la placa y el VIN */
  verPlaca: boolean
  /** Con datos de muestra, a quién le escriben los botones de WhatsApp. Vacío: WhatsApp pregunta */
  whatsappPrueba: string
}
export interface AjustesData extends AjustesInput {
  equipo: Usuario[]
  /** Datos de muestra: los botones de WhatsApp no le escriben al predio */
  ejemplo: boolean
  espacio: { fotos: number; vueltas: number; bytes: number }
}
export interface UsuarioInput {
  id?: number
  nombre: string
  correo: string
  rol: Rol
  activo: boolean
  /** Vacía: se queda la que tiene */
  clave: string
}

export const getAjustes = () => llamar<AjustesData>('ajustes')
export const guardarAjustes = (i: AjustesInput) => llamar('guardar_ajustes', i)
export const guardarUsuario = (i: UsuarioInput) => llamar('guardar_usuario', i)
/** Quienes pueden aparecer como vendedores en una venta. */
export const getVendedores = () => llamar<{ id: number; nombre: string }[]>('vendedores')

/** `repetidos`: los clientes que ya estaban y no se tocaron. */
export const importar = (tipo: 'carros' | 'clientes', hoja: Hoja) => llamar<{ nuevos: number; repetidos?: number }>('importar', { tipo, hoja })
