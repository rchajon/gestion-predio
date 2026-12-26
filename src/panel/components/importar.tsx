import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Download, Upload } from 'lucide-react'
import plantillaCarros from '../../../plantilla-carros.csv?url'
import plantillaClientes from '../../../plantilla-clientes.csv?url'
import { importar } from '@/api/endpoints'
import { ErrorFormulario } from '@/components/campo'
import { Panel } from '@/components/panel'
import { Button } from '@/components/ui/button'
import { fmtEntero, fmtQ } from '@/lib/format'
import { mensajeDeError } from '@/lib/formulario'
import { FILAS_POR_ENVIO, leerCarros, leerClientes, leerHoja, tipoDeHoja, type CarroDeLista, type Hoja } from '@/lib/hojas'

type Lectura =
  | { estado: 'mal'; archivo: string; errores: string[] }
  | { estado: 'lista'; archivo: string; tipo: 'carros'; hoja: Hoja; total: number; carros: CarroDeLista[] }
  | { estado: 'lista'; archivo: string; tipo: 'clientes'; hoja: Hoja; total: number }

/** Lee el archivo en la computadora de quien lo sube. Al servidor solo llegan las celdas, y las vuelve a revisar. */
async function leer(archivo: File): Promise<Lectura> {
  const mal = (...errores: string[]): Lectura => ({ estado: 'mal', archivo: archivo.name, errores })
  let hoja: Hoja
  try {
    if (archivo.size > 10 * 1024 * 1024) throw new Error('El archivo pesa más de 10 MB. Deja solo la lista, sin fotos, y vuelve a guardarlo.')
    hoja = await leerHoja(new Uint8Array(await archivo.arrayBuffer()))
  } catch (e) {
    return mal(mensajeDeError(e))
  }
  const tipo = tipoDeHoja(hoja)
  if (!tipo) return mal('No se reconoce la lista. Ponle los mismos títulos de columna que la plantilla.')
  if (tipo === 'carros') {
    const { carros, errores } = leerCarros(hoja)
    if (carros.length > FILAS_POR_ENVIO) return mal(`La hoja trae ${carros.length} carros. Divídela en archivos de hasta ${FILAS_POR_ENVIO}.`)
    if (errores.length) return mal(...errores)
    if (!carros.length) return mal('La hoja tiene los títulos, pero ningún carro.')
    return { estado: 'lista', archivo: archivo.name, tipo, hoja, total: carros.length, carros }
  }
  const { clientes, errores } = leerClientes(hoja)
  if (errores.length) return mal(...errores)
  if (!clientes.length) return mal('La hoja tiene los títulos, pero ningún cliente.')
  return { estado: 'lista', archivo: archivo.name, tipo, hoja, total: clientes.length }
}

/** Los carros van en una sola petición: entran todos o ninguno. Los clientes pueden ser miles y van por partes, porque repetir una parte no los duplica. */
async function guardar({ tipo, hoja }: { tipo: 'carros' | 'clientes'; hoja: Hoja }) {
  const llenas = hoja.filter((f) => f.some(Boolean))
  const inicio = llenas.findIndex((f) => tipoDeHoja([f]) === tipo)
  const [titulos, ...filas] = llenas.slice(inicio)
  const suma = { tipo, nuevos: 0, repetidos: 0 }
  for (let i = 0; i < filas.length; i += FILAS_POR_ENVIO) {
    const r = await importar(tipo, [titulos, ...filas.slice(i, i + FILAS_POR_ENVIO)])
    suma.nuevos += r.nuevos
    suma.repetidos += r.repetidos ?? 0
  }
  return suma
}

const contar = (n: number, tipo: 'carros' | 'clientes') => `${fmtEntero(n)} ${n === 1 ? tipo.slice(0, -1) : tipo}`

export function Importar() {
  const qc = useQueryClient()
  const entrada = useRef<HTMLInputElement>(null)
  const [lectura, setLectura] = useState<Lectura | null>(null)
  const envio = useMutation({
    mutationFn: guardar,
    onSuccess: () => setLectura(null),
    onSettled: () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'yo' }),
  })

  async function elegir(archivo: File | undefined) {
    if (!archivo) return
    envio.reset()
    setLectura(await leer(archivo))
  }

  return (
    <Panel
      titulo="Traer tu lista de Excel"
      descripcion="Sube los carros o los clientes que ya tienes anotados. Nada se guarda hasta que lo confirmes."
      acciones={
        <>
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void elegir(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <Button variant="outline" className="h-9" disabled={envio.isPending} onClick={() => entrada.current?.click()}>
            <Upload aria-hidden />
            Elegir archivo
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {[
            ['Plantilla de carros', plantillaCarros, 'plantilla-carros.csv'],
            ['Plantilla de clientes', plantillaClientes, 'plantilla-clientes.csv'],
          ].map(([etiqueta, url, nombre]) => (
            <a key={nombre} href={url} download={nombre} className="inline-flex items-center gap-1.5 font-medium text-acento underline-offset-4 hover:underline">
              <Download aria-hidden className="size-4" />
              {etiqueta}
            </a>
          ))}
        </p>

        <ErrorFormulario mensaje={envio.error ? mensajeDeError(envio.error) : null} />
        {envio.isSuccess && (
          <p role="status" className="text-sm">
            Se guardaron {contar(envio.data.nuevos, envio.data.tipo)}.{envio.data.repetidos > 0 && ` Otros ${fmtEntero(envio.data.repetidos)} ya estaban y no se tocaron.`}{' '}
            <Link to={envio.data.tipo === 'carros' ? '/inventario' : '/clientes'} className="font-medium text-acento underline-offset-4 hover:underline">
              Ver {envio.data.tipo}
            </Link>
          </p>
        )}

        {lectura?.estado === 'mal' && <Errores archivo={lectura.archivo} errores={lectura.errores} />}
        {lectura?.estado === 'lista' && (
          <div className="flex flex-col gap-3">
            <p role="status" className="text-sm">
              <span className="font-medium">{lectura.archivo}</span>: {contar(lectura.total, lectura.tipo)}, sin errores.
            </p>
            {lectura.tipo === 'carros' && <Muestra carros={lectura.carros} />}
            <div className="flex gap-2">
              <Button className="h-9" disabled={envio.isPending} onClick={() => envio.mutate(lectura)}>
                {envio.isPending ? 'Guardando…' : `Guardar ${contar(lectura.total, lectura.tipo)}`}
              </Button>
              <Button variant="ghost" className="h-9" disabled={envio.isPending} onClick={() => setLectura(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  )
}

const VISIBLES = 50

function Errores({ archivo, errores }: { archivo: string; errores: string[] }) {
  return (
    <div role="alert" className="rounded-sm border border-bad-text/30 bg-bad-subtle px-3 py-2 text-sm text-bad-text">
      <p className="font-medium">
        No se guardó nada de {archivo}. {errores.length === 1 ? 'Corrige esto' : `Corrige estos ${fmtEntero(errores.length)} puntos`} y vuelve a subirlo.
      </p>
      <ul className="mt-1 max-h-56 overflow-y-auto">
        {errores.slice(0, VISIBLES).map((e) => (
          <li key={e}>{e}</li>
        ))}
        {errores.length > VISIBLES && <li>Y {fmtEntero(errores.length - VISIBLES)} más.</li>}
      </ul>
    </div>
  )
}

/** Unas filas y los totales: sirve para notar que se tomó la columna equivocada antes de guardar. */
function Muestra({ carros }: { carros: CarroDeLista[] }) {
  const conPrecio = carros.filter((c) => c.venta !== null).length
  const propios = carros.filter((c) => c.modalidad === 'propio')
  const datos = [
    ['Salen en el catálogo', fmtEntero(conPrecio)],
    ['Quedan en preparación, sin precio de venta', fmtEntero(carros.length - conPrecio)],
    ['Comprados por el predio', `${fmtEntero(propios.length)}, por ${fmtQ(propios.reduce((s, c) => s + c.compra, 0))}`],
    ['En consignación', fmtEntero(carros.length - propios.length)],
  ]
  return (
    <>
      <dl className="rounded-sm border bg-muted/50 px-3 py-2 text-sm">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="flex justify-between gap-4 py-0.5">
            <dt className="text-muted-foreground">{etiqueta}</dt>
            <dd className="text-right">{valor}</dd>
          </div>
        ))}
      </dl>
      <ul className="divide-y text-sm" aria-label="Primeros carros de la hoja">
        {carros.slice(0, 3).map((c, i) => (
          <li key={i} className="flex flex-wrap justify-between gap-x-4 py-1.5">
            <span className="font-medium">
              {c.marca} {c.modelo} {c.anio}
            </span>
            <span className="text-muted-foreground">
              {c.modalidad === 'propio' ? 'costó' : 'acordado en'} {fmtQ(c.compra)}
              {c.venta !== null && `, se vende en ${fmtQ(c.venta)}`}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
