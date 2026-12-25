import { useRef, useState } from 'react'
import { ImagePlus, Star, Trash2 } from 'lucide-react'
import type { DetalleVehiculo } from '@/api/endpoints'
import { useQuitarFoto, useSubirFotos, useUsarDePortada } from '@/api/queries'
import { MAX_FOTOS, nombreVehiculo, urlFoto } from '@/api/tipos'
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
  const subir = useSubirFotos(v.id, (subidas) => setAvance((a) => ({ ...a, subidas })))
  const quitar = useQuitarFoto(v.id)
  const portada = useUsarDePortada(v.id)

  const foto = elegida && v.fotos.includes(elegida) ? elegida : (v.fotos[0] ?? null)
  const ocupado = subir.isPending || quitar.isPending || portada.isPending
  const error = subir.error ?? quitar.error ?? portada.error
  const cupo = MAX_FOTOS - v.fotos.length

  function agregar(archivos: File[]) {
    if (!archivos.length) return
    quitar.reset()
    portada.reset()
    const lista = archivos.slice(0, cupo)
    setAvance({ subidas: 0, total: lista.length })
    subir.mutate(lista)
  }

  return (
    <div className="w-full shrink-0 sm:w-72">
      <FotoVehiculo foto={foto} carroceria={v.carroceria} nombre={nombreVehiculo(v)} className="rounded-lg border" />

      {v.fotos.length > 1 && (
        <ul className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="Fotos del vehículo">
          {v.fotos.map((f, i) => (
            <li key={f} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setElegida(f)
                  setConfirmar(false)
                }}
                aria-current={f === foto ? 'true' : undefined}
                aria-label={`Ver foto ${i + 1}${i === 0 ? ', portada' : ''}`}
                className={cn(
                  'block overflow-hidden rounded-sm border-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  f === foto ? 'border-primary' : 'border-transparent',
                )}
              >
                <img src={urlFoto(f)} alt="" loading="lazy" decoding="async" className="h-11 w-15 object-cover" />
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
        {foto && foto !== v.fotos[0] && (
          <Button variant="link" className="h-auto gap-1.5 p-0 text-sm" disabled={ocupado} onClick={() => portada.mutate(foto)}>
            <Star aria-hidden />
            Usar de portada
          </Button>
        )}
        {foto &&
          (confirmar ? (
            <span className="inline-flex items-center gap-1">
              <Button
                variant="destructive"
                size="sm"
                disabled={ocupado}
                onClick={() => quitar.mutate(foto, { onSettled: () => setConfirmar(false) })}
              >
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
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-bad-text">
          {mensajeDeError(error)}
        </p>
      )}
    </div>
  )
}
