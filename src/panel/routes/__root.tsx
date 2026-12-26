import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { CircleUserRound, Moon, Sun } from 'lucide-react'
import type { Sesion } from '@/api/endpoints'
import { useYo } from '@/api/queries'
import { Button } from '@/components/ui/button'
import { Marca } from '@/components/marca'
import { alternarTema, useTema } from '@/lib/tema'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient; yo: Sesion }>()({
  component: Layout,
  notFoundComponent: () => (
    <div className="py-16 text-center">
      <p className="text-base font-semibold">Esta página no existe</p>
      <Link to="/inventario" className="mt-2 inline-block text-sm text-acento underline-offset-4 hover:underline">
        Ir al inventario
      </Link>
    </div>
  ),
})

const SECCIONES = [
  { to: '/', etiqueta: 'Resumen', exacto: true, soloDueno: true },
  { to: '/inventario', etiqueta: 'Inventario', exacto: false, soloDueno: false },
  { to: '/clientes', etiqueta: 'Clientes', exacto: false, soloDueno: false },
  { to: '/reporte', etiqueta: 'Reporte', extra: ' mensual', exacto: false, soloDueno: true },
  { to: '/ajustes', etiqueta: 'Ajustes', exacto: false, soloDueno: true },
] as const

function Layout() {
  const oscuro = useTema() === 'oscuro'
  const IconoTema = oscuro ? Sun : Moon
  const yo = useYo()
  const dueno = yo.rol === 'dueno'
  return (
    <div className="min-h-dvh">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-card focus:px-3 focus:py-2 focus:shadow-overlay"
      >
        Saltar al contenido
      </a>
      <header className="border-b bg-card print:hidden">
        {/* En móvil el menú baja a una segunda fila: en 360 px no caben el nombre, las secciones y los botones. */}
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-stretch gap-x-5 px-4 sm:gap-x-8 lg:px-8">
          <Link
            to={dueno ? '/' : '/inventario'}
            className="order-1 flex h-14 max-w-[55vw] items-center text-foreground sm:max-w-64"
          >
            <Marca nombre={yo.predio} className="truncate" />
          </Link>
          <nav aria-label="Secciones" className="order-3 flex h-11 w-full items-stretch gap-4 overflow-x-auto sm:order-2 sm:h-14 sm:w-auto sm:gap-6">
            {SECCIONES.filter((s) => dueno || !s.soloDueno).map((s) => (
              <Link
                key={s.to}
                to={s.to}
                activeOptions={{ exact: s.exacto, includeSearch: false }}
                className="-mb-px flex items-center border-b-2 whitespace-pre border-transparent text-sm font-medium text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-acento data-[status=active]:text-foreground"
              >
                {s.etiqueta}
                {'extra' in s && <span className="max-lg:hidden">{s.extra}</span>}
              </Link>
            ))}
          </nav>
          <div className="order-2 ml-auto flex h-14 items-center gap-3 sm:order-3">
            <a href="/" target="_blank" rel="noopener" className="hidden text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline lg:block">
              Ver catálogo
            </a>
            <Button
              variant="ghost"
              size="icon"
              className="max-sm:size-10"
              onClick={alternarTema}
              aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={oscuro ? 'Modo claro' : 'Modo oscuro'}
            >
              <IconoTema aria-hidden />
            </Button>
            <Button asChild variant="ghost" className="h-9 max-sm:size-10 max-sm:p-0">
              <Link to="/cuenta" title="Tu cuenta">
                <CircleUserRound aria-hidden />
                <span className="max-w-32 truncate max-lg:sr-only">{yo.nombre}</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>
      {yo.visita ? (
        <p className="border-b bg-muted px-4 py-2 text-center text-xs text-muted-foreground print:hidden">
          Estás de visita. Recorre todo con confianza: los cambios no se guardan.
        </p>
      ) : yo.ejemplo && (
        <p className="border-b bg-muted px-4 py-2 text-center text-xs text-muted-foreground print:hidden">
          Muestra: los carros a la venta y sus precios son los de TikTok. Los costos, las ventas y los clientes son inventados.
        </p>
      )}

      <main id="contenido" className="mx-auto max-w-[1440px] px-4 pt-6 pb-12 lg:px-8 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  )
}
