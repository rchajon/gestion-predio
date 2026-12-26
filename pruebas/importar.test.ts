import { readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { preparar } from '../servidor/validar.ts'
import { FILAS_POR_ENVIO, leerCarros, leerClientes, leerCsv, leerHoja, tipoDeHoja } from '../src/panel/lib/hojas.ts'
import { baseDePrueba, crearEquipo, rechazo } from './base.ts'

const HOY = '2026-12-24'
const csv = (texto: string) => leerCsv(new TextEncoder().encode(texto))
const plantilla = (nombre: string) => leerCsv(readFileSync(`plantilla-${nombre}.csv`))

/** Arma un .xlsx mínimo, comprimido como lo hace Excel. */
function libro(archivos: Record<string, string>) {
  const partes: Buffer[] = []
  const indice: Buffer[] = []
  let inicio = 0
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const datos = deflateRawSync(contenido)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt16LE(nombre.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(datos.length, 20)
    central.writeUInt32LE(contenido.length, 24)
    central.writeUInt16LE(nombre.length, 28)
    central.writeUInt32LE(inicio, 42)
    partes.push(local, Buffer.from(nombre), datos)
    indice.push(central, Buffer.from(nombre))
    inicio += 30 + nombre.length + datos.length
  }
  const fin = Buffer.alloc(22)
  fin.writeUInt32LE(0x06054b50, 0)
  fin.writeUInt16LE(Object.keys(archivos).length, 10)
  fin.writeUInt32LE(inicio, 16)
  return new Uint8Array(Buffer.concat([...partes, ...indice, fin]))
}
const RUTAS = '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>'

describe('leer la hoja', () => {
  it('abre un .xlsx: textos compartidos, fechas como número, celdas saltadas y la primera hoja visible', async () => {
    const hoja = await leerHoja(
      libro({
        'xl/workbook.xml': '<workbook><sheets><sheet name="Notas" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Carros" sheetId="2" r:id="rId2"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': RUTAS,
        'xl/worksheets/sheet1.xml': '<worksheet><sheetData/></worksheet>',
        'xl/sharedStrings.xml': '<sst><si><t>Predio &quot;El Sol&quot;</t></si><si><r><t>Mar</t></r><r><rPr><b/></rPr><t xml:space="preserve">ca </t></r></si><si><t>Kia &amp; Cía</t></si></sst>',
        'xl/worksheets/sheet2.xml':
          '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="3"><c r="A3" t="s"><v>1</v></c><c r="C3" t="inlineStr"><is><t>Ingreso</t></is></c></row>' +
          '<row r="4" ht="15"><c r="A4" s="2" t="s"><v>2</v></c><c r="B4" s="1"/><c r="C4" s="4"><v>46371</v></c><c r="AA4"><f>1+1</f><v>95238.095238095</v></c></row></sheetData></worksheet>',
      }),
    )
    expect(hoja.slice(0, 3)).toEqual([['Predio "El Sol"'], [], ['Marca', '', 'Ingreso']])
    expect([hoja[3][0], hoja[3][2], hoja[3][26]]).toEqual(['Kia & Cía', '46371', '95238.1'])
  })

  it('explica qué hacer con un archivo que no sirve', async () => {
    const falla = (datos: Uint8Array<ArrayBuffer>) => leerHoja(datos).then(() => '', (e: Error) => e.message)
    expect(await falla(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toMatch(/guárdalo como Libro de Excel/)
    expect(await falla(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toMatch(/guárdalo como CSV/)
    expect(await falla(libro({ 'word/document.xml': '<w/>' }))).toMatch(/guárdalo como CSV/)
  })
})

describe('leer carros', () => {
  it('entiende lo que la gente escribe y el Excel en español', () => {
    const hoja = 'MARCA;Modelo;AÑO;Tipo;Color;Kilometraje;Fecha de ingreso;Precio de compra;Combustible;Caja\r\nKia;Rio;2019;camioneta;Rojo;45.000 km;5/1/2026;Q. 60.500,00;diesel;manual\r\n'
    const { carros, errores } = leerCarros(leerCsv(Buffer.from(hoja, 'latin1')), HOY)
    expect(errores).toEqual([])
    expect(carros[0]).toMatchObject({ carroceria: 'SUV', combustible: 'Diésel', transmision: 'Mecánica', kilometraje: 45_000, ingreso: '2026-01-05', compra: 60_500, venta: null })
  })

  it('acepta los títulos de cada predio, aunque arriba esté su nombre, y «línea y modelo» como en la tarjeta de circulación', () => {
    const { carros, errores } = leerCarros(csv('Predio El Sol,,,,,,,,\n,,,,,,,,\nNo.,Marca,Línea,Modelo,Clase,Color,Kms,Fecha,Costo,Precio\n1,Toyota,Hilux,2019,Pick Up,Gris,80000,46371,150000,189000\n2,Kia,Rio,2020,Sedan,Rojo,10,3-dic-26,50000,'), HOY)
    expect(errores).toEqual([])
    expect(carros.map((c) => [c.modelo, c.anio, c.carroceria, c.ingreso, c.compra, c.venta])).toEqual([
      ['Hilux', 2019, 'Pickup', '2026-12-15', 150_000, 189_000],
      ['Rio', 2020, 'Sedán', '2026-12-03', 50_000, null],
    ])
  })

  it('el kilometraje puede faltar, pero si está tiene que ser un número', () => {
    const sin = leerCarros(csv('marca,modelo,año,tipo,color,fecha de ingreso,precio de compra\nKia,Rio,2019,Sedán,Rojo,1/2/2026,5'), HOY)
    expect([sin.errores, sin.carros[0].kilometraje]).toEqual([[], null])
    const con = (km: string) => leerCarros(csv(`marca,modelo,año,tipo,color,kilometraje,fecha de ingreso,precio de compra\nKia,Rio,2019,Sedán,Rojo,${km},1/2/2026,5`), HOY)
    expect([con('').carros[0].kilometraje, con('45000').carros[0].kilometraje, con('no sé').errores]).toEqual([null, 45_000, ['Fila 2: revisa el kilometraje.']])
  })

  it('dice qué fila corregir, contando también las vacías', () => {
    const titulos = 'marca,modelo,año,tipo,color,kilometraje,fecha de ingreso,precio de compra,placa'
    const hoja = `${titulos}\nKia,Rio,19,Sedán,Rojo,1,31/02/2026,,P 123ABC\n,,,,,,,,\n,Rio,2019,Lancha,Rojo,1,1/2/2027,5,p-123abc\nKia,Rio,2019,Sedán,Rojo,1,1/2/2026,5,S/P\nKia,Rio,2019,Sedán,Rojo,1,1/2/2026,5,S/P`
    expect(leerCarros(csv(hoja), HOY).errores).toEqual([
      'Fila 2: el año «19» no es válido.',
      'Fila 2: la fecha «31/02/2026» no se entiende. Usa día/mes/año.',
      'Fila 2: falta el precio de compra.',
      'Fila 4: la placa está repetida (fila 2).',
      'Fila 4: la fecha de ingreso es futura.',
      'Fila 4: falta la marca.',
      'Fila 4: el tipo «Lancha» no es SUV, Pickup, Sedán, Hatchback, Deportivo, Microbús.',
    ])
    expect(leerCarros([['marca']]).errores[0]).toMatch(/Faltan columnas: modelo/)
  })
})

describe('guardar la lista', () => {
  let p: Awaited<ReturnType<typeof baseDePrueba>>
  const subir = (tipo: string, hoja: string[][], sesion = 'D') => p.pedir(sesion, 'importar', preparar('importar', { tipo, hoja }))
  beforeAll(async () => {
    p = await baseDePrueba()
    await crearEquipo(p.base)
    await p.pedir('D', 'entrar', { correo: 'dueno@prueba.com', clave: 'clave-dueno' })
    await p.pedir('V', 'entrar', { correo: 'ventas@prueba.com', clave: 'clave-ventas' })
  })
  afterAll(() => p.base.cerrar())

  it('la plantilla entra completa: el carro que tiene precio queda publicado y el otro en preparación', async () => {
    expect(tipoDeHoja(plantilla('carros'))).toBe('carros')
    expect(await rechazo(subir('carros', plantilla('carros'), 'V'))).toBe('PA403')
    expect(await subir('carros', plantilla('carros'))).toEqual({ nuevos: 2 })
    const { filas } = await p.pedir('D', 'inventario', { fase: 'predio' })
    expect(filas.map((f: Record<string, unknown>) => [f.modelo, f.fase, f.precioCompra, f.precioPedido, f.modalidad])).toEqual([
      ['Frontier', 'preparacion', 95_000, null, 'consignacion'],
      ['Corolla', 'disponible', 82_000, 98_500, 'propio'],
    ])
    const { proveedor, historial } = await p.pedir('D', 'vehiculo', { id: 'V-00001' })
    expect([proveedor, historial[0].autor, historial[0].texto]).toEqual([null, 'Dueño', 'Se importó de la lista anterior del predio'])
  })

  it('no repite un carro que sigue en el predio, y si uno está repetido no entra ninguno', async () => {
    const titulos = ['Marca', 'Modelo', 'Año', 'Tipo', 'Color', 'Km', 'Fecha', 'Costo', 'Placa']
    const nuevo = ['Kia', 'Rio', '2020', 'Sedán', 'Rojo', '10', '1/12/2026', '50000', 'P 999ZZZ']
    const repetido = ['Toyota', 'Corolla', '2018', 'Sedán', 'Blanco', '84000', '15/11/2026', '82000', 'p-123abc']
    await expect(subir('carros', [titulos, nuevo, repetido])).rejects.toMatchObject({ code: 'PA409', message: 'Ya están en el sistema: P-123ABC. Quítalos de la hoja y vuelve a subirla.' })
    expect((await p.pedir('D', 'inventario', { fase: 'todos' })).total).toBe(2)
  })

  it('los clientes cumplen las mismas reglas del panel, y subirlos otra vez no los duplica', async () => {
    expect(tipoDeHoja(plantilla('clientes'))).toBe('clientes')
    expect(await subir('clientes', plantilla('clientes'))).toEqual({ nuevos: 3, repetidos: 0 })
    expect(await subir('clientes', plantilla('clientes'))).toEqual({ nuevos: 0, repetidos: 3 })
    const malos = 'Tipo,Nombres,Apellidos,Documento,NIT,Teléfono\n,Ana,López,123,,55123456\nEmpresa,Una S. A.,,,CF,22223333'
    expect(leerClientes(csv(malos)).errores).toEqual(['Fila 2: El DPI tiene 13 dígitos.', 'Fila 3: Escribe el NIT.'])
  })

  it('el servidor no confía en lo que mande el navegador', () => {
    expect(() => preparar('importar', { tipo: 'carros', hoja: 'hola' })).toThrow('La petición no se entiende.')
    expect(() => preparar('importar', { tipo: 'carros', hoja: [['Marca'], ['Kia']] })).toThrow(/Faltan columnas/)
    expect(() => preparar('importar', { tipo: 'clientes', hoja: Array.from({ length: FILAS_POR_ENVIO + 2 }, () => ['x']) })).toThrow(/demasiadas filas/)
  })
})
