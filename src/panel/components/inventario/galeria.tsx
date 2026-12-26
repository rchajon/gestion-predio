import { useRef, useState } from 'react'
import { ImagePlus, Moon, Star, Sun, Trash2 } from 'lucide-react'
import type { DetalleVehiculo } from '@/api/endpoints'
import { usePasarANoche, useQuitarFoto, useQuitarNoche, useSubirFotos, useUsarDePortada } from '@/api/queries'
import { fotoVisible, MAX_FOTOS, nombreVehiculo, urlFoto, type Foto } from '@/api/tipos'
import { FotoVehiculo } from '@/components/inventario/foto'
import { Button } from '@/components/ui/button'
import { mensajeDeError } from '@/lib/formulario'
import { cn } from '@/lib/utils'

/** Fotos del vehículo. La primera es la portada: sale en el catálogo y al compartir el enlace por WhatsApp. */
export function Galeria({ v }: { v: DetalleVehiculo }) {
  const entrada = useRef<HTMLInputElement>(null)
  const [elegida, setElegida] = useState<string | null>(null)
  const [avance, setAvance] = useState({ subidas: 0, total: 0 })
  const [confirmar, setConfirmar] = useState(false)
  const subir = useSubirFotos(v.id, v.fotos.length === 0, (subidas) => setAvance((a) => ({ ...a, subidas })))
  const quitar = useQuitarFoto(v.id)
  const portada = useUsarDePortada(v.id)
  const aNoche = usePasarANoche()
  const aDia = useQuitarNoche()

  const foto: Foto | null = v.fotos.find((f) => f.id === elegida) ?? v.fotos[0] ?? null
  const acciones = [subir, quitar, portada, aNoche, aDia]
  const ocupado = acciones.some((a) => a.isPending)
  const error = acciones.find((a) => a.error)?.error
  const cupo = MAX_FOTOS - v.fotos.length

  function hacer(accion: () => void) {
    acciones.forEach((a) => a.reset())
    setConfirmar(false)
    accion()
  }

  function agregar(archivos: File[]) {
    if (!archivos.length) return
    const lista = archivos.slice(0, cupo)
    hacer(() => {
      setAvance({ subidas: 0, total: lista.length })
      subir.mutate(lista)
    })
  }

  return (
    <div className="w-full max-w-md shrink-0 md:w-80">
      <FotoVehiculo
        foto={foto && fotoVisible(foto)}
        carroceria={v.carroceria}
        nombre={nombreVehiculo(v)}
        className={cn('rounded-lg border', foto?.noche && 'aspect-[4/5]')}
      />

      {v.fotos.length > 1 && (
        <ul className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="Fotos del vehículo">
          {v.fotos.map((f, i) => (
            <li key={f.id} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setElegida(f.id)
                  setConfirmar(false)
                }}
                aria-current={f === foto ? 'true' : undefined}
                aria-label={`Ver foto ${i + 1}${i === 0 ? ', portada' : ''}`}
                className={cn(
                  'block overflow-hidden rounded-sm border-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  f === foto ? 'border-primary' : 'border-transparent',
                )}
              >
                <img src={urlFoto(f.noche ? `${f.noche}-m` : f.id)} alt="" loading="lazy" decoding="async" className="h-11 w-15 object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <input
          ref={entrada}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            agregar([...(e.target.files ?? [])])
            e.target.value = ''
          }}
        />
        {cupo > 0 && (
          <Button variant="link" className="h-auto gap-1.5 p-0 text-sm" disabled={ocupado} onClick={() => entrada.current?.click()}>
            <ImagePlus aria-hidden />
            {subir.isPending ? `Subiendo ${Math.min(avance.subidas + 1, avance.total)} de ${avance.total}…` : 'Agregar fotos'}
          </Button>
        )}
        {foto &&
          (foto.noche ? (
            <Button variant="link" className="h-auto gap-1.5 p-0 text-sm" disabled={ocupado} onClick={() => hacer(() => aDia.mutate(foto.id))}>
              <Sun aria-hidden />
              Volver a la original
            </Button>
          ) : (
            <Button variant="link" className="h-auto gap-1.5 p-0 text-sm" disabled={ocupado} onClick={() => hacer(() => aNoche.mutate(foto.id))}>
              <Moon aria-hidden />
              {aNoche.isPending ? 'Pasando a anochecer…' : 'Pasar a anochecer'}
            </Button>
          ))}
        {foto && foto !== v.fotos[0] && (
          <Button variant="link" className="h-auto gap-1.5 p-0 text-sm" disabled={ocupado} onClick={() => hacer(() => portada.mutate(foto.id))}>
            <Star aria-hidden />
            Usar de portada
          </Button>
        )}
        {foto &&
          (confirmar ? (
            <span className="inline-flex items-center gap-1">
              <Button variant="destructive" size="sm" disabled={ocupado} onClick={() => hacer(() => quitar.mutate(foto.id))}>
                Sí, quitar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmar(false)}>
                No
              </Button>
            </span>
          ) : (
            <Button
              variant="link"
              className="h-auto gap-1.5 p-0 text-sm text-muted-foreground hover:text-foreground"
              disabled={ocupado}
              onClick={() => setConfirmar(true)}
            >
              <Trash2 aria-hidden />
              Quitar
            </Button>
          ))}
      </div>
      {v.fotos.length === 0 && !subir.isPending && (
        <p className="mt-2 text-xs text-muted-foreground">La primera foto es la portada y pasa a anochecer sola. Que salga el carro completo, sin personas enfrente.</p>
      )}
      {subir.data && <p className="mt-1 text-xs font-medium text-warn-text">{subir.data}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-bad-text">
          {mensajeDeError(error)}
        </p>
      )}
    </div>
  )
}
