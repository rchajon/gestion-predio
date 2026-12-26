import { useId, useState, type FormEvent } from 'react'
import { ExternalLink, Pencil, Plus } from 'lucide-react'
import { ACCESORIOS } from '@/api/catalogo'
import type { DetalleVehiculo } from '@/api/endpoints'
import { useGuardarPublicacion } from '@/api/queries'
import { Campo, ErrorFormulario } from '@/components/campo'
import { AREA, Botones, Dialogo, Seccion } from '@/components/inventario/formularios'
import { VueltaAlCarro } from '@/components/inventario/vuelta'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { descripcionDe, limpiarAlEditar, mensajeDeError, texto, type Errores } from '@/lib/formulario'
import { cn } from '@/lib/utils'
import { PARTES, type Parte, type Revision } from '../../../revision.ts'

/** Lo que el público ve de este carro. */
export function EnElCatalogo({ v, onEditar }: { v: DetalleVehiculo; onEditar?: () => void }) {
  const p = v.publicacion
  const avisos = [p.inactivo && 'Inactivo en la SAT', p.soloEfectivo && 'Solo efectivo', p.destacado && 'Se enseña grande, antes de la lista'].filter(Boolean)
  return (
    <Panel
      titulo="En el catálogo"
      descripcion="Lo que lee quien lo quiere comprar."
      acciones={
        onEditar && (
          <Button variant="outline" className="h-9" onClick={onEditar}>
            <Pencil aria-hidden />
            Editar
          </Button>
        )
      }
    >
      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div>
          {p.descripcion ? <p className="max-w-prose text-sm">{p.descripcion}</p> : <p className="text-sm text-subtle-foreground">Todavía no tiene texto.</p>}
          <dl className="mt-3 grid gap-x-6 sm:grid-cols-2">
            {PARTES.map(({ parte, etiqueta, bien }) => {
              const r = p.revision[parte]
              return (
                <div key={parte} className="flex items-baseline justify-between gap-4 border-b py-2 text-sm">
                  <dt className="shrink-0 text-muted-foreground">{etiqueta}</dt>
                  <dd className={cn('min-w-0 text-right font-medium', r && !r.bien && 'text-warn-text', !r && 'font-normal text-subtle-foreground')}>
                    {!r ? 'Sin revisar' : r.bien ? bien : r.detalle}
                  </dd>
                </div>
              )
            })}
          </dl>
          {p.equipo.length > 0 && (
            <ul aria-label="Accesorios" className="mt-4 flex flex-wrap gap-1.5">
              {p.equipo.map((x) => (
                <li key={x} className="rounded-full border px-3 py-1 text-sm text-muted-foreground">
                  {x}
                </li>
              ))}
            </ul>
          )}
          {avisos.length > 0 && <p className="mt-4 text-sm font-medium">{avisos.join('. ')}.</p>}
          {p.tiktok && (
            <a href={p.tiktok} target="_blank" rel="noopener" className="mt-3 inline-flex items-center gap-1 text-sm text-acento underline-offset-4 hover:underline">
              Ver el video en TikTok
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
        <VueltaAlCarro v={v} />
      </div>
    </Panel>
  )
}

const pastilla = (elegida: boolean) =>
  cn(
    'flex h-8 cursor-pointer items-center rounded-full border px-3.5 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring',
    elegida ? 'border-accent bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
  )

type Estado = 'sin' | 'bien' | 'detalle'
const ESTADOS: { valor: Estado; etiqueta: string }[] = [
  { valor: 'sin', etiqueta: 'Sin revisar' },
  { valor: 'bien', etiqueta: 'Bien' },
  { valor: 'detalle', etiqueta: 'Con detalle' },
]

function Revisar({ parte, etiqueta, ejemplo, inicial, error }: { parte: Parte; etiqueta: string; ejemplo: string; inicial: Revision[Parte]; error?: string }) {
  const id = useId()
  const [estado, setEstado] = useState<Estado>(!inicial ? 'sin' : inicial.bien ? 'bien' : 'detalle')
  return (
    <fieldset className="grid gap-2 border-b pb-3 last:border-b-0 last:pb-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-start sm:gap-4">
      <legend className="float-left text-sm font-medium sm:pt-1.5">{etiqueta}</legend>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-1.5">
          {ESTADOS.map((e) => (
            <label key={e.valor} className={pastilla(estado === e.valor)}>
              <input type="radio" name={`${parte}-estado`} value={e.valor} checked={estado === e.valor} onChange={() => setEstado(e.valor)} className="sr-only" />
              {e.etiqueta}
            </label>
          ))}
        </div>
        {estado === 'detalle' && (
          <div className="flex flex-col gap-1.5">
            <Input
              id={id}
              name={parte}
              maxLength={80}
              autoComplete="off"
              defaultValue={inicial?.detalle}
              placeholder={ejemplo}
              aria-label={`Qué detalle tiene: ${etiqueta.toLowerCase()}`}
              aria-invalid={!!error}
              aria-describedby={descripcionDe(id)}
            />
            {error && (
              <p id={descripcionDe(id)} className="text-xs font-medium text-bad-text">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </fieldset>
  )
}

/** Se tocan los que tiene. Lo que no está en la lista se escribe y queda elegido. */
function Accesorios({ inicial }: { inicial: string[] }) {
  const id = useId()
  const [lista, setLista] = useState(() => [...inicial, ...ACCESORIOS.filter((x) => !inicial.includes(x))])
  const [elegidos, setElegidos] = useState(() => new Set(inicial))
  const [otro, setOtro] = useState('')

  const marcar = (x: string, si: boolean) =>
    setElegidos((antes) => {
      const ahora = new Set(antes)
      if (si) ahora.add(x)
      else ahora.delete(x)
      return ahora
    })
  function agregar() {
    const t = otro.trim().replace(/\s+/g, ' ')
    if (!t) return
    const ya = lista.find((x) => x.toLowerCase() === t.toLowerCase())
    if (!ya) setLista([...lista, t])
    marcar(ya ?? t, true)
    setOtro('')
  }

  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Accesorios" className="flex flex-wrap gap-1.5">
        {lista.map((x) => (
          <label key={x} className={pastilla(elegidos.has(x))}>
            <input type="checkbox" name="equipo" value={x} checked={elegidos.has(x)} onChange={(e) => marcar(x, e.target.checked)} className="sr-only" />
            {x}
          </label>
        ))}
      </div>
      <div className="flex max-w-sm gap-2">
        <Input
          id={id}
          value={otro}
          maxLength={40}
          autoComplete="off"
          aria-label="Otro accesorio"
          placeholder="Otro accesorio"
          onChange={(e) => setOtro(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // Enter agrega el accesorio en vez de guardar el formulario.
            e.preventDefault()
            agregar()
          }}
        />
        <Button type="button" variant="outline" className="h-10" onClick={agregar}>
          <Plus aria-hidden />
          Agregar
        </Button>
      </div>
    </div>
  )
}

const camposDe = (error: unknown) => (error && typeof error === 'object' && 'campos' in error ? ((error.campos ?? {}) as Errores) : {})

export function DialogoPublicacion({ v, onCambio }: { v: DetalleVehiculo; onCambio: (abierto: boolean) => void }) {
  const id = useId()
  const p = v.publicacion
  const guardar = useGuardarPublicacion(v.id)
  const [errores, setErrores] = useState<Errores>({})

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const revision: Revision = {}
    const err: Errores = {}
    for (const { parte } of PARTES) {
      const estado = fd.get(`${parte}-estado`) as Estado
      if (estado === 'bien') revision[parte] = { bien: true, detalle: '' }
      if (estado === 'detalle') {
        revision[parte] = { bien: false, detalle: texto(fd, parte) }
        if (!texto(fd, parte)) err[parte] = 'Escribe qué detalle tiene.'
      }
    }
    setErrores(err)
    if (Object.keys(err).length) return
    try {
      await guardar.mutateAsync({
        revision,
        equipo: fd.getAll('equipo').map(String),
        descripcion: texto(fd, 'descripcion'),
        tiktok: texto(fd, 'tiktok'),
        inactivo: fd.get('inactivo') === 'on',
        soloEfectivo: fd.get('soloEfectivo') === 'on',
        destacado: fd.get('destacado') === 'on',
      })
      onCambio(false)
    } catch (error) {
      setErrores(camposDe(error))
    }
  }

  const casilla = (nombre: string, marcada: boolean, etiqueta: string, ayuda: string) => (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" name={nombre} defaultChecked={marcada} className="mt-0.5 size-4 accent-acento" />
      <span>
        <span className="block font-medium">{etiqueta}</span>
        <span className="block text-xs text-muted-foreground">{ayuda}</span>
      </span>
    </label>
  )

  return (
    <Dialogo abierto onCambio={onCambio} titulo="En el catálogo" descripcion="Lo que lee quien lo quiere comprar. Decir los detalles aquí evita viajes en vano." ancho="sm:max-w-2xl">
      <form noValidate onSubmit={enviar} onChange={limpiarAlEditar(setErrores)} className="flex flex-col gap-4">
        <ErrorFormulario mensaje={guardar.error && !Object.keys(camposDe(guardar.error)).length ? mensajeDeError(guardar.error) : null} />
        <Seccion titulo="Cómo está">
          <div className="grid gap-3">
            {PARTES.map((x) => (
              <Revisar key={x.parte} {...x} inicial={p.revision[x.parte]} error={errores[x.parte]} />
            ))}
          </div>
        </Seccion>
        <Seccion titulo="Accesorios" ayuda="El aire y las bolsas salen de «Cómo está». Aquí va lo demás.">
          <Accesorios inicial={p.equipo} />
        </Seccion>
        <Seccion titulo="Condiciones">
          {casilla('inactivo', p.inactivo, 'Está inactivo en la SAT', 'No puede circular hasta que se active. El catálogo lo explica.')}
          {casilla('soloEfectivo', p.soloEfectivo, 'Solo se vende en efectivo', 'Quien pregunta no puede elegir cuotas ni dar su carro.')}
          {casilla('destacado', p.destacado, 'Enseñarlo grande', 'Sale antes de la lista, a pantalla completa. Caben cuatro.')}
        </Seccion>
        <Seccion titulo="Texto y video">
          <Campo id={`${id}-descripcion`} etiqueta="Texto" opcional ayuda="Una o dos frases: qué trae, de dónde viene, qué le falta.">
            <textarea id={`${id}-descripcion`} name="descripcion" rows={3} maxLength={600} defaultValue={p.descripcion} aria-describedby={descripcionDe(`${id}-descripcion`)} className={AREA} />
          </Campo>
          <Campo id={`${id}-tiktok`} etiqueta="Video en TikTok" opcional error={errores.tiktok} ayuda="En TikTok: Compartir, Copiar enlace.">
            <Input id={`${id}-tiktok`} name="tiktok" type="url" autoComplete="off" defaultValue={p.tiktok} placeholder="https://www.tiktok.com/…" aria-invalid={!!errores.tiktok} aria-describedby={descripcionDe(`${id}-tiktok`)} />
          </Campo>
        </Seccion>
        <Botones guardando={guardar.isPending} texto="Guardar" />
      </form>
    </Dialogo>
  )
}
