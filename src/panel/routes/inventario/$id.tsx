import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronLeft, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAnularGasto, useAnularVenta, useAsignarCliente, useEsDueno, useSacarDeVenta, vehiculoQuery } from '@/api/queries'
import type { DetalleVehiculo } from '@/api/endpoints'
import {
  DIA,
  DIAS_ALERTA,
  etiquetaGasto,
  etiquetaModalidad,
  nombreVehiculo,
  type Cambio,
  type Cliente,
  type Fase,
  type Gasto,
} from '@/api/tipos'
import { ErrorFormulario } from '@/components/campo'
import { DialogoCliente, SelectorCliente, TarjetaCliente } from '@/components/clientes/clientes'
import { Anotaciones } from '@/components/inventario/anotaciones'
import { ErrorCarga, EsqueletoPagina } from '@/components/estados'
import { EtiquetaConsignacion, EtiquetaFase } from '@/components/inventario/fase'
import { Botones, Dialogo, DialogoALaVenta, DialogoFicha, DialogoGasto, DialogoMotivo, DialogoVenta } from '@/components/inventario/formularios'
import { Galeria } from '@/components/inventario/galeria'
import { DialogoPublicacion, EnElCatalogo } from '@/components/inventario/publicacion'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fmtDias, fmtEntero, fmtFecha, fmtFechaHora, fmtQ } from '@/lib/format'
import { listaInventario } from '@/lib/filtros'
import { mensajeDeError } from '@/lib/formulario'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/inventario/$id')({
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(vehiculoQuery(params.id))
  },
  component: Detalle,
})

type Dialogo = 'publicacion' | 'gasto' | 'a-la-venta' | 'preparacion' | 'reparacion' | 'venta' | 'anular-venta' | 'ficha' | 'proveedor' | 'comprador' | null

function Detalle() {
  const { id } = Route.useParams()
  const { data: v, isPending, isError, refetch } = useQuery(vehiculoQuery(id))
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const cerrar = (abierto: boolean) => !abierto && setDialogo(null)
  const dueno = useEsDueno()

  return (
    <>
      <Link
        to="/inventario"
        search={listaInventario()}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Inventario
      </Link>

      {isPending ? (
        <EsqueletoPagina tarjetas={0} bloques={['h-[72px]', 'h-[140px]', 'h-[220px]', 'h-[320px]']} />
      ) : isError ? (
        <ErrorCarga onReintentar={() => void refetch()} />
      ) : !v ? (
        <div className="rounded-lg border bg-card px-5 py-10 text-center">
          <h1 className="text-base font-semibold">No encontramos este vehículo</h1>
          <p className="mt-1 text-sm text-muted-foreground">Revisa la dirección o búscalo en el inventario.</p>
          <Link to="/inventario" className="mt-3 inline-block text-sm font-medium text-acento hover:underline">
            Volver al inventario
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-start md:gap-7">
            <Galeria v={v} />
            <div className="@container flex min-w-0 flex-1 flex-col gap-4">
              <Encabezado v={v} dueno={dueno} onAccion={setDialogo} />
              {dueno ? <Cuentas v={v} /> : <PrecioVendedor v={v} />}
              <Recorrido v={v} dueno={dueno} />
            </div>
          </div>
          <EnElCatalogo v={v} onEditar={dueno ? () => setDialogo('publicacion') : undefined} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Ficha v={v} onEditar={dueno ? () => setDialogo('ficha') : undefined} />
            {dueno ? <Clientes v={v} onCambiar={setDialogo} /> : <Anotaciones vehiculoId={v.id} notas={v.notas} />}
          </div>
          {dueno && (
            <>
              <Anotaciones vehiculoId={v.id} notas={v.notas} />
              <Gastos v={v} onAgregar={() => setDialogo('gasto')} />
              <Historial cambios={v.historial} />
            </>
          )}

          {/* Se montan solo al abrirse: cada vez empiezan con valores frescos. */}
          {dialogo === 'publicacion' && <DialogoPublicacion v={v} onCambio={cerrar} />}
          {dialogo === 'gasto' && <DialogoGasto vehiculo={v} abierto onCambio={cerrar} />}
          {dialogo === 'a-la-venta' && <DialogoALaVenta vehiculo={v} abierto onCambio={cerrar} />}
          {(dialogo === 'preparacion' || dialogo === 'reparacion') && <DialogoSacar v={v} a={dialogo} onCambio={cerrar} />}
          {dialogo === 'venta' && <DialogoVenta vehiculo={v} abierto onCambio={cerrar} />}
          {dialogo === 'anular-venta' && <DialogoAnularVenta v={v} onCambio={cerrar} />}
          {dialogo === 'ficha' && <DialogoFicha vehiculo={v} abierto onCambio={cerrar} />}
          {(dialogo === 'proveedor' || dialogo === 'comprador') && (
            <DialogoAsignar v={v} rol={dialogo} onCambio={cerrar} />
          )}
        </div>
      )}
    </>
  )
}

// ------------------------------------------------------------------ Encabezado

/** Qué estado puede tener un carro que no está a la venta, y cómo se dice el botón que lo pone ahí. */
const APARTE = [
  { fase: 'preparacion', boton: 'Pasar a preparación' },
  { fase: 'reparacion', boton: 'Pasar a reparación' },
] as const

function Encabezado({ v, dueno, onAccion }: { v: DetalleVehiculo; dueno: boolean; onAccion: (d: Dialogo) => void }) {
  const sacar = useSacarDeVenta(v.id)
  const enVenta = v.fase === 'disponible'
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:pb-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="ancha text-2xl font-light sm:text-3xl">{nombreVehiculo(v)}</h1>
          <EtiquetaFase fase={v.fase} />
          {v.modalidad === 'consignacion' && <EtiquetaConsignacion />}
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {[v.id, v.placa || 'Sin placa', v.carroceria, v.ficha.color].join(', ')}
        </p>
        {v.fase === 'disponible' && (
          <a
            href={`/carro/${v.id.toLowerCase()}`}
            target="_blank"
            rel="noopener"
            className="mt-1 inline-flex items-center gap-1 text-sm text-acento underline-offset-4 hover:underline"
          >
            Ver en el catálogo
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        {sacar.error && (
          <p role="alert" className="mt-1 text-xs font-medium text-bad-text">
            {mensajeDeError(sacar.error)}
          </p>
        )}
      </div>
      {dueno && (
        <div className="flex flex-wrap gap-2">
          {/* Si está publicado se pregunta antes, porque sale del catálogo. De preparación al taller y de regreso no cambia nada para el público. */}
          {v.fase !== 'vendido' &&
            APARTE.filter((x) => x.fase !== v.fase).map(({ fase, boton }) => (
              <Button key={fase} variant="outline" className="h-9" disabled={sacar.isPending} onClick={() => (enVenta ? onAccion(fase) : sacar.mutate(fase))}>
                {boton}
              </Button>
            ))}
          {(v.fase === 'preparacion' || v.fase === 'reparacion') && (
            <Button className="h-9" onClick={() => onAccion('a-la-venta')}>
              Poner a la venta
            </Button>
          )}
          {enVenta && (
            <>
              <Button variant="outline" className="h-9" onClick={() => onAccion('a-la-venta')}>
                Cambiar precio
              </Button>
              <Button className="h-9" onClick={() => onAccion('venta')}>
                Registrar venta
              </Button>
            </>
          )}
          {v.fase === 'vendido' && (
            <>
              <Button variant="outline" className="h-9" onClick={() => onAccion('anular-venta')}>
                Anular venta
              </Button>
              <Button variant="outline" className="h-9" onClick={() => onAccion('venta')}>
                Corregir venta
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Quita el carro del catálogo: se pregunta antes y se dice qué deja de verse. */
function DialogoSacar({ v, a, onCambio }: { v: DetalleVehiculo; a: 'preparacion' | 'reparacion'; onCambio: (abierto: boolean) => void }) {
  const sacar = useSacarDeVenta(v.id)
  return (
    <Dialogo
      abierto
      onCambio={onCambio}
      titulo={APARTE.find((x) => x.fase === a)!.boton}
      descripcion={`El carro sale del catálogo${v.vuelta ? ', y con él la vuelta que gira al bajar por la página' : ''}. Su precio de ${fmtQ(v.precioPedido ?? 0)} se guarda para cuando lo pongas otra vez a la venta.`}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          sacar.mutate(a, { onSuccess: () => onCambio(false) })
        }}
      >
        <ErrorFormulario mensaje={sacar.error ? mensajeDeError(sacar.error) : null} />
        <Botones guardando={sacar.isPending} texto="Quitar del catálogo" />
      </form>
    </Dialogo>
  )
}

function DialogoAnularVenta({ v, onCambio }: { v: DetalleVehiculo; onCambio: (abierto: boolean) => void }) {
  const anular = useAnularVenta(v.id)
  return (
    <DialogoMotivo
      titulo="Anular venta"
      descripcion="El vehículo vuelve a estar a la venta y su ganancia sale del resumen. También se anula la comisión."
      boton="Anular venta"
      anular={anular}
      onCambio={onCambio}
    />
  )
}

// ------------------------------------------------------------------ Cuentas del vehículo

function Celda({ etiqueta, children, nota }: { etiqueta: string; children: ReactNode; nota?: ReactNode }) {
  return (
    <div className="min-w-0 bg-card px-4 py-4 sm:px-5">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="ancha mt-1 text-[clamp(0.9rem,4.6vw,1.125rem)] leading-relaxed font-light sm:text-xl">{children}</dd>
      {nota && <dd className="mt-0.5 text-xs text-muted-foreground">{nota}</dd>}
    </div>
  )
}

/** Fuera de la venta el precio todavía no está, o es el último que pedía. */
const notaDelPrecio = (v: DetalleVehiculo) => (v.fase === 'disponible' ? undefined : v.precioPedido === null ? 'Se define al ponerlo a la venta' : 'El último que pedía')

/** Lo que ve un vendedor: el precio y los días. La API no le envía costos ni ganancia. */
function PrecioVendedor({ v }: { v: DetalleVehiculo }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border">
      {v.venta ? (
        <Celda etiqueta="Se vendió en" nota={fmtFecha(v.venta.fecha)}>
          {fmtQ(v.venta.precio)}
        </Celda>
      ) : (
        <Celda etiqueta="Precio" nota={notaDelPrecio(v)}>
          {v.precioPedido === null ? <span className="text-subtle-foreground">—</span> : fmtQ(v.precioPedido)}
        </Celda>
      )}
      <Celda etiqueta="En el predio">{fmtDias(v.dias)}</Celda>
    </dl>
  )
}

function Cuentas({ v }: { v: DetalleVehiculo }) {
  const nGastos = v.gastos.length
  const proyectada = v.precioPedido !== null ? v.precioPedido - v.costoTotal : null

  return (
    <section aria-labelledby="titulo-cuentas" className="overflow-hidden rounded-lg border bg-border">
      <h2 id="titulo-cuentas" className="sr-only">
        Cuentas del vehículo
      </h2>
      {/* gap-px sobre fondo de borde: líneas finas entre celdas en cualquier número de columnas */}
      <dl className="grid grid-cols-2 gap-px @4xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,1.3fr)]">
        <Celda etiqueta={v.modalidad === 'consignacion' ? 'Acordado con el dueño' : 'Compra'} nota={fmtFecha(v.fechaCompra)}>
          {fmtQ(v.precioCompra)}
        </Celda>
        <Celda etiqueta="Gastos" nota={nGastos === 1 ? '1 gasto' : `${nGastos} gastos`}>
          {fmtQ(v.totalGastos)}
        </Celda>
        <Celda etiqueta="Costo total" nota={v.modalidad === 'consignacion' ? 'Lo acordado más gastos' : 'Compra más gastos'}>
          {fmtQ(v.costoTotal)}
        </Celda>
        {v.venta ? (
          <Celda etiqueta="Venta" nota={fmtFecha(v.venta.fecha)}>
            {fmtQ(v.venta.precio)}
          </Celda>
        ) : (
          <Celda etiqueta="Precio pedido" nota={notaDelPrecio(v)}>
            {v.precioPedido === null ? <span className="text-subtle-foreground">—</span> : fmtQ(v.precioPedido)}
          </Celda>
        )}
        <div className="col-span-2 min-w-0 bg-card px-4 py-4 sm:px-5 @4xl:col-span-1 @4xl:bg-accent/50">
          {v.ganancia !== null ? (
            <>
              <dt className="text-sm text-muted-foreground">{v.ganancia < 0 ? 'Pérdida' : 'Ganancia'}</dt>
              <dd className={cn('ancha mt-1 text-kpi-sm font-light', v.ganancia < 0 && 'text-bad-text')}>
                {fmtQ(Math.abs(v.ganancia))}
              </dd>
              <dd className="mt-0.5 text-xs text-muted-foreground">Venta menos costo total</dd>
            </>
          ) : (
            <>
              <dt className="text-sm text-muted-foreground">Ganancia esperada</dt>
              <dd className={cn('ancha mt-1 text-kpi-sm font-light', proyectada !== null && proyectada < 0 && 'text-bad-text')}>
                {proyectada === null ? <span className="text-subtle-foreground">—</span> : fmtQ(proyectada)}
              </dd>
              <dd className="mt-0.5 text-xs text-muted-foreground">
                {proyectada === null ? 'Todavía no tiene precio' : 'Si se vende al precio pedido, sin contar comisión'}
              </dd>
            </>
          )}
        </div>
      </dl>
    </section>
  )
}

// ------------------------------------------------------------------ Recorrido (fases)

type EstadoPaso = 'hecho' | 'actual' | 'pendiente'

function Paso({
  n,
  titulo,
  estado,
  children,
}: {
  n: number
  titulo: string
  estado: EstadoPaso
  children: ReactNode
}) {
  const hecho = estado === 'hecho'
  return (
    <li className="relative min-w-0 pl-9 @2xl:pl-0">
      <div className="flex items-center gap-3 @max-2xl:absolute @max-2xl:top-0 @max-2xl:left-0">
        <span
          aria-hidden
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
            hecho && 'bg-primary text-primary-foreground',
            estado === 'actual' && 'border-2 border-acento text-acento',
            estado === 'pendiente' && 'border border-border-strong text-muted-foreground',
          )}
        >
          {n}
        </span>
        <span aria-hidden className={cn('h-px flex-1 @max-2xl:hidden', hecho ? 'bg-primary' : 'bg-border')} />
      </div>
      <h3 className={cn('text-sm font-semibold @2xl:mt-3', estado === 'pendiente' && 'text-muted-foreground')}>
        {titulo}
        {estado === 'actual' && <span className="font-normal text-acento">, en curso</span>}
        {estado === 'pendiente' && <span className="font-normal">, pendiente</span>}
      </h3>
      <div className="mt-1 text-sm text-muted-foreground">{children}</div>
    </li>
  )
}

function Recorrido({ v, dueno }: { v: DetalleVehiculo; dueno: boolean }) {
  const [ahora] = useState(() => Date.now())
  const finPrep = v.fechaDisponible ?? v.venta?.fecha ?? null
  const diasPrep = Math.max(0, Math.floor(((finPrep ?? ahora) - v.fechaCompra) / DIA))
  // Gastos de preparación: todo menos lo que se gasta para vender (publicidad y comisión).
  const gastosPrep = v.gastos
    .filter((g) => g.tipo !== 'comision' && g.tipo !== 'publicidad')
    .reduce((s, g) => s + g.monto, 0)
  const diasVenta =
    v.fechaDisponible !== null ? Math.max(0, Math.floor(((v.venta?.fecha ?? ahora) - v.fechaDisponible) / DIA)) : 0
  const atrasado = !v.venta && v.dias > DIAS_ALERTA
  const orden = ({ preparacion: 2, reparacion: 2, disponible: 3, vendido: 5 } satisfies Record<Fase, number>)[v.fase]
  const enTaller = v.fase === 'reparacion'
  const estado = (n: number): EstadoPaso => (n < orden ? 'hecho' : n === orden ? 'actual' : 'pendiente')

  return (
    <Panel titulo="Recorrido" descripcion={v.modalidad === 'consignacion' ? 'Desde que ingresó hasta que se vende.' : 'Desde que se compró hasta que se vende.'}>
      <ol className="grid gap-5 @2xl:grid-cols-4 @2xl:gap-3">
        <Paso n={1} titulo={v.modalidad === 'consignacion' ? 'Ingreso en consignación' : 'Compra'} estado="hecho">
          <p>{fmtFecha(v.fechaCompra)}</p>
          {dueno && <p>{fmtQ(v.precioCompra)}</p>}
        </Paso>
        <Paso n={2} titulo={enTaller ? 'Reparación' : 'Preparación'} estado={estado(2)}>
          <p>{finPrep !== null ? `${fmtDias(diasPrep)}, hasta el ${fmtFecha(finPrep)}` : `${fmtDias(diasPrep)} hasta hoy`}</p>
          {dueno && <p>{fmtQ(gastosPrep)} en gastos</p>}
        </Paso>
        <Paso n={3} titulo="A la venta" estado={estado(3)}>
          {v.fechaDisponible !== null ? (
            <>
              <p>Desde el {fmtFecha(v.fechaDisponible)}</p>
              <p className={cn(atrasado && 'font-medium text-bad-text')}>
                {v.venta ? `Se vendió en ${fmtDias(diasVenta)}` : `${fmtDias(diasVenta)} esperando comprador`}
              </p>
            </>
          ) : (
            <p>Cuando termine la {enTaller ? 'reparación' : 'preparación'}</p>
          )}
        </Paso>
        <Paso n={4} titulo="Venta" estado={estado(4)}>
          {v.venta ? (
            <>
              <p>
                {fmtFecha(v.venta.fecha)}, {fmtQ(v.venta.precio)}
              </p>
              <p>
                {v.venta.vendedor}, {v.venta.formaPago.toLowerCase()}
              </p>
            </>
          ) : (
            <p>{fmtDias(v.dias)} desde el ingreso</p>
          )}
        </Paso>
      </ol>
    </Panel>
  )
}

// ------------------------------------------------------------------ Ficha técnica

function Ficha({ v, onEditar }: { v: DetalleVehiculo; onEditar?: () => void }) {
  const sinDato = (t: string) => t || <span className="text-subtle-foreground">Sin registrar</span>
  const filas: [string, ReactNode][] = [
    ['Marca', v.marca],
    ['Línea', v.modelo],
    ['Versión', sinDato(v.version)],
    ['Año', v.anio],
    ['Carrocería', v.carroceria],
    ['Color', v.ficha.color],
    ['Motor', sinDato(v.ficha.motor)],
    ['Cilindros', sinDato(v.ficha.cilindros ? String(v.ficha.cilindros) : '')],
    ['Caja', `${v.ficha.transmision}${v.ficha.cuatroPorCuatro ? ' 4x4' : ''}`],
    ['Combustible', v.ficha.combustible],
    ['Kilometraje', v.ficha.kilometraje === null ? sinDato('') : `${fmtEntero(v.ficha.kilometraje)} km`],
    ['Puertas', sinDato(v.ficha.puertas ? String(v.ficha.puertas) : '')],
    ['Asientos', sinDato(v.ficha.asientos ? String(v.ficha.asientos) : '')],
    ['Uso', sinDato(v.ficha.uso)],
    ['Placa', sinDato(v.placa)],
    ['VIN', <span className="tracking-wide">{sinDato(v.ficha.vin)}</span>],
    ['Número de motor', sinDato(v.ficha.numeroMotor)],
    ['Modalidad', etiquetaModalidad(v.modalidad)],
  ]
  return (
    <Panel
      titulo="Ficha técnica"
      acciones={
        onEditar && (
          <Button variant="outline" className="h-9" onClick={onEditar}>
            <Pencil aria-hidden />
            Editar
          </Button>
        )
      }
    >
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {filas.map(([k, val]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 border-b py-2 text-sm">
            <dt className="shrink-0 text-muted-foreground">{k}</dt>
            <dd className="min-w-0 truncate text-right font-medium">{val}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  )
}

// ------------------------------------------------------------------ Clientes del vehículo

function Clientes({ v, onCambiar }: { v: DetalleVehiculo; onCambiar: (d: Dialogo) => void }) {
  const consignacion = v.modalidad === 'consignacion'
  const cambiar = (rol: 'proveedor' | 'comprador', hay: boolean) => (
    <Button variant="link" className="h-auto p-0 text-sm" onClick={() => onCambiar(rol)}>
      {hay ? 'Cambiar' : 'Asignar'}
    </Button>
  )
  return (
    <Panel titulo="Clientes">
      <div className="flex flex-col gap-5">
        <TarjetaCliente
          rol={consignacion ? 'Dueño (en consignación)' : 'Se le compró a'}
          cliente={v.proveedor}
          vacio="Sin registrar."
          accion={cambiar('proveedor', !!v.proveedor)}
        />
        <div className="border-t pt-5">
          <TarjetaCliente
            rol="Lo compró"
            cliente={v.comprador}
            vacio={v.venta ? 'Sin registrar.' : 'Todavía no se vende. El comprador se elige al registrar la venta.'}
            accion={v.venta ? cambiar('comprador', !!v.comprador) : undefined}
          />
        </div>
      </div>
    </Panel>
  )
}

function DialogoAsignar({
  v,
  rol,
  onCambio,
}: {
  v: DetalleVehiculo
  rol: 'proveedor' | 'comprador'
  onCambio: (abierto: boolean) => void
}) {
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [editar, setEditar] = useState(false)
  const asignar = useAsignarCliente(v.id, rol)
  const actual = rol === 'proveedor' ? v.proveedor : v.comprador
  const etiqueta = rol === 'comprador' ? 'Comprador' : v.modalidad === 'consignacion' ? 'Dueño del vehículo' : 'Se le compró a'

  return (
    <Dialogo
      abierto
      onCambio={onCambio}
      titulo={rol === 'comprador' ? 'Cambiar comprador' : v.modalidad === 'consignacion' ? 'Cambiar dueño' : 'Cambiar a quién se le compró'}
      descripcion={actual ? `Ahora está registrado: ${actual.nombres} ${actual.apellidos}.` : 'Busca al cliente o regístralo.'}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (cliente) asignar.mutate(cliente.id, { onSuccess: () => onCambio(false) })
        }}
      >
        <SelectorCliente id={`asignar-${rol}`} etiqueta={etiqueta} valor={cliente} onCambio={setCliente} />
        {actual && (
          <Button type="button" variant="link" className="h-auto self-start p-0 text-sm" onClick={() => setEditar(true)}>
            O corrige los datos de {actual.nombres}
          </Button>
        )}
        {asignar.error && (
          <p role="alert" className="text-sm text-bad-text">
            {mensajeDeError(asignar.error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-9" onClick={() => onCambio(false)}>
            Cancelar
          </Button>
          <Button type="submit" className="h-9" disabled={!cliente || asignar.isPending}>
            {asignar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
        </div>
      </form>
      {editar && actual && <DialogoCliente cliente={actual} abierto onCambio={(a) => !a && onCambio(false)} />}
    </Dialogo>
  )
}

// ------------------------------------------------------------------ Gastos

function Gastos({ v, onAgregar }: { v: DetalleVehiculo; onAgregar: () => void }) {
  const [porAnular, setPorAnular] = useState<Gasto | null>(null)
  const gastos = [...v.gastos].reverse()

  return (
    <Panel
      titulo="Gastos"
      descripcion="Todo lo que se ha gastado en este vehículo, además de la compra."
      acciones={
        <Button variant="outline" className="h-9" onClick={onAgregar}>
          <Plus aria-hidden />
          Agregar gasto
        </Button>
      }
    >
      {gastos.length === 0 ? (
        <p className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Todavía no hay gastos. Registra aquí reparaciones, trámites o publicidad.
        </p>
      ) : (
        <div className="-mx-5">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Fecha</TableHead>
                <TableHead>Gasto</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="w-0 pr-5">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {gastos.map((g) => (
                <TableRow key={g.id}>
                  <TableCell className="pl-5 whitespace-nowrap text-muted-foreground">{fmtFecha(g.fecha)}</TableCell>
                  <TableCell>
                    <span className="block font-medium">{etiquetaGasto(g.tipo)}</span>
                    {g.descripcion && g.descripcion !== etiquetaGasto(g.tipo) && (
                      <span className="block text-xs text-muted-foreground">{g.descripcion}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{fmtQ(g.monto)}</TableCell>
                  <TableCell className="pr-5 text-right whitespace-nowrap">
                    {!g.deVenta && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Anular gasto: ${g.descripcion || etiquetaGasto(g.tipo)}, ${fmtQ(g.monto)}`}
                        onClick={() => setPorAnular(g)}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell className="pl-5 font-semibold" colSpan={2}>
                  Total de gastos
                </TableCell>
                <TableCell className="text-right font-semibold">{fmtQ(v.totalGastos)}</TableCell>
                <TableCell className="pr-5" />
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      )}
      {porAnular && <DialogoAnularGasto v={v} gasto={porAnular} onCambio={(a) => !a && setPorAnular(null)} />}
    </Panel>
  )
}

function DialogoAnularGasto({ v, gasto, onCambio }: { v: DetalleVehiculo; gasto: Gasto; onCambio: (abierto: boolean) => void }) {
  const anular = useAnularGasto(v.id)
  return (
    <DialogoMotivo
      titulo="Anular gasto"
      descripcion={`${etiquetaGasto(gasto.tipo)} de ${fmtQ(gasto.monto)}, del ${fmtFecha(gasto.fecha)}. Deja de contar en el costo y queda en el historial.`}
      boton="Anular gasto"
      anular={{ ...anular, mutateAsync: (motivo) => anular.mutateAsync({ gastoId: gasto.id, motivo }) }}
      onCambio={onCambio}
    />
  )
}

// ------------------------------------------------------------------ Historial

function Historial({ cambios }: { cambios: Cambio[] }) {
  const [todos, setTodos] = useState(false)
  if (!cambios.length) return null
  const visibles = todos ? cambios : cambios.slice(0, 6)
  return (
    <Panel titulo="Historial" descripcion="Quién hizo cada cambio y cuándo. Nadie lo puede editar.">
      <ol className="divide-y">
        {visibles.map((c) => (
          <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5 py-2 text-sm first:pt-0">
            <span className="min-w-0">{c.texto}</span>
            <span className="text-xs text-muted-foreground">
              {c.autor ?? 'Sistema'}, {fmtFechaHora(c.fecha)}
            </span>
          </li>
        ))}
      </ol>
      {cambios.length > visibles.length && (
        <Button variant="link" className="mt-2 h-auto p-0 text-sm" onClick={() => setTodos(true)}>
          Ver los {cambios.length} cambios
        </Button>
      )}
    </Panel>
  )
}
