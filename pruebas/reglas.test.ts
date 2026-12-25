import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { restaurar } from '../scripts/restaurar.ts'
import { baseDePrueba, crearEquipo, DIA, hace, rechazo } from './base.ts'

let p: Awaited<ReturnType<typeof baseDePrueba>>
let cliente: string
const D = 'sesion-dueno'
const V = 'sesion-vendedora'

const ficha = { color: 'Blanco', combustible: 'Gasolina', transmision: 'Mecánica', motor: '1.8', kilometraje: 80_000, vin: '', numeroMotor: '', descripcion: '' }
const carro = { marca: 'Toyota', modelo: 'Corolla', anio: 2018, carroceria: 'Sedán', placa: 'p 123abc', modalidad: 'propio', ficha }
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
    for (const o of ['resumen', 'reporte_mes', 'meses_reporte', 'reporte_inventario', 'ajustes', 'guardar_ajustes', 'guardar_usuario', 'registrar_compra', 'actualizar_ficha', 'a_la_venta', 'a_preparacion', 'corregir_venta', 'anular_venta', 'agregar_gasto', 'anular_gasto', 'asignar_cliente'])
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

describe('el catálogo público', () => {
  it('solo muestra lo que está a la venta y nunca datos internos', async () => {
    const id = await comprar({ ficha: { ...ficha, vin: 'JTDBR32E720012345' } })
    expect(await publicado(id)).toBeUndefined()
    await p.pedir(D, 'a_la_venta', { id, fecha: hace(1), precioPedido: 99_900 })
    const c = await publicado(id)
    expect(c).toMatchObject({ precio: 99_900, vendido: false, caja: 'Mecánica', tipo: 'Sedán' })
    expect(Object.keys(c).sort()).toEqual(['anio', 'caja', 'color', 'combustible', 'descripcion', 'desde', 'fotos', 'id', 'km', 'marca', 'modelo', 'motor', 'precio', 'tipo', 'vendido'])
    await p.pedir(D, 'a_la_venta', { id, precioPedido: 95_000 })
    expect((await publicado(id)).precio).toBe(95_000)
    await p.pedir(D, 'a_preparacion', { id })
    expect(await publicado(id)).toBeUndefined()
  })
})

describe('los clientes', () => {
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
    await expect(comprar(con)).rejects.toMatchObject({ code: 'PA409', message: expect.stringContaining('Toyota Corolla 2018') })
  })
})

describe('la demostración', () => {
  it('una visita ve lo mismo que el dueño y no puede guardar nada', async () => {
    await p.base.consultar(`insert into app.usuarios (nombre, correo, clave, rol, visita) values ('Visita', 'visita@prueba.com', crypt('clave-visita', gen_salt('bf', 4)), 'dueno', true)`)
    await p.pedir('S', 'entrar', { correo: 'visita@prueba.com', clave: 'clave-visita' })
    expect((await p.pedir('S', 'resumen', { rango: 'mes' })).actual).toEqual((await p.pedir(D, 'resumen', { rango: 'mes' })).actual)
    const id = await comprar()
    const foto = '00000000-0000-4000-8000-000000000009'
    const intentos: [string, object][] = [
      ['registrar_compra', { ...carro, fechaCompra: hace(1), precioCompra: 1, proveedorId: cliente }],
      ['registrar_venta', { id, ...venta() }],
      ['agregar_gasto', { id, fecha: hace(0), tipo: 'otro', descripcion: '', monto: 1 }],
      ['agregar_nota', { id, texto: 'hola' }],
      ['agregar_foto', { id, foto }],
      ['guardar_cliente', persona({ nombres: 'Nadie', documento: '2000000000101' })],
      ['guardar_ajustes', { nombre: 'Otro nombre', tasa: 0.1 }],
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
})
