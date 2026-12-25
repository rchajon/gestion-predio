/** Revisa lo que llega antes de mandarlo a la base, con las mismas reglas que usan los formularios. */
import { validarCliente, validarTelefono, validarVin, type Resultado } from '../src/panel/lib/validar.ts'
import { ErrorApi } from './errores.ts'

type Datos = Record<string, unknown>

const texto = (v: unknown, largo = 200) => (typeof v === 'string' ? v.trim().slice(0, largo) : '')

function exigir(campo: string, r: Resultado): string {
  if (r.ok) return r.valor
  throw new ErrorApi(422, r.error, { [campo]: r.error })
}

const REVISIONES: Record<string, (d: Datos) => Datos> = {
  registrar_compra: vehiculo,
  actualizar_ficha: vehiculo,
  guardar_cliente(d) {
    const { errores, datos } = validarCliente({
      tipoDoc: texto(d.tipoDoc) as 'dpi',
      nombres: texto(d.nombres, 80),
      apellidos: texto(d.apellidos, 80),
      documento: texto(d.documento, 30),
      nit: texto(d.nit, 20),
      telefono: texto(d.telefono, 30),
      correo: texto(d.correo, 120),
      direccion: texto(d.direccion, 120),
    })
    if (Object.keys(errores).length) throw new ErrorApi(422, 'Revisa los datos marcados.', errores)
    return { id: d.id, ...datos }
  },
  guardar_ajustes(d) {
    const whatsapp = texto(d.whatsapp)
    const tasa = Number(d.tasa)
    if (!Number.isFinite(tasa) || tasa < 0 || tasa > 1) throw new ErrorApi(422, 'Revisa los datos marcados.', { tasa: 'Escribe una tasa entre 0 y 100.' })
    return {
      nombre: texto(d.nombre, 60),
      direccion: texto(d.direccion, 120),
      horario: texto(d.horario, 80),
      whatsapp: whatsapp ? `502${exigir('whatsapp', validarTelefono(whatsapp))}` : '',
      tasa,
      tema: d.tema === 'dia' ? 'dia' : 'noche',
    }
  },
}

function vehiculo(d: Datos): Datos {
  const ficha = (d.ficha && typeof d.ficha === 'object' ? d.ficha : {}) as Datos
  if (!texto(d.marca) || !texto(d.modelo)) throw new ErrorApi(422, 'Escribe la marca y el modelo.')
  if (!texto(ficha.color)) throw new ErrorApi(422, 'Escribe el color.')
  return { ...d, ficha: { ...ficha, vin: exigir('vin', validarVin(texto(ficha.vin))) } }
}

export const preparar = (operacion: string, datos: Datos): Datos => (Object.hasOwn(REVISIONES, operacion) ? REVISIONES[operacion]!(datos) : datos)
