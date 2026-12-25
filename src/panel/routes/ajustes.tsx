import { useId, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { UserPlus } from 'lucide-react'
import type { AjustesData } from '@/api/endpoints'
import { ajustesQuery, useGuardarAjustes, useGuardarUsuario, useYo } from '@/api/queries'
import type { Rol, Usuario } from '@/api/tipos'
import { Campo, ErrorFormulario } from '@/components/campo'
import { ErrorCarga, EsqueletoPagina } from '@/components/estados'
import { Botones, Dialogo, Opciones } from '@/components/inventario/formularios'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { soloDueno } from '@/lib/acceso'
import { descripcionDe, limpiarAlEditar, mensajeDeError, texto, type Errores } from '@/lib/formulario'
import { fmtTelefono } from '@/lib/validar'

export const Route = createFileRoute('/ajustes')({
  beforeLoad: soloDueno,
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(ajustesQuery())
  },
  component: Ajustes,
})

function Ajustes() {
  const { data, isPending, isError, refetch } = useQuery(ajustesQuery())
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">Ajustes</h1>
      {isPending ? (
        <EsqueletoPagina tarjetas={0} bloques={['h-[420px]', 'h-[280px]']} />
      ) : isError ? (
        <ErrorCarga onReintentar={() => void refetch()} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <DatosPredio d={data} />
          <Equipo equipo={data.equipo} />
        </div>
      )}
    </>
  )
}

const camposDe = (error: unknown) => (error && typeof error === 'object' && 'campos' in error ? (error.campos as Errores) : {})

function DatosPredio({ d }: { d: AjustesData }) {
  const guardar = useGuardarAjustes()
  const [errores, setErrores] = useState<Errores>({})

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErrores({})
    try {
      await guardar.mutateAsync({
        nombre: texto(fd, 'nombre'),
        direccion: texto(fd, 'direccion'),
        horario: texto(fd, 'horario'),
        whatsapp: texto(fd, 'whatsapp'),
        tasa: Number(texto(fd, 'tasa').replace(/[%\s]/g, '').replace(',', '.')) / 100,
        tema: texto(fd, 'tema') as 'noche' | 'dia',
      })
    } catch (error) {
      setErrores(camposDe(error))
    }
  }

  const campo = (nombre: string, etiqueta: string, valor: string, ayuda?: string, extra?: Partial<React.ComponentProps<'input'>>) => (
    <Campo id={nombre} etiqueta={etiqueta} ayuda={ayuda} error={errores[nombre]}>
      <Input id={nombre} name={nombre} defaultValue={valor} autoComplete="off" aria-invalid={!!errores[nombre]} aria-describedby={descripcionDe(nombre)} {...extra} />
    </Campo>
  )

  return (
    <Panel titulo="Datos del predio" descripcion="Se muestran en el catálogo público.">
      <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4">
        <ErrorFormulario mensaje={guardar.error && !Object.keys(camposDe(guardar.error)).length ? mensajeDeError(guardar.error) : null} />
        {campo('nombre', 'Nombre', d.nombre, undefined, { maxLength: 60 })}
        {campo('direccion', 'Dirección', d.direccion, undefined, { maxLength: 120 })}
        {campo('horario', 'Horario', d.horario, undefined, { maxLength: 80, placeholder: 'Lunes a sábado, 8:00 a 18:00' })}
        {campo('whatsapp', 'WhatsApp', fmtTelefono(d.whatsapp.replace(/^502/, '')), 'Ahí llegan las preguntas del catálogo. Vacío: el botón no aparece.', {
          type: 'tel',
          placeholder: '5512 3456',
        })}
        <div className="grid gap-4 sm:grid-cols-2">
          {campo('tasa', 'Tasa anual para las cuotas (%)', String(Math.round(d.tasa * 10_000) / 100), 'La usa la calculadora del catálogo.', { inputMode: 'decimal' })}
          <Campo id="tema" etiqueta="Diseño del catálogo">
            <Opciones
              id="tema"
              name="tema"
              defaultValue={d.tema}
              opciones={[
                { valor: 'noche', etiqueta: 'Noche' },
                { valor: 'dia', etiqueta: 'Día' },
              ]}
            />
          </Campo>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" className="h-9" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
          {guardar.isSuccess && <p role="status" className="text-sm text-muted-foreground">Guardado. El catálogo tarda hasta un minuto en cambiar.</p>}
        </div>
      </form>
    </Panel>
  )
}

function Equipo({ equipo }: { equipo: Usuario[] }) {
  const [abierto, setAbierto] = useState<Usuario | 'nuevo' | null>(null)
  return (
    <Panel
      titulo="Equipo"
      descripcion="Un vendedor ve el inventario, las fotos y los clientes. Los costos y la ganancia solo los ve el dueño."
      acciones={
        <Button variant="outline" className="h-9" onClick={() => setAbierto('nuevo')}>
          <UserPlus aria-hidden />
          Agregar
        </Button>
      }
    >
      <ul className="divide-y">
        {equipo.map((u) => (
          <li key={u.id} className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
            <div className="min-w-0">
              <p className="font-medium">
                {u.nombre}
                {!u.activo && <span className="font-normal text-muted-foreground">, desactivado</span>}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {u.rol === 'dueno' ? 'Dueño' : 'Vendedor'}, {u.entra ? u.correo : 'no entra al panel'}
              </p>
            </div>
            <Button variant="link" className="h-auto p-0 text-sm" aria-label={`Editar a ${u.nombre}`} onClick={() => setAbierto(u)}>
              Editar
            </Button>
          </li>
        ))}
      </ul>
      {abierto && <DialogoUsuario usuario={abierto === 'nuevo' ? undefined : abierto} onCambio={(a) => !a && setAbierto(null)} />}
    </Panel>
  )
}

function DialogoUsuario({ usuario, onCambio }: { usuario?: Usuario; onCambio: (abierto: boolean) => void }) {
  const id = useId()
  const yo = useYo()
  const guardar = useGuardarUsuario()
  const [errores, setErrores] = useState<Errores>({})
  const [rol, setRol] = useState<Rol>(usuario?.rol ?? 'vendedor')
  const soyYo = usuario?.id === yo.id

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setErrores({})
    try {
      await guardar.mutateAsync({
        id: usuario?.id,
        nombre: texto(fd, 'nombre'),
        correo: texto(fd, 'correo'),
        clave: String(fd.get('clave') ?? ''),
        rol,
        activo: soyYo || !usuario || fd.get('activo') === 'on',
      })
      onCambio(false)
    } catch (error) {
      setErrores(camposDe(error))
    }
  }

  const campo = (nombre: string, etiqueta: string, ayuda: string | undefined, extra: Partial<React.ComponentProps<'input'>>) => (
    <Campo id={`${id}-${nombre}`} etiqueta={etiqueta} ayuda={ayuda} error={errores[nombre]}>
      <Input id={`${id}-${nombre}`} name={nombre} autoComplete="off" aria-invalid={!!errores[nombre]} aria-describedby={descripcionDe(`${id}-${nombre}`)} {...extra} />
    </Campo>
  )

  return (
    <Dialogo
      abierto
      onCambio={onCambio}
      titulo={usuario ? `Editar a ${usuario.nombre}` : 'Agregar a alguien'}
      descripcion="Sin correo ni clave aparece en las ventas, pero no puede entrar al panel."
    >
      <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4">
        <ErrorFormulario mensaje={guardar.error && !Object.keys(camposDe(guardar.error)).length ? mensajeDeError(guardar.error) : null} />
        {campo('nombre', 'Nombre', undefined, { defaultValue: usuario?.nombre, maxLength: 60 })}
        <Campo id={`${id}-rol`} etiqueta="Qué puede hacer">
          <Opciones
            id={`${id}-rol`}
            valor={rol}
            onCambio={(v) => setRol(v as Rol)}
            opciones={[
              { valor: 'vendedor', etiqueta: 'Vendedor: inventario, fotos y clientes' },
              { valor: 'dueno', etiqueta: 'Dueño: todo' },
            ]}
          />
        </Campo>
        {campo('correo', 'Correo', undefined, { type: 'email', defaultValue: usuario?.correo ?? '' })}
        {campo('clave', usuario?.entra ? 'Clave nueva' : 'Clave', usuario?.entra ? 'Déjala vacía para no cambiarla.' : 'Al menos 8 caracteres. Que la cambie al entrar.', {
          type: 'password',
          autoComplete: 'new-password',
        })}
        {usuario && !soyYo && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="activo" defaultChecked={usuario.activo} className="size-4 accent-brand-600" />
            Trabaja en el predio (si lo quitas, pierde el acceso al instante)
          </label>
        )}
        <Botones guardando={guardar.isPending} texto="Guardar" />
      </form>
    </Dialogo>
  )
}
