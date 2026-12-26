import { useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useCambiarClave, useSalir, useYo } from '@/api/queries'
import { Campo, ErrorFormulario } from '@/components/campo'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { descripcionDe, limpiarAlEditar, mensajeDeError, type Errores } from '@/lib/formulario'

export const Route = createFileRoute('/cuenta')({ component: Cuenta })

const CAMPOS = [
  { nombre: 'actual', etiqueta: 'Clave actual', auto: 'current-password' },
  { nombre: 'nueva', etiqueta: 'Clave nueva', auto: 'new-password', ayuda: 'Al menos 8 caracteres.' },
  { nombre: 'repetida', etiqueta: 'Repite la clave nueva', auto: 'new-password' },
]

function Cuenta() {
  const yo = useYo()
  const salir = useSalir()
  const cambiar = useCambiarClave()
  const [errores, setErrores] = useState<Errores>({})

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulario = e.currentTarget
    const fd = new FormData(formulario)
    const [actual, nueva, repetida] = CAMPOS.map((c) => String(fd.get(c.nombre) ?? ''))
    const err: Errores = {}
    if (!actual) err.actual = 'Escribe tu clave actual.'
    if (nueva.length < 8) err.nueva = 'Usa al menos 8 caracteres.'
    if (repetida !== nueva) err.repetida = 'No es igual a la clave nueva.'
    setErrores(err)
    if (Object.keys(err).length) return
    try {
      await cambiar.mutateAsync({ actual, nueva })
      formulario.reset()
    } catch (error) {
      if (error && typeof error === 'object' && 'campos' in error) setErrores(error.campos as Errores)
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="ancha text-2xl font-light sm:text-3xl">Tu cuenta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {yo.nombre}, {yo.rol === 'dueno' ? 'dueño' : 'vendedor'}. Entras con {yo.correo}.
          </p>
        </div>
        <Button variant="outline" className="h-9" disabled={salir.isPending} onClick={() => salir.mutate()}>
          Cerrar sesión
        </Button>
      </div>
      <Panel titulo="Cambiar clave" descripcion="Se cierran las sesiones abiertas en otros aparatos.">
        <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4">
          <ErrorFormulario mensaje={cambiar.error && !('campos' in cambiar.error) ? mensajeDeError(cambiar.error) : null} />
          {CAMPOS.map((c) => (
            <Campo key={c.nombre} id={c.nombre} etiqueta={c.etiqueta} ayuda={c.ayuda} error={errores[c.nombre]}>
              <Input id={c.nombre} name={c.nombre} type="password" autoComplete={c.auto} aria-invalid={!!errores[c.nombre]} aria-describedby={descripcionDe(c.nombre)} />
            </Campo>
          ))}
          <div className="flex items-center gap-3">
            <Button type="submit" className="h-9" disabled={cambiar.isPending}>
              {cambiar.isPending ? 'Guardando…' : 'Cambiar clave'}
            </Button>
            {cambiar.isSuccess && <p role="status" className="text-sm text-muted-foreground">Listo, tu clave cambió.</p>}
          </div>
        </form>
      </Panel>
    </div>
  )
}
