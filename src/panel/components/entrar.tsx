import { useEffect, useState, type FormEvent } from 'react'
import { useEntrar } from '@/api/queries'
import { Campo, ErrorFormulario } from '@/components/campo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { descripcionDe, limpiarAlEditar, mensajeDeError, texto, type Errores } from '@/lib/formulario'
import { CLAVE_VISITA, VISITAS } from '@/lib/visita'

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
    <main className="flex min-h-dvh flex-col items-center px-4 pt-[14vh] pb-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Panel del predio</h1>
        <p className="mt-1 mb-6 text-sm text-muted-foreground">Entra con el correo que registró el dueño.</p>
        <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4 rounded-lg border bg-card p-5">
          <ErrorFormulario mensaje={entrar.error ? mensajeDeError(entrar.error) : null} />
          <Campo id="correo" etiqueta="Correo" error={errores.correo}>
            <Input id="correo" name="correo" type="email" autoComplete="username" autoFocus aria-invalid={!!errores.correo} aria-describedby={descripcionDe('correo')} />
          </Campo>
          <Campo id="clave" etiqueta="Clave" error={errores.clave} ayuda="Si la olvidaste, el dueño puede ponerte una nueva en Ajustes.">
            <Input id="clave" name="clave" type="password" autoComplete="current-password" aria-invalid={!!errores.clave} aria-describedby={descripcionDe('clave')} />
          </Campo>
          <Button type="submit" className="h-10" disabled={entrar.isPending}>
            {entrar.isPending ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
        {demostracion && (
          <section aria-labelledby="titulo-visita" className="mt-4 rounded-lg border bg-card p-5">
            <h2 id="titulo-visita" className="text-base font-semibold">
              Es una demostración
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">El predio es inventado. Entra sin cuenta y compara lo que ve cada quien.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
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
        <a href="/" className="mt-4 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Ver el catálogo público
        </a>
      </div>
    </main>
  )
}

/** El catálogo público dice si los datos son de ejemplo; solo entonces se ofrecen las cuentas de visita. */
function useDemostracion() {
  const [es, setEs] = useState(false)
  useEffect(() => {
    fetch('/api/catalogo')
      .then((r) => r.json())
      .then((c: { predio: { ejemplo: boolean } }) => setEs(c.predio.ejemplo))
      .catch(() => {})
  }, [])
  return es
}
