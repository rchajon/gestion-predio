import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, stripSearchParams, useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Search, UserPlus } from 'lucide-react'
import type { FilaCliente } from '@/api/endpoints'
import { clientesQuery } from '@/api/queries'
import { nombreCliente } from '@/api/tipos'
import { DialogoCliente } from '@/components/clientes/clientes'
import { ErrorCarga, EsqueletoPagina, SinDatos } from '@/components/estados'
import { FiltroSelect } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Ver } from '@/components/ver'
import { CLIENTES_DEFAULT, ORDENES_CLIENTES, POR_PAGINA, TIPOS_CLIENTE, validarClientes, type FiltrosClientes, type OrdenClientes } from '@/lib/filtros'
import { fmtEntero, fmtFecha, fmtQ } from '@/lib/format'
import { fmtDocumento, fmtTelefono } from '@/lib/validar'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/clientes/')({
  validateSearch: validarClientes,
  search: { middlewares: [stripSearchParams(CLIENTES_DEFAULT)] },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) => {
    void context.queryClient.prefetchQuery(clientesQuery(deps))
  },
  component: Clientes,
})

function Clientes() {
  const filtros = Route.useSearch()
  const navigate = useNavigate({ from: '/clientes/' })
  const [nuevo, setNuevo] = useState(false)
  const { data, isPending, isError, refetch, isPlaceholderData } = useQuery(clientesQuery(filtros))

  const cambiar = (parcial: Partial<FiltrosClientes>) =>
    navigate({ search: (prev) => ({ ...prev, pagina: 1, ...parcial }), replace: true })

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="ancha text-2xl font-light sm:text-3xl">Clientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Quienes te compraron un auto y quienes te vendieron uno.</p>
        </div>
        <Button className="h-9" onClick={() => setNuevo(true)}>
          <UserPlus aria-hidden />
          Registrar cliente
        </Button>
        {nuevo && (
          <DialogoCliente
            abierto
            onCambio={setNuevo}
            onGuardado={(c) => void navigate({ to: '/clientes/$id', params: { id: c.id } })}
          />
        )}
      </div>

      <nav aria-label="Tipo de cliente" className="-mb-px flex gap-5 overflow-x-auto border-b">
        {TIPOS_CLIENTE.map((t) => {
          const activa = filtros.tipo === t.valor
          return (
            <Link
              key={t.valor}
              from="/clientes/"
              to="."
              search={(prev) => ({ ...prev, tipo: t.valor, pagina: 1 })}
              replace
              aria-current={activa ? 'page' : undefined}
              className={cn(
                'shrink-0 border-b-2 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
                activa ? 'border-acento text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t.etiqueta}
              {data && <span className="ml-1.5 font-normal text-muted-foreground">{fmtEntero(data.conteos[t.valor])}</span>}
            </Link>
          )
        })}
      </nav>

      <div role="group" aria-label="Buscar y ordenar" className="mt-4 mb-4 grid gap-3 sm:flex sm:flex-wrap sm:items-end">
        <Buscador valor={filtros.q} onCambio={(q) => cambiar({ q })} />
        <FiltroSelect etiqueta="Ordenar por" valor={filtros.orden} opciones={ORDENES_CLIENTES} onCambio={(v) => cambiar({ orden: v as OrdenClientes })} />
      </div>

      {isPending ? (
        <EsqueletoPagina tarjetas={0} bloques={['h-[760px]']} />
      ) : isError ? (
        <ErrorCarga onReintentar={() => void refetch()} />
      ) : data.total === 0 ? (
        <SinDatos>
          {filtros.q ? `Nadie coincide con “${filtros.q}”. Revisa la búsqueda o cambia de pestaña.` : 'No hay clientes en esta pestaña.'}
        </SinDatos>
      ) : (
        <div
          aria-busy={isPlaceholderData}
          className={cn('rounded-lg border bg-card transition-opacity', isPlaceholderData && 'opacity-60')}
        >
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Cliente</TableHead>
                <TableHead className="max-lg:hidden">Teléfono</TableHead>
                <TableHead className="text-right max-sm:hidden">Te compró</TableHead>
                <TableHead className="text-right max-sm:hidden">Te vendió</TableHead>
                <TableHead className="text-right max-md:hidden">Último negocio</TableHead>
                <TableHead className="w-0 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.filas.map((c) => (
                <TableRow key={c.id} className="group relative hover:bg-accent/60">
                  <TableCell className="min-w-44 py-2.5 pl-4 whitespace-normal">
                    <Link
                      to="/clientes/$id"
                      params={{ id: c.id }}
                      className="font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                      {nombreCliente(c)}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {fmtDocumento(c)}
                      <span className="lg:hidden">, tel. {fmtTelefono(c.telefono)}</span>
                    </span>
                    {/* En el celular no caben las columnas: los montos van debajo del nombre. */}
                    <span className="mt-2 block sm:hidden">
                      {negociosDe(c).map(
                        (x) =>
                          x.n > 0 && (
                            <span key={x.titulo} className="flex items-baseline justify-between gap-3 py-0.5">
                              <span className="min-w-0 text-xs text-muted-foreground">
                                {x.titulo} {cualesAutos(x)}
                              </span>
                              {x.monto !== null && <span className="font-medium whitespace-nowrap">{fmtQ(x.monto)}</span>}
                            </span>
                          ),
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="max-lg:hidden">{fmtTelefono(c.telefono)}</TableCell>
                  {negociosDe(c).map((x) => (
                    <TableCell key={x.titulo} className="text-right max-sm:hidden">
                      {x.n === 0 ? (
                        <span className="text-subtle-foreground">—</span>
                      ) : (
                        <>
                          {x.monto !== null && <span className="block font-medium">{fmtQ(x.monto)}</span>}
                          <span className="block text-xs text-muted-foreground">{cualesAutos(x)}</span>
                        </>
                      )}
                    </TableCell>
                  ))}
                  <TableCell className="text-right text-muted-foreground max-md:hidden">{fmtFecha(c.ultimo)}</TableCell>
                  <TableCell className="px-4 text-right">
                    <Ver />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Paginacion pagina={data.pagina} paginas={data.paginas} total={data.total} />
        </div>
      )}
    </>
  )
}

interface Negocios {
  titulo: string
  n: number
  /** null si quien mira es un vendedor y es lo que se pagó */
  monto: number | null
  auto: string | null
}

const negociosDe = (c: FilaCliente): Negocios[] => [
  { titulo: 'Te compró', n: c.compro, monto: c.comproMonto, auto: c.comproAuto },
  { titulo: 'Te vendió', n: c.vendio, monto: c.vendioMonto, auto: c.vendioAuto },
]

/** Si es uno solo, se dice cuál. */
const cualesAutos = ({ n, auto }: Negocios) => (n === 1 ? auto : `${fmtEntero(n)} autos`)

function Buscador({ valor, onCambio }: { valor: string; onCambio: (q: string) => void }) {
  const id = useId()
  const [texto, setTexto] = useState(valor)

  useEffect(() => {
    if (texto.trim() === valor) return
    const t = setTimeout(() => onCambio(texto.trim()), 300)
    return () => clearTimeout(t)
  }, [texto, valor, onCambio])

  return (
    <div className="flex min-w-0 flex-col gap-1 sm:w-80">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        Buscar
      </label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle-foreground" />
        <Input
          id={id}
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Nombre, DPI, NIT o teléfono"
          autoComplete="off"
          className="pl-8"
        />
      </div>
    </div>
  )
}

function Paginacion({ pagina, paginas, total }: { pagina: number; paginas: number; total: number }) {
  const desde = (pagina - 1) * POR_PAGINA + 1
  const hasta = Math.min(pagina * POR_PAGINA, total)
  const boton =
    'inline-flex h-9 items-center gap-1 rounded-full border border-neutral-300 px-3.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
  const inactivo = 'pointer-events-none opacity-50'
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
      <p className="text-sm text-muted-foreground">
        {fmtEntero(desde)} a {fmtEntero(hasta)} de {fmtEntero(total)} clientes
      </p>
      <div className="flex gap-2">
        <Link
          from="/clientes/"
          to="."
          search={(prev) => ({ ...prev, pagina: pagina - 1 })}
          aria-disabled={pagina <= 1}
          tabIndex={pagina <= 1 ? -1 : undefined}
          className={cn(boton, pagina <= 1 && inactivo)}
        >
          <ChevronLeft className="size-4" aria-hidden />
          Anterior
        </Link>
        <Link
          from="/clientes/"
          to="."
          search={(prev) => ({ ...prev, pagina: pagina + 1 })}
          aria-disabled={pagina >= paginas}
          tabIndex={pagina >= paginas ? -1 : undefined}
          className={cn(boton, pagina >= paginas && inactivo)}
        >
          Siguiente
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </nav>
  )
}
