import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FaseReporte, Filtros, FiltrosClientes, FiltrosInventario } from '@/lib/filtros'
import { ErrorApi } from './cliente'
import * as api from './endpoints'
import type { AjustesInput, ClienteInput, CompraInput, FichaInput, GastoInput, Sesion, UsuarioInput, VentaInput } from './endpoints'
import { reducirFoto } from './fotos'
import { urlFoto, type Publicacion } from './tipos'

// ------------------------------------------------------------------ Sesión

export const yoQuery = () => queryOptions({ queryKey: ['yo'], queryFn: api.getYo, staleTime: Infinity, gcTime: Infinity })

/** Quién está usando el panel. Solo se usa dentro del panel, donde siempre hay alguien. */
export const useYo = () => useQuery(yoQuery()).data as Sesion
export const useEsDueno = () => useYo().rol === 'dueno'

/** Al entrar se olvida todo lo descargado por la sesión anterior. */
export function useEntrar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ correo, clave }: { correo: string; clave: string }) => api.entrar(correo, clave),
    onSuccess: async () => {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'yo' })
      await qc.refetchQueries({ queryKey: ['yo'] })
    },
  })
}

/** Se recarga la página: el siguiente en entrar puede ser otra persona y no debe quedar nada de la anterior. */
export const useSalir = () => useMutation({ mutationFn: api.salir, onSuccess: () => window.location.assign('/panel') })

export const useCambiarClave = () => useMutation({ mutationFn: (i: { actual: string; nueva: string }) => api.cambiarClave(i.actual, i.nueva) })

// ------------------------------------------------------------------ Resumen, inventario y reportes

export const resumenQuery = (f: Filtros) =>
  queryOptions({
    queryKey: ['resumen', f],
    queryFn: () => api.getResumen(f),
    placeholderData: keepPreviousData,
  })

export const inventarioQuery = (f: FiltrosInventario) =>
  queryOptions({
    queryKey: ['inventario', f],
    queryFn: () => api.getInventario(f),
    placeholderData: keepPreviousData,
  })

export const mesesReporteQuery = () =>
  queryOptions({
    queryKey: ['reporte', 'meses'],
    queryFn: () => api.getMesesReporte(),
    staleTime: Infinity,
  })

export const reporteMesQuery = (mes: string) =>
  queryOptions({
    queryKey: ['reporte', mes],
    queryFn: () => api.getReporteMes(mes),
    placeholderData: keepPreviousData,
  })

export const reporteInventarioQuery = (fase: FaseReporte) =>
  queryOptions({
    queryKey: ['inventario', 'reporte', fase],
    queryFn: () => api.getReporteInventario(fase),
    placeholderData: keepPreviousData,
  })

export const vehiculoQuery = (id: string) =>
  queryOptions({
    queryKey: ['vehiculo', id],
    queryFn: () => api.getVehiculo(id),
  })

/** Cualquier registro cambia el resumen, la lista, el detalle y el reporte: se vuelve a pedir lo que esté en pantalla. */
function useRegistro<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  const actualizar = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'yo' })
  return useMutation({
    mutationFn: fn,
    onSuccess: actualizar,
    // 409: alguien más cambió el carro mientras tanto. Se muestra cómo quedó.
    onError: (e) => (e instanceof ErrorApi && e.estado === 409 ? actualizar() : undefined),
  })
}

export const useRegistrarCompra = () => useRegistro((i: CompraInput) => api.registrarCompra(i))
export const useActualizarFicha = (id: string) => useRegistro((i: FichaInput) => api.actualizarFicha(id, i))
export const useGuardarPublicacion = (id: string) => useRegistro((i: Publicacion) => api.guardarPublicacion(id, i))
export const usePonerALaVenta = (id: string) => useRegistro((i: { fecha: number; precioPedido: number }) => api.ponerALaVenta(id, i))
export const useSacarDeVenta = (id: string) => useRegistro((fase: 'preparacion' | 'reparacion') => api.sacarDeVenta(id, fase))
export const useGuardarVenta = (id: string) =>
  useRegistro(({ motivo, ...i }: VentaInput & { motivo?: string }) => (motivo === undefined ? api.registrarVenta(id, i) : api.corregirVenta(id, { ...i, motivo })))
export const useAnularVenta = (id: string) => useRegistro((motivo: string) => api.anularVenta(id, motivo))
export const useAgregarGasto = (id: string) => useRegistro((i: GastoInput) => api.agregarGasto(id, i))
export const useAnularGasto = (id: string) => useRegistro((i: { gastoId: string; motivo: string }) => api.anularGasto(id, i.gastoId, i.motivo))
export const useAsignarCliente = (id: string, rol: 'proveedor' | 'comprador') => useRegistro((clienteId: string) => api.asignarCliente(id, rol, clienteId))
export const useAgregarNota = (id: string) =>
  useRegistro(async ({ texto, foto }: { texto: string; foto: File | null }) => api.agregarNota(id, texto, foto && (await reducirFoto(foto))))
export const useEliminarNota = (id: string) => useRegistro((notaId: string) => api.eliminarNota(id, notaId))

// ------------------------------------------------------------------ Fotos del vehículo

const noche = () => import('@/noche')

/**
 * Sube varias fotos, una tras otra. Si una falla, las anteriores ya quedaron guardadas.
 * Si el carro no tenía fotos, la primera es la portada y además se pasa a anochecer.
 */
export const useSubirFotos = (id: string, sinFotos: boolean, onAvance: (subidas: number) => void) => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (archivos: File[]) => {
      let subidas = 0
      let aviso = ''
      try {
        for (const archivo of archivos) {
          const foto = await api.subirFoto(id, await reducirFoto(archivo))
          if (sinFotos && subidas === 0)
            await noche()
              .then(async (n) => api.subirNoche(foto, await n.anochecerFoto(archivo)))
              .catch((e: unknown) => {
                aviso = `La portada quedó de día. ${e instanceof Error ? e.message : ''}`
              })
          onAvance(++subidas)
        }
      } finally {
        if (subidas) await api.publicar().catch(() => {})
      }
      return aviso
    },
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'vehiculo' || q.queryKey[0] === 'inventario' }),
  })
}
/** Pasa a anochecer una foto que ya estaba guardada. */
export const usePasarANoche = () =>
  useRegistro(async (foto: string) => {
    const original = await fetch(urlFoto(foto))
    if (!original.ok) throw new Error('No se pudo leer la foto. Revisa tu internet y vuelve a intentarlo.')
    await api.subirNoche(foto, await (await noche()).anochecerFoto(await original.blob()))
    return api.publicar()
  })
export const useQuitarNoche = () => useRegistro((foto: string) => api.quitarNoche(foto))
export const useSubirVuelta = (id: string) =>
  useRegistro(async (par: Blob) => {
    await api.subirVuelta(id, par)
    return api.publicar()
  })
export const useQuitarVuelta = (id: string) => useRegistro(() => api.quitarVuelta(id))
export const useQuitarFoto = (id: string) => useRegistro((foto: string) => api.quitarFoto(id, foto))
export const useUsarDePortada = (id: string) => useRegistro((foto: string) => api.usarDePortada(id, foto))

// ------------------------------------------------------------------ Clientes

export const clientesQuery = (f: FiltrosClientes) =>
  queryOptions({
    queryKey: ['clientes', f],
    queryFn: () => api.getClientes(f),
    placeholderData: keepPreviousData,
  })

export const buscarClientesQuery = (q: string) =>
  queryOptions({
    queryKey: ['clientes', 'buscar', q],
    queryFn: () => api.buscarClientes(q),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
  })

export const clienteQuery = (id: string) =>
  queryOptions({
    queryKey: ['cliente', id],
    queryFn: () => api.getCliente(id),
  })

/** Registra un cliente nuevo (sin id) o guarda los cambios de uno. */
export const useGuardarCliente = (id: string | null) => useRegistro((i: ClienteInput) => api.guardarCliente(id, i))

// ------------------------------------------------------------------ Ajustes

export const ajustesQuery = () => queryOptions({ queryKey: ['ajustes'], queryFn: api.getAjustes })
export const vendedoresQuery = () => queryOptions({ queryKey: ['vendedores'], queryFn: api.getVendedores })

export function useGuardarAjustes() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (i: AjustesInput) => api.guardarAjustes(i), onSuccess: () => qc.invalidateQueries() })
}
export const useGuardarUsuario = () => useRegistro((i: UsuarioInput) => api.guardarUsuario(i))
