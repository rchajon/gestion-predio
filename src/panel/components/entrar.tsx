import { useEffect, useState, type FormEvent } from 'react'
import { useEntrar } from '@/api/queries'
import { Campo, ErrorFormulario } from '@/components/campo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { descripcionDe, limpiarAlEditar, mensajeDeError, texto, type Errores } from '@/lib/formulario'
import { CLAVE_VISITA, VISITAS } from '@/lib/visita'
import arboles from '../../catalogo/img/linea.webp'

/** La entrada es el mismo anochecer con que termina el catálogo: el cielo, los árboles del predio y su nombre. */
export function Entrar() {
  const entrar = useEntrar()
  const [errores, setErrores] = useState<Errores>({})
  const demostracion = useDemostracion()

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const correo = texto(fd, 'correo')
    const clave = String(fd.get('clave') ?? '')
    const err: Errores = {}
    if (!correo) err.correo = 'Escribe tu correo.'
    if (!clave) err.clave = 'Escribe tu clave.'
    setErrores(err)
    if (!Object.keys(err).length) entrar.mutate({ correo, clave })
  }

  return (
    <main className="relative isolate flex min-h-dvh items-start overflow-hidden bg-[linear-gradient(#070c16,#0a1220_40%,#1a2942_72%,#4b4f5e_88%,#8d7365_97%)] text-claro lg:items-center">
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[max(16.1vw,132px)] bg-cover bg-bottom" style={{ backgroundImage: `url(${arboles})` }} />
      <div className="mx-auto grid w-full max-w-[1280px] gap-x-16 gap-y-9 px-5 pt-[clamp(2.5rem,8vh,5rem)] pb-[clamp(11rem,20vw,16rem)] lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:px-10">
        <div>
          <h1>
            <span className="ancha block text-[clamp(4.2rem,10.5vw,9.4rem)] leading-[0.92] font-extralight uppercase">Vegas</span>
            <span className="mt-3 block pl-1 text-base lg:mt-5 lg:text-lg">Company</span>
          </h1>
        </div>
        <div className="w-full max-w-md text-foreground">
          <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4 rounded-xl bg-card p-5 shadow-overlay sm:p-6">
            <h2 className="ancha text-xl font-light">Panel del predio</h2>
            <ErrorFormulario mensaje={entrar.error ? mensajeDeError(entrar.error) : null} />
            <Campo id="correo" etiqueta="Correo" error={errores.correo}>
              <Input id="correo" name="correo" type="email" autoComplete="username" autoFocus aria-invalid={!!errores.correo} aria-describedby={descripcionDe('correo')} />
            </Campo>
            <Campo id="clave" etiqueta="Clave" error={errores.clave} ayuda="Si la olvidaste, el dueño puede ponerte una nueva en Ajustes.">
              <Input id="clave" name="clave" type="password" autoComplete="current-password" aria-invalid={!!errores.clave} aria-describedby={descripcionDe('clave')} />
            </Campo>
            <Button type="submit" className="h-11 text-base" disabled={entrar.isPending}>
              {entrar.isPending ? 'Entrando…' : 'Entrar'}
            </Button>
            {demostracion && (
              <section aria-labelledby="titulo-visita" className="mt-1 border-t pt-4">
                <h3 id="titulo-visita" className="font-medium">
                  Entrar de visita
                </h3>
                <p className="mt-1 text-muted-foreground">Los costos, las ventas y los clientes son inventados. Compara lo que ve cada quien.</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {VISITAS.map((v) => (
                    <Button
                      key={v.correo}
                      type="button"
                      variant="outline"
                      className="h-10"
                      disabled={entrar.isPending}
                      onClick={() => entrar.mutate({ correo: v.correo, clave: CLAVE_VISITA })}
                    >
                      {v.etiqueta}
                    </Button>
                  ))}
                </div>
              </section>
            )}
          </form>
          <a href="/" className="mt-4 inline-block px-1 py-2 text-niebla underline-offset-4 hover:text-claro hover:underline">
            Ver el catálogo
          </a>
        </div>
      </div>
    </main>
  )
}

/** El catálogo dice si hay cuentas de visita; solo entonces se ofrecen. */
function useDemostracion() {
  const [es, setEs] = useState(false)
  useEffect(() => {
    fetch('/api/catalogo')
      .then((r) => r.json())
      .then((c: { predio: { visitas?: boolean } }) => setEs(c.predio.visitas === true))
      .catch(() => {})
  }, [])
  return es
}
