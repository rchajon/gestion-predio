/** Revisa lo que llega antes de mandarlo a la base, con las mismas reglas que usan los formularios. */
import { FILAS_POR_ENVIO, leerCarros, leerClientes, type Hoja } from '../src/panel/lib/hojas.ts'
import { leerNumero, NUMEROS, validarCliente, validarCorreo, validarMapa, validarRed, validarTelefono, validarVideo, validarVin, type Numero, type Resultado } from '../src/panel/lib/validar.ts'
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
  /** El panel ya leyó la hoja y mostró los errores, pero aquí se vuelve a leer completa. */
  importar(d) {
    const hoja = d.hoja as Hoja
    if (!Array.isArray(hoja) || !hoja.every((f) => Array.isArray(f) && f.every((c) => typeof c === 'string'))) throw new ErrorApi(400, 'La petición no se entiende.')
    if (hoja.length > FILAS_POR_ENVIO + 1) throw new ErrorApi(413, `Son demasiadas filas. Sube hasta ${FILAS_POR_ENVIO} a la vez.`)
    const { errores, ...lista } = d.tipo === 'clientes' ? leerClientes(hoja) : leerCarros(hoja)
    if (errores.length) throw new ErrorApi(422, errores[0])
    return lista
  },
  guardar_publicacion(d) {
    const equipo = (Array.isArray(d.equipo) ? d.equipo : []).map((x) => texto(x, 40)).filter(Boolean)
    return { ...d, equipo, tiktok: exigir('tiktok', validarVideo(texto(d.tiktok, 300))), descripcion: texto(d.descripcion, 600) }
  },
  guardar_ajustes(d) {
    const telefono = (campo: string) => {
      const t = texto(d[campo])
      return t ? `502${exigir(campo, validarTelefono(t))}` : ''
    }
    const tiktok = texto(d.tiktok, 80).replace(/^(https:\/\/(www\.)?tiktok\.com\/)?@?/, '').replace(/[/?].*$/, '')
    if (!/^[\w.]{0,24}$/.test(tiktok)) throw new ErrorApi(422, 'Revisa los datos marcados.', { tiktok: 'Escribe solo el nombre de la cuenta, sin espacios.' })
    return {
      nombre: texto(d.nombre, 60),
      direccion: texto(d.direccion, 120),
      mapa: exigir('mapa', validarMapa(texto(d.mapa, 500))),
      horario: texto(d.horario, 80),
      correo: exigir('correo', validarCorreo(texto(d.correo, 120))),
      whatsapp: telefono('whatsapp'),
      whatsappOtro: telefono('whatsappOtro'),
      whatsappCompra: telefono('whatsappCompra'),
      whatsappPrueba: telefono('whatsappPrueba'),
      tiktok,
      seguidores: texto(d.seguidores, 10),
      facebook: exigir('facebook', validarRed('facebook', texto(d.facebook))),
      instagram: exigir('instagram', validarRed('instagram', texto(d.instagram))),
      youtube: exigir('youtube', validarRed('youtube', texto(d.youtube))),
      verPlaca: d.verPlaca === true,
    }
  },
}

function vehiculo(d: Datos): Datos {
  const ficha = (d.ficha && typeof d.ficha === 'object' ? d.ficha : {}) as Datos
  if (!texto(d.marca) || !texto(d.modelo)) throw new ErrorApi(422, 'Escribe la marca y la línea.')
  if (!texto(ficha.color)) throw new ErrorApi(422, 'Escribe el color.')
  const numeros = Object.fromEntries(
    (Object.keys(NUMEROS) as Numero[]).map((campo) => {
      const n = leerNumero(campo, ficha[campo])
      if (n === undefined) throw new ErrorApi(422, `Revisa el número de ${campo}.`)
      return [campo, n]
    }),
  )
  return { ...d, version: texto(d.version, 30), ficha: { ...ficha, ...numeros, vin: exigir('vin', validarVin(texto(ficha.vin))) } }
}

export const preparar = (operacion: string, datos: Datos): Datos => (Object.hasOwn(REVISIONES, operacion) ? REVISIONES[operacion]!(datos) : datos)
