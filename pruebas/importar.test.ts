import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { importar, importarClientes, leerCarros, leerClientes, leerCsv } from '../scripts/importar.ts'
import { baseDePrueba, crearEquipo } from './base.ts'

it('la plantilla se importa completa: el que tiene precio queda publicado y el otro en preparación', async () => {
  const { carros, errores } = leerCarros(leerCsv(readFileSync('plantilla-carros.csv')), '2026-12-24')
  expect(errores).toEqual([])
  const p = await baseDePrueba()
  await crearEquipo(p.base)
  await importar(p.base, carros)
  await p.pedir('D', 'entrar', { correo: 'dueno@prueba.com', clave: 'clave-dueno' })
  const { filas } = await p.pedir('D', 'inventario', { fase: 'predio' })
  expect(filas.map((f: Record<string, unknown>) => [f.modelo, f.fase, f.precioCompra, f.precioPedido, f.modalidad])).toEqual([
    ['Frontier', 'preparacion', 95_000, null, 'consignacion'],
    ['Corolla', 'disponible', 82_000, 98_500, 'propio'],
  ])
  expect((await p.pedir('D', 'vehiculo', { id: 'V-00001' })).proveedor).toBeNull()
  await p.base.cerrar()
})

it('entiende lo que la gente escribe y el Excel en español', () => {
  const hoja = 'MARCA;Modelo;AÑO;Tipo;Color;Kilometraje;Fecha de ingreso;Precio de compra;Combustible;Caja\r\nKia;Rio;2019;camioneta;Rojo;45.000 km;5/1/2026;Q 60.500,00;diesel;manual\r\n'
  const { carros, errores } = leerCarros(leerCsv(Buffer.from(hoja, 'latin1')), '2026-12-24')
  expect(errores).toEqual([])
  expect(carros[0]).toMatchObject({ carroceria: 'SUV', combustible: 'Diésel', transmision: 'Mecánica', kilometraje: 45_000, ingreso: '2026-01-05', compra: 60_500 })
})

it('dice qué fila corregir', () => {
  const hoja = 'marca,modelo,año,tipo,color,kilometraje,fecha de ingreso,precio de compra\nKia,Rio,19,Sedán,Rojo,1,31/02/2026,\n,Rio,2019,Lancha,Rojo,1,1/2/2027,5'
  expect(leerCarros(leerCsv(Buffer.from(hoja)), '2026-12-24').errores).toEqual([
    'Fila 2: el año «19» no es válido.',
    'Fila 2: la fecha «31/02/2026» no se entiende. Usa día/mes/año.',
    'Fila 2: falta el precio de compra.',
    'Fila 3: la fecha de ingreso es futura.',
    'Fila 3: falta la marca.',
    'Fila 3: el tipo «Lancha» no es SUV, Pickup, Sedán, Hatchback, Microbús.',
  ])
  expect(leerCarros([['marca']]).errores[0]).toMatch(/Faltan columnas: modelo/)
})

it('importa clientes con las mismas reglas del panel', async () => {
  const { clientes, errores } = leerClientes(leerCsv(readFileSync('plantilla-clientes.csv')))
  expect(errores).toEqual([])
  const p = await baseDePrueba()
  await importarClientes(p.base, clientes)
  const [[cuantos]] = await p.base.consultar('select count(*) from app.clientes')
  expect(Number(cuantos)).toBe(clientes.length)
  await expect(importarClientes(p.base, clientes)).rejects.toMatchObject({ code: '23505' })
  await p.base.cerrar()

  const hoja = 'Tipo,Nombres,Apellidos,Documento,NIT,Teléfono\n,Ana,López,123,,55123456\nEmpresa,Una S. A.,,,CF,22223333'
  expect(leerClientes(leerCsv(Buffer.from(hoja))).errores).toEqual(['Fila 2: El DPI tiene 13 dígitos.', 'Fila 3: Escribe el NIT.'])
})
