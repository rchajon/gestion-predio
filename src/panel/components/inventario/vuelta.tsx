import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Rotate3d } from 'lucide-react'
import type { DetalleVehiculo } from '@/api/endpoints'
import { useQuitarVuelta, useSubirVuelta } from '@/api/queries'
import { urlFoto } from '@/api/tipos'
import { ErrorFormulario } from '@/components/campo'
import { Dialogo } from '@/components/inventario/formularios'
import { Button } from '@/components/ui/button'
import { mensajeDeError } from '@/lib/formulario'
import { separar } from '../../../par.ts'
import { cuadrosDe } from '../../../cuadros.ts'

/** La vuelta al carro: en el catálogo gira mientras se baja por la página. */
export function VueltaAlCarro({ v }: { v: DetalleVehiculo }) {
  const [abierto, setAbierto] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const quitar = useQuitarVuelta(v.id)
  return (
    <div className="mt-5 border-t pt-4 lg:mt-0 lg:border-t-0 lg:pt-0">
      <h3 className="text-sm font-semibold">Vuelta al carro</h3>
      <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">
        {v.vuelta ? 'En el catálogo gira a pantalla completa mientras se baja por la página.' : 'Con un video caminando alrededor, el carro gira a pantalla completa en el catálogo.'}
      </p>
      {v.vuelta && <Girar key={v.vuelta} archivo={v.vuelta} />}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-9" onClick={() => setAbierto(true)}>
          <Rotate3d aria-hidden />
          {v.vuelta ? 'Cambiarla' : 'Crearla desde un video'}
        </Button>
        {v.vuelta &&
          (confirmar ? (
            <>
              <Button variant="destructive" className="h-9" disabled={quitar.isPending} onClick={() => quitar.mutate(undefined, { onSuccess: () => setConfirmar(false) })}>
                Sí, quitarla
              </Button>
              <Button variant="ghost" className="h-9" onClick={() => setConfirmar(false)}>
                No
              </Button>
            </>
          ) : (
            <Button variant="ghost" className="h-9" onClick={() => setConfirmar(true)}>
              Quitar
            </Button>
          ))}
      </div>
      {quitar.error && (
        <p role="alert" className="mt-2 text-xs font-medium text-bad-text">
          {mensajeDeError(quitar.error)}
        </p>
      )}
      {abierto && <DialogoVuelta v={v} onCambio={setAbierto} />}
    </div>
  )
}

/** Los cuadros de una vuelta, para moverla con el dedo. `fuente`: su dirección o el archivo recién hecho. */
function useCuadros(fuente: string | Blob | null) {
  return useQuery({
    queryKey: ['vuelta', typeof fuente === 'string' ? fuente : (fuente?.size ?? 0)],
    enabled: fuente !== null,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const cuerpo = typeof fuente === 'string' ? (await fetch(fuente)).body : fuente!.stream()
      const cuadros: HTMLImageElement[] = []
      for await (const { cuadro, imagen } of cuadrosDe(cuerpo!)) cuadros[cuadro] = imagen
      if (!cuadros.length) throw new Error('La vuelta no se pudo leer.')
      return cuadros
    },
  })
}

function Girar({ archivo }: { archivo: string | Blob }) {
  const { data: cuadros, isError } = useCuadros(typeof archivo === 'string' ? urlFoto(`${archivo}-m`) : archivo)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [cuadro, setCuadro] = useState(0)
  useEffect(() => {
    const imagen = cuadros?.[Math.min(cuadro, cuadros.length - 1)]
    const l = lienzo.current
    if (!imagen || !l) return
    l.width = imagen.naturalWidth
    l.height = imagen.naturalHeight
    l.getContext('2d')!.drawImage(imagen, 0, 0)
  }, [cuadros, cuadro])
  if (isError) return <p className="mt-3 text-sm text-bad-text">La vuelta no se pudo leer. Vuelve a crearla.</p>
  return (
    <div className="mt-3 w-full max-w-md">
      <canvas ref={lienzo} className="aspect-[64/65] w-full rounded-lg bg-[#070c16]" role="img" aria-label="El carro visto desde el punto elegido" />
      <input
        type="range"
        min={0}
        max={(cuadros?.length ?? 1) - 1}
        value={cuadro}
        disabled={!cuadros}
        onChange={(e) => setCuadro(Number(e.target.value))}
        aria-label="Girar el carro"
        className="mt-2 w-full accent-acento"
      />
    </div>
  )
}

const fmtSegundo = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function DialogoVuelta({ v, onCambio }: { v: DetalleVehiculo; onCambio: (abierto: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [dura, setDura] = useState(0)
  const [tramo, setTramo] = useState<[number, number]>([0, 0])
  const [avance, setAvance] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lista, setLista] = useState<{ par: Blob; chica: Blob } | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const sigue = useRef(true)
  const subir = useSubirVuelta(v.id)

  useEffect(
    () => () => {
      sigue.current = false
    },
    [],
  )
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  function mover(cual: 0 | 1, segundo: number) {
    const nuevo: [number, number] = cual === 0 ? [Math.min(segundo, tramo[1] - 1), tramo[1]] : [tramo[0], Math.max(segundo, tramo[0] + 1)]
    setTramo(nuevo)
    if (video.current) video.current.currentTime = nuevo[cual]
  }

  async function crear() {
    setError(null)
    setAvance(0)
    sigue.current = true
    try {
      const { vueltaDeVideo } = await import('@/noche')
      const par = await vueltaDeVideo(video.current!, tramo[0], tramo[1], setAvance, () => sigue.current)
      const [, chica] = separar(await par.arrayBuffer())!
      setLista({ par, chica: new Blob([chica]) })
    } catch (e) {
      if (sigue.current) setError(mensajeDeError(e))
    } finally {
      setAvance(null)
    }
  }

  return (
    <Dialogo
      abierto
      onCambio={onCambio}
      titulo={v.vuelta ? 'Cambiar la vuelta al carro' : 'Crear la vuelta al carro'}
      descripcion="Graba de 8 a 20 segundos caminando despacio alrededor del carro, con el carro completo en la pantalla y sin personas enfrente."
      ancho="sm:max-w-xl"
    >
      <div className="flex flex-col gap-4">
        <ErrorFormulario mensaje={error ?? (subir.error ? mensajeDeError(subir.error) : null)} />
        {lista ? (
          <div className="flex justify-center">
            <Girar archivo={lista.chica} />
          </div>
        ) : (
          <>
            {url && (
              <video
                ref={video}
                src={url}
                muted
                playsInline
                preload="auto"
                className="mx-auto max-h-[46dvh] rounded-lg bg-black"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration
                  if (!Number.isFinite(d) || d < 2) return setError('El video es muy corto. Graba al menos 8 segundos.')
                  setDura(d)
                  setTramo([0, Math.max(1, d - 0.1)])
                }}
                onError={() => setError('Este navegador no puede leer ese video. Prueba desde el teléfono con el que se grabó, o con un MP4.')}
              />
            )}
            {url && dura > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {(['Desde', 'Hasta'] as const).map((etiqueta, i) => (
                  <label key={etiqueta} className="text-sm">
                    <span className="flex justify-between">
                      <span className="font-medium">{etiqueta}</span>
                      <span className="text-muted-foreground">{fmtSegundo(tramo[i])}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={dura - 0.1}
                      step={0.1}
                      value={tramo[i]}
                      disabled={avance !== null}
                      onChange={(e) => mover(i as 0 | 1, Number(e.target.value))}
                      className="mt-1 w-full accent-acento"
                    />
                  </label>
                ))}
              </div>
            )}
            {avance !== null && (
              <div role="status" className="text-sm">
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full origin-left bg-primary transition-transform duration-300" style={{ transform: `scaleX(${avance})` }} />
                </div>
                <p className="mt-2 text-muted-foreground">
                  {avance < 0.5 ? 'Buscando el carro en cada momento del video…' : 'Pasándolo a anochecer…'} Tarda unos minutos. No cierres esta pestaña.
                </p>
              </div>
            )}
          </>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {avance === null && (
            <Button asChild variant="outline" className="h-9 cursor-pointer">
              <label>
                {url ? 'Usar otro video' : 'Elegir el video'}
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  onChange={(e) => {
                    const archivo = e.target.files?.[0]
                    if (!archivo) return
                    setError(null)
                    setLista(null)
                    setDura(0)
                    setUrl(URL.createObjectURL(archivo))
                  }}
                />
              </label>
            </Button>
          )}
          {!lista && url && dura > 0 && avance === null && (
            <Button className="h-9" onClick={() => void crear()}>
              Crear la vuelta
            </Button>
          )}
          {lista && (
            <Button className="h-9" disabled={subir.isPending} onClick={() => subir.mutate(lista.par, { onSuccess: () => onCambio(false) })}>
              {subir.isPending ? 'Guardando…' : 'Guardar en el catálogo'}
            </Button>
          )}
        </div>
      </div>
    </Dialogo>
  )
}
