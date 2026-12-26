import { useId, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { UserPlus } from 'lucide-react'
import type { AjustesData } from '@/api/endpoints'
import { ajustesQuery, useGuardarAjustes, useGuardarUsuario, useYo } from '@/api/queries'
import type { Rol, Usuario } from '@/api/tipos'
import { Campo, ErrorFormulario } from '@/components/campo'
import { ErrorCarga, EsqueletoPagina } from '@/components/estados'
import { Importar } from '@/components/importar'
import { Botones, Dialogo, Opciones, Seccion } from '@/components/inventario/formularios'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { soloDueno } from '@/lib/acceso'
import { fmtEntero } from '@/lib/format'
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
      <h1 className="mb-6 ancha text-2xl font-light sm:text-3xl">Ajustes</h1>
      {isPending ? (
        <EsqueletoPagina tarjetas={0} bloques={['h-[420px]', 'h-[280px]']} />
      ) : isError ? (
        <ErrorCarga onReintentar={() => void refetch()} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="grid gap-4">
            <DatosPredio d={data} />
            <Importar />
          </div>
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
        mapa: texto(fd, 'mapa'),
        horario: texto(fd, 'horario'),
        correo: texto(fd, 'correo'),
        whatsapp: texto(fd, 'whatsapp'),
        whatsappOtro: texto(fd, 'whatsappOtro'),
        whatsappCompra: texto(fd, 'whatsappCompra'),
        whatsappPrueba: texto(fd, 'whatsappPrueba'),
        tiktok: texto(fd, 'tiktok'),
        seguidores: texto(fd, 'seguidores'),
        facebook: texto(fd, 'facebook'),
        instagram: texto(fd, 'instagram'),
        youtube: texto(fd, 'youtube'),
        verPlaca: fd.get('verPlaca') === 'on',
      })
    } catch (error) {
      setErrores(camposDe(error))
    }
  }

  const campo = (nombre: string, etiqueta: string, valor: string, ayuda?: string, extra?: Partial<React.ComponentProps<'input'>>) => (
    <Campo id={nombre} etiqueta={etiqueta} ayuda={ayuda} error={errores[nombre]}>
      {/* Con `key`, al guardar se ve lo que de verdad quedó: el enlace limpio, el teléfono con su formato. */}
      <Input key={valor} id={nombre} name={nombre} defaultValue={valor} autoComplete="off" aria-invalid={!!errores[nombre]} aria-describedby={descripcionDe(nombre)} {...extra} />
    </Campo>
  )

  const telefono = (nombre: string, etiqueta: string, valor: string, ayuda?: string) =>
    campo(nombre, etiqueta, fmtTelefono(valor.replace(/^502/, '')), ayuda, { type: 'tel', placeholder: '5512 3456' })

  return (
    <Panel titulo="Datos del predio" descripcion="Se muestran en el catálogo público.">
      <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4">
        <ErrorFormulario mensaje={guardar.error && !Object.keys(camposDe(guardar.error)).length ? mensajeDeError(guardar.error) : null} />
        {campo('nombre', 'Nombre', d.nombre, undefined, { maxLength: 60 })}
        {campo('horario', 'Horario', d.horario, 'Sale arriba, siempre a la vista.', { maxLength: 80, placeholder: 'Lunes a sábado, 8:00 a 18:00' })}
        {campo('direccion', 'Dirección', d.direccion, undefined, { maxLength: 120 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {campo('mapa', 'Punto en el mapa', d.mapa, 'En Google Maps o Waze: Compartir, Copiar enlace. Vacío: se busca la dirección.', { type: 'url', maxLength: 500 })}
          {campo('correo', 'Correo', d.correo, 'Vacío: no se enseña.', { type: 'email', maxLength: 120 })}
        </div>
        <Seccion titulo="WhatsApp">
          {d.ejemplo &&
            telefono('whatsappPrueba', 'Número de prueba', d.whatsappPrueba, 'Mientras los datos sean de muestra, todos los botones del catálogo escriben a este número y no al predio. Vacío: WhatsApp pregunta a quién.')}
          {telefono('whatsapp', 'Para comprar', d.whatsapp, 'Ahí llegan las preguntas del catálogo. Vacío: los botones no aparecen.')}
          <div className="grid gap-4 sm:grid-cols-2">
            {telefono('whatsappOtro', 'Otro para comprar', d.whatsappOtro)}
            {telefono('whatsappCompra', 'Para venderles', d.whatsappCompra, 'Ahí llegan los carros que les ofrecen.')}
          </div>
        </Seccion>
        <Seccion titulo="Redes" ayuda="Cada una sale al final de la página. Pega el enlace de la cuenta; las que dejes vacías no se enseñan.">
          <div className="grid gap-4 sm:grid-cols-2">
            {campo('tiktok', 'TikTok', d.tiktok, undefined, { maxLength: 80 })}
            {campo('seguidores', 'Seguidores en TikTok', d.seguidores, 'Como lo dice TikTok: 109.5K.', { maxLength: 10 })}
            {campo('facebook', 'Facebook', d.facebook, undefined, { maxLength: 200 })}
            {campo('instagram', 'Instagram', d.instagram, undefined, { maxLength: 200 })}
            {campo('youtube', 'YouTube', d.youtube, undefined, { maxLength: 200 })}
          </div>
        </Seccion>
        <Seccion titulo="Ficha de cada carro">
          <label className="flex items-start gap-2.5 text-sm">
            <input type="checkbox" name="verPlaca" defaultChecked={d.verPlaca} className="mt-0.5 size-4 accent-acento" />
            <span>
              <span className="block font-medium">Enseñar la placa y el VIN</span>
              <span className="block text-xs text-muted-foreground">Con ellos alguien puede falsificar los papeles de un carro. Sin marcar, solo los ve el equipo.</span>
            </span>
          </label>
        </Seccion>
        <div className="flex items-center gap-3">
          <Button type="submit" className="h-9" disabled={guardar.isPending}>
            {guardar.isPending ? 'Guardando…' : 'Guardar'}
          </Button>
          {guardar.isSuccess && <p role="status" className="text-sm text-muted-foreground">Guardado. El catálogo tarda hasta un minuto en cambiar.</p>}
        </div>
        <p className="border-t pt-3 text-xs text-muted-foreground">
          {d.espacio.fotos === 0
            ? 'Todavía no hay fotos guardadas.'
            : `Hay ${fmtEntero(d.espacio.fotos)} ${d.espacio.fotos === 1 ? 'foto' : 'fotos'}${d.espacio.vueltas ? ` y ${d.espacio.vueltas} ${d.espacio.vueltas === 1 ? 'vuelta' : 'vueltas'}` : ''}, que ocupan ${fmtEntero(Math.ceil(d.espacio.bytes / 1_000_000))} MB.`}{' '}
          Si el espacio gratis se acerca al límite, de los carros vendidos hace más de un mes solo se conserva la portada.
        </p>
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
            <input type="checkbox" name="activo" defaultChecked={usuario.activo} className="size-4 accent-acento" />
            Trabaja en el predio (si lo quitas, pierde el acceso al instante)
          </label>
        )}
        <Botones guardando={guardar.isPending} texto="Guardar" />
      </form>
    </Dialogo>
  )
}
