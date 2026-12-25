import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { avisarSinSesion, ErrorApi } from '@/api/cliente'
import { yoQuery } from '@/api/queries'
import { ErrorCarga } from '@/components/estados'
import { Entrar } from '@/components/entrar'
import { routeTree } from './routeTree.gen'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Hay más de una persona usando el sistema: lo que se ve no debe tener más de un minuto.
      staleTime: 60_000,
      gcTime: 15 * 60_000,
      // Solo se reintenta si falló la conexión o el servidor, no si la petición fue rechazada.
      retry: (veces, e) => veces < 2 && !(e instanceof ErrorApi && e.estado >= 400 && e.estado < 500),
    },
  },
})
avisarSinSesion(() => queryClient.setQueryData(['yo'], null))

const router = createRouter({
  routeTree,
  basepath: '/panel',
  context: { queryClient, yo: undefined! },
  defaultPreload: 'intent',
  // Los datos los cachea TanStack Query; el router no necesita cachear loaders.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

/** Las pantallas solo existen cuando ya se sabe quién entró. */
export function Aplicacion() {
  const { data: yo, isPending, isError, refetch } = useQuery(yoQuery())
  if (isPending) return null
  if (isError)
    return (
      <div className="mx-auto max-w-md px-4 pt-24">
        <ErrorCarga onReintentar={() => void refetch()} />
      </div>
    )
  if (!yo) return <Entrar />
  return <RouterProvider router={router} context={{ yo }} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Aplicacion />
    </QueryClientProvider>
  </StrictMode>,
)
