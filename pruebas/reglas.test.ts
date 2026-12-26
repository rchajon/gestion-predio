import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { restaurar } from '../scripts/restaurar.ts'
import { baseDePrueba, crearEquipo, DIA, hace, rechazo } from './base.ts'

let p: Awaited<ReturnType<typeof baseDePrueba>>
let cliente: string
const D = 'sesion-dueno'
const V = 'sesion-vendedora'

const ficha = { color: 'Blanco', combustible: 'Gasolina', transmision: 'Mecánica', motor: '1.8', cilindros: 4, puertas: 4, asientos: null, uso: 'Particular', kilometraje: 80_000, vin: '', numeroMotor: '', cuatroPorCuatro: false }
const carro = { marca: 'Toyota', modelo: 'Corolla', version: 'LE', anio: 2018, carroceria: 'Sedán', placa: 'p 123abc', modalidad: 'propio', ficha }
const comprar = async (extra: object = {}): Promise<string> =>
  (await p.pedir(D, 'registrar_compra', { ...carro, fechaCompra: hace(10), precioCompra: 80_000, proveedorId: cliente, ...extra })).id
const venta = (extra: object = {}) => ({ fecha: hace(0), precio: 100_000, vendedorId: 2, formaPago: 'Contado', comision: 1_500, compradorId: cliente, ...extra })
const publicado = async (id: string) => (await p.comoApi('select app.catalogo_publico()::text')).carros.find((c: { id: string }) => c.id === id.toLowerCase())

beforeAll(async () => {
  p = await baseDePrueba()
  await crearEquipo(p.base)
  expect(await p.pedir(D, 'entrar', { correo: 'DUENO@prueba.com', clave: 'clave-dueno' })).toMatchObject({ rol: 'dueno' })
  expect(await p.pedir(V, 'entrar', { correo: 'ventas@prueba.com', clave: 'clave-ventas' })).toMatchObject({ rol: 'vendedor' })
  cliente = (await p.pedir(V, 'guardar_cliente', persona({ nombres: 'Ana', documento: '1000000000101' }))).id
})
afterAll(() => p.base.cerrar())

function persona(extra: object) {
  return { tipoDoc: 'dpi', nombres: 'X', apellidos: 'López', documento: '', nit: 'CF', telefono: '55123456', correo: '', direccion: '', ...extra }
}

describe('una venta', () => {
  it('cambia la ganancia, y corregirla o anularla la recalcula sin borrar nada', async () => {
    const id = await comprar()
    await p.pedir(D, 'agregar_gasto', { id, fecha: hace(5), tipo: 'mecanica', descripcion: 'Frenos', monto: 2_000 })
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    let v = await p.pedir(D, 'vehiculo', { id })
    expect([v.fase, v.costoTotal, v.ganancia]).toEqual(['vendido', 83_500, 16_500])

    await p.pedir(D, 'corregir_venta', { id, ...venta({ precio: 95_000, comision: 1_000 }), motivo: 'Precio mal escrito' })
    v = await p.pedir(D, 'vehiculo', { id })
    expect([v.venta.precio, v.costoTotal, v.ganancia]).toEqual([95_000, 83_000, 12_000])

    await p.pedir(D, 'anular_venta', { id, motivo: 'El banco no aprobó' })
    v = await p.pedir(D, 'vehiculo', { id })
    expect([v.fase, v.venta, v.costoTotal, v.ganancia]).toEqual(['disponible', null, 82_000, null])
    expect(v.historial.map((h: { texto: string }) => h.texto)).toEqual([
      'Anuló la venta de Q95,000. Motivo: El banco no aprobó',
      'Corrigió la venta: Q95,000 (antes Q100,000). Motivo: Precio mal escrito',
      'Registró la venta por Q100,000',
      'Registró la compra por Q80,000',
    ])
    const [[guardadas]] = await p.base.consultar('select count(*) from app.ventas where vehiculo_id = app.num($1)', [id])
    expect(guardadas).toBe('2')
  })

  it('solo se registra una vez y solo la registra el dueño', async () => {
    const id = await comprar()
    expect(await rechazo(p.pedir(V, 'registrar_venta', { id, ...venta() }))).toBe('PA403')
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    expect(await rechazo(p.pedir(D, 'registrar_venta', { id, ...venta() }))).toBe('PA409')
    expect(await rechazo(p.pedir(D, 'a_la_venta', { id, fecha: hace(0), precioPedido: 1 }))).toBe('PA409')
  })

  it('rechaza fechas imposibles, montos en cero y datos que no existen', async () => {
    const id = await comprar()
    for (const malo of [{ fecha: hace(-1) }, { fecha: hace(11) }, { precio: 0 }, { comision: -1 }, { compradorId: 'C-9999' }, { vendedorId: 99 }, { vendedorId: null }])
      expect(await rechazo(p.pedir(D, 'registrar_venta', { id, ...venta(malo) })), JSON.stringify(malo)).toBe('PA422')
    expect((await p.pedir(D, 'vehiculo', { id })).fase).toBe('preparacion')
  })

  it('no deja anular la comisión suelta: es parte de la venta', async () => {
    const id = await comprar()
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    const { gastos } = await p.pedir(D, 'vehiculo', { id })
    expect(await rechazo(p.pedir(D, 'anular_gasto', { id, gastoId: gastos[0].id, motivo: 'prueba' }))).toBe('PA409')
  })
})

describe('consignación', () => {
  it('lo acordado no es dinero del predio hasta que el carro se vende', async () => {
    const total = async () => {
      const r = await p.pedir(D, 'resumen', { rango: 'mes' })
      return { compras: r.actual.compras, comprados: r.actual.comprados, invertido: r.sinVender.invertido, ganancia: r.actual.ganancia }
    }
    const antes = await total()
    const id = await comprar({ modalidad: 'consignacion', fechaCompra: hace(0), precioCompra: 60_000 })
    await p.pedir(D, 'agregar_gasto', { id, fecha: hace(0), tipo: 'limpieza', descripcion: '', monto: 500 })
    expect(await total()).toEqual({ ...antes, invertido: antes.invertido + 500 })
    await p.pedir(D, 'registrar_venta', { id, ...venta({ precio: 70_000, comision: 0 }) })
    expect(await total()).toEqual({ ...antes, compras: antes.compras + 60_000, ganancia: antes.ganancia + 9_500 })
  })
})

describe('un vendedor', () => {
  it('nunca recibe costos, gastos, ganancia, historial ni a quién se le compró', async () => {
    const id = await comprar()
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    const detalle = await p.pedir(V, 'vehiculo', { id })
    const lista = await p.pedir(V, 'inventario', { fase: 'todos', orden: 'ganancia' })
    for (const v of [detalle, ...lista.filas]) for (const campo of ['precioCompra', 'totalGastos', 'costoTotal', 'ganancia', 'proveedorId']) expect(v).not.toHaveProperty(campo)
    expect([detalle.gastos, detalle.historial, detalle.proveedor]).toEqual([[], [], null])
    const c = await p.pedir(V, 'cliente', { id: cliente })
    expect(c.negocios.filter((n: { tipo: string }) => n.tipo === 'vendio').every((n: { monto: unknown }) => n.monto === null)).toBe(true)
  })

  it('no puede usar lo que es del dueño', async () => {
    const id = await comprar()
    for (const o of ['resumen', 'reporte_mes', 'meses_reporte', 'reporte_inventario', 'ajustes', 'guardar_ajustes', 'guardar_usuario', 'registrar_compra', 'actualizar_ficha', 'a_la_venta', 'sacar_de_venta', 'corregir_venta', 'anular_venta', 'agregar_gasto', 'anular_gasto', 'asignar_cliente'])
      expect(await rechazo(p.pedir(V, o, { id })), o).toBe('PA403')
  })

  it('agrega fotos y notas, pero no borra las notas de otros', async () => {
    const id = await comprar()
    const nota = await p.pedir(D, 'agregar_nota', { id, texto: 'Falta la segunda llave' })
    expect(await rechazo(p.pedir(V, 'eliminar_nota', { id, notaId: nota.id }))).toBe('PA403')
    const mia = await p.pedir(V, 'agregar_nota', { id, texto: 'Vienen a verlo el sábado' })
    await p.pedir(V, 'eliminar_nota', { id, notaId: mia.id })
    await p.pedir(V, 'agregar_foto', { id, foto: '00000000-0000-4000-8000-000000000001' })
    expect((await p.pedir(V, 'vehiculo', { id })).portada).toBe('00000000-0000-4000-8000-000000000001')
  })
})

describe('el acceso', () => {
  it('sin sesión, o al desactivar a alguien, no se puede hacer nada', async () => {
    expect(await rechazo(p.pedir('inventada', 'inventario'))).toBe('PA401')
    await p.pedir(D, 'guardar_usuario', { nombre: 'Temporal', correo: 'temporal@prueba.com', clave: 'clave-temporal', rol: 'vendedor' })
    await p.pedir('T', 'entrar', { correo: 'temporal@prueba.com', clave: 'clave-temporal' })
    const { id } = await p.pedir('T', 'yo')
    await p.pedir(D, 'guardar_usuario', { id, nombre: 'Temporal', correo: 'temporal@prueba.com', rol: 'vendedor', activo: false })
    expect(await rechazo(p.pedir('T', 'inventario'))).toBe('PA401')
    expect((await p.pedir('T2', 'entrar', { correo: 'temporal@prueba.com', clave: 'clave-temporal' })).error).toMatch(/correctos/)
  })

  it('se bloquea después de 8 claves malas, aunque la siguiente sea la buena', async () => {
    await p.pedir(D, 'guardar_usuario', { nombre: 'Otra', correo: 'otra@prueba.com', clave: 'clave-buena', rol: 'vendedor' })
    for (let i = 0; i < 8; i++) expect((await p.pedir('X', 'entrar', { correo: 'otra@prueba.com', clave: 'mala' })).error).toMatch(/correctos/)
    expect((await p.pedir('X', 'entrar', { correo: 'otra@prueba.com', clave: 'clave-buena' })).error).toMatch(/15 minutos/)
  })

  it('el dueño no se puede quedar sin acceso', async () => {
    const yo = await p.pedir(D, 'yo')
    expect(await rechazo(p.pedir(D, 'guardar_usuario', { ...yo, rol: 'vendedor' }))).toBe('PA409')
    expect(await rechazo(p.pedir(D, 'guardar_usuario', { ...yo, activo: false }))).toBe('PA409')
  })

  it('el servidor no puede leer ni cambiar las tablas, ni usar las funciones internas', async () => {
    expect(await rechazo(p.comoApi('select clave from app.usuarios limit 1'))).toBe('42501')
    expect(await rechazo(p.comoApi('delete from app.ventas'))).toBe('42501')
    expect(await rechazo(p.comoApi(`select app.deshacer_venta(1, 'x')::text`))).toBe('42501')
  })

  it('nadie puede cambiar el historial ni la bitácora', async () => {
    await expect(p.base.ejecutar('update app.historial set texto = null')).rejects.toThrow(/no se puede modificar/)
    await expect(p.base.ejecutar('delete from app.bitacora')).rejects.toThrow(/no se puede modificar/)
  })
})

describe('un carro que sale de la venta', () => {
  it('pasa a preparación o a reparación, conserva su precio y vuelve a la venta', async () => {
    const id = await comprar()
    const estado = async () => {
      const v = await p.pedir(D, 'vehiculo', { id })
      return [v.fase, v.precioPedido, v.historial[0].texto]
    }
    const conteo = async (fase: string) => (await p.pedir(D, 'inventario', { fase })).conteos
    await p.pedir(D, 'sacar_de_venta', { id, fase: 'reparacion' })
    expect(await estado()).toEqual(['reparacion', null, 'Lo pasó a reparación'])
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 95_000 })
    expect((await estado()).slice(0, 2)).toEqual(['disponible', 95_000])

    const antes = await conteo('predio')
    await p.pedir(D, 'sacar_de_venta', { id, fase: 'reparacion' })
    expect(await estado()).toEqual(['reparacion', 95_000, 'Lo pasó a reparación. Pedía Q95,000'])
    expect(await publicado(id)).toBeUndefined()
    const { filas, total, conteos } = await p.pedir(D, 'inventario', { fase: 'reparacion' })
    expect([filas.map((f: { id: string }) => f.id), total]).toEqual([[id], 1])
    expect(conteos).toEqual({ ...antes, reparacion: antes.reparacion + 1, disponible: antes.disponible - 1 })
    expect((await p.pedir(D, 'resumen', { rango: 'mes' })).sinVender.enReparacion).toBe(1)
    expect((await p.pedir(D, 'reporte_inventario', { fase: 'reparacion' })).filas.length).toBe(1)

    await p.pedir(D, 'sacar_de_venta', { id, fase: 'preparacion' })
    expect(await estado()).toEqual(['preparacion', 95_000, 'Lo pasó a preparación'])
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(0), precioPedido: 95_000 })
    expect(await estado()).toEqual(['disponible', 95_000, 'Lo puso a la venta en Q95,000'])
  })

  it('no aplica a uno vendido, y al vender uno que estaba en el taller deja de estarlo', async () => {
    const id = await comprar()
    expect(await rechazo(p.pedir(D, 'sacar_de_venta', { id, fase: 'vendido' }))).toBe('PA422')
    await p.pedir(D, 'sacar_de_venta', { id, fase: 'reparacion' })
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    expect(await rechazo(p.pedir(D, 'sacar_de_venta', { id, fase: 'reparacion' }))).toBe('PA409')
    await p.pedir(D, 'anular_venta', { id, motivo: 'Se arrepintió' })
    expect((await p.pedir(D, 'vehiculo', { id })).fase).toBe('disponible')
  })
})

describe('la sesión', () => {
  it('dura 12 horas sin uso, y usarla la renueva', async () => {
    const quedan = async () => Number((await p.base.consultar(`select extract(epoch from vence - now()) / 3600 from app.sesiones where token = 'corta'`))[0]?.[0])
    const faltando = (horas: number) => p.base.consultar(`update app.sesiones set vence = now() + make_interval(hours => $1) where token = 'corta'`, [horas])
    await p.pedir('corta', 'entrar', { correo: 'ventas@prueba.com', clave: 'clave-ventas' })
    expect(await quedan()).toBeCloseTo(12, 1)
    await faltando(2)
    await p.pedir('corta', 'yo')
    expect(await quedan()).toBeCloseTo(12, 1)
    await faltando(-1)
    expect(await rechazo(p.pedir('corta', 'yo'))).toBe('PA401')
  })
})

describe('el catálogo público', () => {
  it('solo muestra lo que está a la venta y nunca datos internos', async () => {
    const id = await comprar({ ficha: { ...ficha, vin: 'JTDBR32E720012345' } })
    expect(await publicado(id)).toBeUndefined()
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 99_900 })
    const c = await publicado(id)
    expect(c).toMatchObject({ precio: 99_900, vendido: false, caja: 'Mecánica', tipo: 'Sedán', version: 'LE', cilindros: 4, puertas: 4, asientos: null, uso: 'Particular', equipo: [] })
    expect(Object.keys(c).sort()).toEqual([
      'anio', 'asientos', 'caja', 'cilindros', 'color', 'combustible', 'cuatroPorCuatro', 'descripcion', 'desde', 'destacado', 'equipo', 'fotos', 'id', 'inactivo', 'km', 'marca', 'modelo', 'motor',
      'precio', 'puertas', 'revision', 'soloEfectivo', 'tiktok', 'tipo', 'uso', 'vendido', 'version', 'vuelta',
    ])
    await p.pedir(D, 'a_la_venta', { id, precioPedido: 95_000 })
    expect((await publicado(id)).precio).toBe(95_000)
    await p.pedir(D, 'sacar_de_venta', { id, fase: 'preparacion' })
    expect(await publicado(id)).toBeUndefined()
  })

  it('la placa y el VIN salen solo si el predio lo decide, y nunca los de un carro vendido', async () => {
    const vin = '3VWFE21C04M000001'
    const id = await comprar({ ficha: { ...ficha, vin } })
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 99_900 })
    await p.pedir(D, 'guardar_ajustes', { nombre: 'Predio', verPlaca: true })
    expect(await publicado(id)).toMatchObject({ placa: 'P 123ABC', vin })
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    expect(await publicado(id)).not.toHaveProperty('placa')
    await p.pedir(D, 'guardar_ajustes', { nombre: 'Predio' })
    expect((await p.pedir(D, 'ajustes')).verPlaca).toBe(false)
  })

  it('lleva los datos y las redes del predio, y el número de prueba solo con datos de muestra', async () => {
    const datos = {
      nombre: 'Predio', direccion: 'Zona 1', mapa: 'https://maps.app.goo.gl/abc', horario: 'Lunes a sábado', correo: 'ventas@predio.com', whatsapp: '50255120000', whatsappOtro: '', whatsappCompra: '',
      tiktok: 'predio', facebook: 'https://www.facebook.com/predio', instagram: 'https://www.instagram.com/predio', youtube: 'https://www.youtube.com/@predio',
    }
    const predio = async () => (await p.comoApi('select app.catalogo_publico()::text')).predio
    await p.pedir(D, 'guardar_ajustes', { ...datos, whatsappPrueba: '50255129999' })
    expect(await predio()).toEqual({ ...datos, ejemplo: false, whatsappPrueba: '', visitas: false })
    await p.base.consultar('update app.configuracion set ejemplo = true')
    await p.pedir(D, 'guardar_ajustes', { ...datos, whatsappPrueba: '50255129999' })
    expect(await predio()).toEqual({ ...datos, ejemplo: true, whatsappPrueba: '50255129999', visitas: false })
    await p.base.consultar(`update app.configuracion set ejemplo = false, whatsapp_prueba = ''`)
    expect(await rechazo(p.pedir(D, 'guardar_ajustes', { ...datos, facebook: 'https://otra.com/predio' }))).toBe('23514')
  })
})

describe('cómo se enseña un carro', () => {
  const publicar = { equipo: [' Neblineras ', '', 'neblineras', 'Aros de aleación'], revision: { motor: { bien: true, detalle: 'se ignora' }, caja: { bien: false, detalle: ' Empieza a fallar ' }, otra: { bien: true } }, inactivo: true, soloEfectivo: true, tiktok: 'https://www.tiktok.com/@x/video/1', destacado: true, descripcion: 'Un solo dueño.' }

  it('lo cambia el dueño, queda en el historial y sale en el catálogo', async () => {
    const id = await comprar({ ficha: { ...ficha, kilometraje: null } })
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 50_000 })
    expect(await rechazo(p.pedir(V, 'guardar_publicacion', { id, ...publicar }))).toBe('PA403')
    await p.pedir(D, 'guardar_publicacion', { id, ...publicar })
    const revision = { motor: { bien: true, detalle: '' }, caja: { bien: false, detalle: 'Empieza a fallar' } }
    expect(await publicado(id)).toMatchObject({ revision, inactivo: true, soloEfectivo: true, destacado: true, tiktok: publicar.tiktok, descripcion: 'Un solo dueño.', km: null })
    const v = await p.pedir(D, 'vehiculo', { id })
    expect(v.publicacion.revision).toEqual(revision)
    // Los accesorios quedan sin espacios de más ni repetidos, en el orden en que se eligieron.
    expect(v.publicacion.equipo).toEqual(['Neblineras', 'Aros de aleación'])
    expect(v.historial[0].texto).toBe('Lo marcó como inactivo en la SAT')
    await p.pedir(D, 'actualizar_ficha', { id, ...carro, version: 'XLE', ficha: { ...ficha, puertas: 5, uso: '' } })
    const w = await p.pedir(D, 'vehiculo', { id })
    expect(w.historial[0].texto).toBe('Cambió kilometraje de sin registrar a 80,000')
    expect([w.version, w.ficha.puertas, w.ficha.asientos, w.ficha.uso]).toEqual(['XLE', 5, null, ''])
    // Editar la ficha no toca lo que se enseña en el catálogo.
    expect(w.publicacion).toEqual(v.publicacion)
    expect((await p.pedir(V, 'inventario', { q: 'corolla xle' })).total).toBe(1)
  })

  it('una parte con detalle tiene que decir cuál', async () => {
    const id = await comprar()
    const intento = p.pedir(D, 'guardar_publicacion', { id, ...publicar, revision: { carroceria: { bien: false, detalle: '  ' } } })
    await expect(intento).rejects.toMatchObject({ code: 'PA422', detail: expect.stringContaining('carroceria') })
    expect(await rechazo(p.pedir(D, 'guardar_publicacion', { id, ...publicar, tiktok: 'https://otra.com/x' }))).toBe('23514')
  })

  it('la foto de anochecer reemplaza a la original en el catálogo, y se puede volver a ella', async () => {
    const id = await comprar()
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 50_000 })
    const [foto, noche, otra] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    await p.pedir(V, 'agregar_foto', { id, foto, peso: 200_000 })
    expect((await publicado(id)).fotos).toEqual([{ url: `/fotos/${foto}`, noche: false }])
    expect(await p.pedir(V, 'poner_noche', { foto, noche, peso: 90_000 })).toEqual({ sobran: [] })
    expect((await publicado(id)).fotos).toEqual([{ url: `/fotos/${noche}`, noche: true }])
    expect((await p.pedir(V, 'vehiculo', { id })).portada).toBe(noche)
    // Lo que se reemplaza se tiene que borrar del almacén, en sus dos tamaños.
    expect(await p.pedir(V, 'poner_noche', { foto, noche: otra, peso: 90_000 })).toEqual({ sobran: [noche, `${noche}-m`] })
    expect(await p.pedir(V, 'poner_noche', { foto })).toEqual({ sobran: [otra, `${otra}-m`] })
    expect((await publicado(id)).fotos).toEqual([{ url: `/fotos/${foto}`, noche: false }])
    await p.pedir(V, 'poner_noche', { foto, noche, peso: 90_000 })
    expect(await p.pedir(V, 'quitar_foto', { id, foto })).toEqual({ sobran: [foto, noche, `${noche}-m`] })
    expect(await rechazo(p.pedir(V, 'poner_noche', { foto, noche, peso: 1 }))).toBe('PA404')
  })

  it('la vuelta solo se ofrece mientras el carro está a la venta', async () => {
    const id = await comprar()
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 50_000 })
    const vuelta = crypto.randomUUID()
    await p.pedir(V, 'poner_vuelta', { id, vuelta, peso: 4_000_000 })
    expect((await publicado(id)).vuelta).toBe(`/fotos/${vuelta}`)
    await p.pedir(D, 'registrar_venta', { id, ...venta() })
    expect(await publicado(id)).toMatchObject({ vendido: true, vuelta: null })
    expect(await p.pedir(V, 'poner_vuelta', { id })).toEqual({ sobran: [vuelta, `${vuelta}-m`] })
  })
})

describe('los clientes', () => {
  it('la lista dice cuánto compró y vendió cada uno, y al vendedor no le llega lo que se pagó', async () => {
    const { id: quien } = await p.pedir(D, 'guardar_cliente', persona({ nombres: 'Marta', apellidos: 'Solís', documento: '3000000000101' }))
    await comprar({ precioCompra: 7_000_000, proveedorId: quien })
    await comprar({ precioCompra: 3_000_000, proveedorId: quien })
    const suyo = await comprar({ modelo: 'Hilux', version: '', anio: 2020 })
    await p.pedir(D, 'registrar_venta', { id: suyo, ...venta({ precio: 150_000, compradorId: quien }) })
    const primera = async (sesion: string) => (await p.pedir(sesion, 'clientes', { orden: 'monto' })).filas[0]
    expect(await primera(D)).toMatchObject({ id: quien, vendio: 2, vendioMonto: 10_000_000, compro: 1, comproMonto: 150_000, comproAuto: 'Toyota Hilux 2020' })
    const fila = (await p.pedir(V, 'clientes', { q: 'marta solis' })).filas[0]
    expect([fila.vendio, fila.vendioMonto, fila.comproMonto]).toEqual([2, null, 150_000])
    // Una venta anulada ya no cuenta.
    await p.pedir(D, 'anular_venta', { id: suyo, motivo: 'Se arrepintió' })
    expect(await primera(D)).toMatchObject({ compro: 0, comproMonto: 0, comproAuto: null })
  })

  it('no se repiten, y puede haber empresas y extranjeros', async () => {
    const intento = p.pedir(V, 'guardar_cliente', persona({ nombres: 'Otra', documento: '1000000000101' }))
    await expect(intento).rejects.toMatchObject({ code: 'PA422', detail: expect.stringContaining('Ya está registrado: Ana López') })
    await p.pedir(V, 'guardar_cliente', persona({ tipoDoc: 'pasaporte', documento: 'A1234567', telefono: '+50371234567' }))
    await p.pedir(V, 'guardar_cliente', persona({ tipoDoc: 'empresa', nombres: 'Transportes, S. A.', apellidos: '', nit: '12345679' }))
    expect(await rechazo(p.pedir(V, 'guardar_cliente', persona({ tipoDoc: 'empresa', nombres: 'Otra, S. A.', apellidos: '', nit: '12345679' })))).toBe('PA422')
    expect((await p.pedir(V, 'buscar_clientes', { q: 'transportes' })).length).toBe(1)
  })

  it('dos carros no pueden tener el mismo VIN', async () => {
    const con = { ficha: { ...ficha, vin: '1FATP8UH3K5159596' } }
    await comprar(con)
    await expect(comprar(con)).rejects.toMatchObject({ code: 'PA409', message: expect.stringContaining('Toyota Corolla LE 2018') })
  })
})

describe('la demostración', () => {
  it('una visita ve lo mismo que el dueño y no puede guardar nada', async () => {
    await p.base.consultar(`insert into app.usuarios (nombre, correo, clave, rol, visita) values ('Visita', 'visita@prueba.com', crypt('clave-visita', gen_salt('bf', 4)), 'dueno', true)`)
    await p.pedir('S', 'entrar', { correo: 'visita@prueba.com', clave: 'clave-visita' })
    expect((await p.comoApi('select app.catalogo_publico()::text')).predio.visitas).toBe(true)
    expect((await p.pedir('S', 'resumen', { rango: 'mes' })).actual).toEqual((await p.pedir(D, 'resumen', { rango: 'mes' })).actual)
    const id = await comprar()
    const foto = '00000000-0000-4000-8000-000000000009'
    const intentos: [string, object][] = [
      ['registrar_compra', { ...carro, fechaCompra: hace(1), precioCompra: 1, proveedorId: cliente }],
      ['registrar_venta', { id, ...venta() }],
      ['agregar_gasto', { id, fecha: hace(0), tipo: 'otro', descripcion: '', monto: 1 }],
      ['agregar_nota', { id, texto: 'hola' }],
      ['agregar_foto', { id, foto }],
      ['poner_vuelta', { id, vuelta: foto, peso: 1 }],
      ['guardar_publicacion', { id }],
      ['guardar_cliente', persona({ nombres: 'Nadie', documento: '2000000000101' })],
      ['guardar_ajustes', { nombre: 'Otro nombre' }],
      ['guardar_usuario', { nombre: 'Intruso', correo: 'x@x.com', clave: '12345678', rol: 'dueno' }],
      ['cambiar_clave', { actual: 'clave-visita', nueva: 'otra-clave-1' }],
    ]
    for (const [operacion, datos] of intentos) expect(await rechazo(p.pedir('S', operacion, datos)), operacion).toBe('25006')
    // Y el dueño sigue trabajando normal.
    await p.pedir(D, 'agregar_nota', { id, texto: 'Todo en orden' })
  })

  it('las fechas de ejemplo avanzan hasta hoy, y las de un predio real no se tocan', async () => {
    const avanzar = () => p.comoApi('select app.avanzar_ejemplo()::text')
    expect(await avanzar()).toEqual({ dias: 0 })
    const antes = (await p.pedir(D, 'inventario', { fase: 'todos' })).filas[0]
    await p.base.consultar(`update app.configuracion set ejemplo = true, ejemplo_al = app.gt(now())::date - 3`)
    const [[bitacora]] = await p.base.consultar('select count(*) from app.bitacora')
    expect(await avanzar()).toEqual({ dias: 3 })
    expect(await avanzar()).toEqual({ dias: 0 })
    const despues = await p.pedir(D, 'vehiculo', { id: antes.id })
    expect(despues.fechaCompra - antes.fechaCompra).toBe(3 * DIA)
    expect(await p.base.consultar('select count(*) from app.bitacora')).toEqual([[bitacora]])
    await p.base.consultar('update app.configuracion set ejemplo = false, ejemplo_al = null')
  })
})

describe('el espacio de las fotos', () => {
  const sobrantes = (mb: number): Promise<{ archivos: string[] }[]> => p.comoApi('select app.fotos_sobrantes($1)::text', [mb * 1_000_000])
  const archivos = async (mb: number) => (await sobrantes(mb)).flatMap((s) => s.archivos)
  const conFotos = async (id: string, cuantas: number) => {
    const fotos = Array.from({ length: cuantas }, () => crypto.randomUUID())
    for (const foto of fotos) await p.pedir(V, 'agregar_foto', { id, foto, peso: 1_000_000 })
    return fotos
  }

  it('al acercarse al límite solo se quitan las de carros vendidos hace más de un mes, y queda la portada', async () => {
    const [viejo, reciente, enVenta] = [await comprar({ fechaCompra: hace(90) }), await comprar({ fechaCompra: hace(90) }), await comprar()]
    const fotos = await conFotos(viejo, 4)
    await conFotos(reciente, 3)
    await conFotos(enVenta, 3)
    await p.pedir(D, 'registrar_venta', { id: viejo, ...venta({ fecha: hace(45) }) })
    await p.pedir(D, 'registrar_venta', { id: reciente, ...venta({ fecha: hace(5) }) })
    // La vuelta es lo primero que se va: con el carro vendido ya no se enseña.
    const [vuelta, noche] = [crypto.randomUUID(), crypto.randomUUID()]
    await p.pedir(V, 'poner_vuelta', { id: viejo, vuelta, peso: 4_000_000 })
    await p.pedir(V, 'poner_noche', { foto: fotos[3], noche, peso: 500_000 })
    const { bytes } = (await p.pedir(D, 'ajustes')).espacio
    const mb = bytes / 1_000_000
    const deVuelta = [vuelta, `${vuelta}-m`]
    const deUltima = [fotos[3], noche, `${noche}-m`]

    expect(await archivos(mb)).toEqual([])
    expect(await archivos(mb - 5)).toEqual([...deVuelta, ...deUltima])
    // Aunque falte más espacio, no toca la portada, la venta reciente ni lo que está a la venta.
    expect(await archivos(0)).toEqual([...deVuelta, ...deUltima, fotos[2], fotos[1]])

    expect(await p.comoApi('select app.olvidar_fotos($1::jsonb)::text', [JSON.stringify(await sobrantes(0))])).toEqual({ fotos: 3, vueltas: 1, carros: 1 })
    const v = await p.pedir(D, 'vehiculo', { id: viejo })
    expect([v.fotos, v.vuelta]).toEqual([[{ id: fotos[0], noche: null }], null])
    expect(v.historial[0].texto).toBe('Se quitaron 3 fotos para liberar espacio. Quedó la portada')
    expect((await p.pedir(D, 'ajustes')).espacio.bytes).toBe(bytes - 7_500_000)
  })
})

describe('la copia de seguridad', () => {
  it('se restaura completa en una base nueva, y no lleva las claves', async () => {
    const copia = await p.comoApi('select app.copia()::text')
    expect(JSON.stringify(copia)).not.toContain('$2a$')
    const nueva = await baseDePrueba()
    await restaurar(nueva.base, copia)
    const otra = await nueva.comoApi('select app.copia()::text')
    expect({ ...otra, fecha: 0 }).toEqual({ ...copia, fecha: 0 })
    // Sigue numerando donde iba.
    await nueva.base.consultar(`insert into app.usuarios (nombre, correo, clave, rol) values ('Nuevo', 'n@prueba.com', crypt('clave-nueva', gen_salt('bf', 4)), 'dueno')`)
    await nueva.pedir('N', 'entrar', { correo: 'n@prueba.com', clave: 'clave-nueva' })
    const r = await nueva.pedir('N', 'resumen', { rango: 'mes' })
    expect(r.actual).toEqual((await p.pedir(D, 'resumen', { rango: 'mes' })).actual)
    await expect(restaurar(nueva.base, copia)).rejects.toThrow(/ya tiene datos/)
    await nueva.base.cerrar()
  })

  it('una copia de antes de que existiera una columna también se restaura', async () => {
    const copia = await p.comoApi('select app.copia()::text')
    for (const v of copia.vehiculos) delete v.en_reparacion
    for (const c of copia.configuracion) c.seguidores = 9_449
    const nueva = await baseDePrueba()
    await restaurar(nueva.base, copia)
    const [[carros, enTaller]] = await nueva.base.consultar('select count(*), count(*) filter (where en_reparacion) from app.vehiculos')
    expect([Number(carros), enTaller]).toEqual([copia.vehiculos.length, '0'])
    await nueva.base.cerrar()
  })
})
