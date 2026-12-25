import { describe, expect, it } from 'vitest'
import { fmtNit, validarCliente, validarDpi, validarNit, validarTelefonoCliente, validarVin, verificadorCui, verificadorNit } from '../src/panel/lib/validar.ts'
import { calcularCuota } from '../src/catalogo/lib/cuotas.ts'
import { enlaceWhatsapp, idDeRuta, mensajeDe, rutaDe } from '../src/catalogo/lib/enlaces.ts'
import { filtrar, SIN_FILTROS, topeDePrecio } from '../src/catalogo/lib/filtros.ts'
import type { Carro } from '../src/catalogo/tipos.ts'
import { preparar } from '../servidor/validar.ts'

const dpi = `12345678${verificadorCui('12345678')}0101`
const base = { tipoDoc: 'dpi' as const, nombres: 'Ana', apellidos: 'López', documento: dpi, nit: 'cf', telefono: '5512-3456', correo: '', direccion: '' }

describe('documentos', () => {
  it('revisa el dígito verificador del DPI y del NIT', () => {
    expect(validarDpi(dpi).ok).toBe(true)
    expect(validarDpi(dpi.replace(/^1/, '2')).ok).toBe(false)
    const nit = `1234567${verificadorNit('1234567')}`
    expect(validarNit(nit)).toEqual({ ok: true, valor: nit })
    expect(validarNit('12345670').ok || validarNit('12345671').ok).toBe(verificadorNit('1234567') === '0' || verificadorNit('1234567') === '1')
    expect(validarNit(dpi).ok).toBe(true)
    expect(fmtNit(nit)).toBe(`1234567-${nit.at(-1)}`)
  })

  it('pide lo que toca según el tipo de cliente', () => {
    expect(validarCliente(base)).toMatchObject({ errores: {}, datos: { nit: 'CF', telefono: '55123456' } })
    expect(Object.keys(validarCliente({ ...base, tipoDoc: 'empresa', apellidos: '', documento: '' }).errores)).toEqual(['nit'])
    expect(Object.keys(validarCliente({ ...base, tipoDoc: 'pasaporte', documento: 'A-123 4567' }).errores)).toEqual([])
  })

  it('acepta teléfonos de otro país solo con su código', () => {
    expect(validarTelefonoCliente('+503 7123 4567')).toEqual({ ok: true, valor: '+50371234567' })
    expect(validarTelefonoCliente('+502 5512 3456')).toEqual({ ok: true, valor: '55123456' })
    expect(validarTelefonoCliente('7123456').ok).toBe(false)
  })

  it('un VIN no lleva I, O ni Q', () => {
    expect(validarVin('jtdbr32e720012345')).toEqual({ ok: true, valor: 'JTDBR32E720012345' })
    expect(validarVin('JTDBR32E72OO12345').ok).toBe(false)
  })
})

describe('el servidor', () => {
  it('no confía en el navegador: vuelve a revisar', () => {
    expect(() => preparar('guardar_cliente', { ...base, documento: '123' })).toThrow('Revisa los datos marcados.')
    expect(() => preparar('registrar_compra', { marca: 'Kia', modelo: 'Rio', ficha: { color: 'Rojo', vin: 'corto' } })).toThrow(/17 caracteres/)
    expect(preparar('guardar_ajustes', { nombre: 'Predio', whatsapp: '5512 3456', tasa: 0.16 })).toMatchObject({ whatsapp: '50255123456', tema: 'noche' })
  })
})

describe('el catálogo', () => {
  const carro = (extra: Partial<Carro>): Carro => ({
    id: 'v-00001', marca: 'Toyota', modelo: 'Hilux', anio: 2019, precio: 189_900, km: 84_000, tipo: 'Pickup', caja: 'Mecánica', combustible: 'Diésel',
    motor: '2.8', color: 'Blanco', descripcion: '', vendido: false, desde: '2026-12-01', fotos: [], ...extra,
  })
  const carros = [
    carro({}),
    carro({ id: 'v-00002', marca: 'Kia', modelo: 'Rio', tipo: 'Hatchback', caja: 'Automática', combustible: 'Gasolina', precio: 61_500, desde: '2026-12-20' }),
    carro({ id: 'v-00003', marca: 'Mazda', modelo: 'CX-5', tipo: 'SUV', combustible: 'Gasolina', precio: 40_000, vendido: true, desde: '2026-12-22' }),
  ]
  const ids = (f: Partial<typeof SIN_FILTROS>) => filtrar(carros, { ...SIN_FILTROS, ...f }).map((c) => c.id)

  it('busca sin importar acentos y deja los vendidos al final', () => {
    expect(ids({})).toEqual(['v-00002', 'v-00001', 'v-00003'])
    expect(ids({ orden: 'precio-asc' })).toEqual(['v-00002', 'v-00001', 'v-00003'])
    expect(ids({ texto: 'hilux DIESEL' })).toEqual(['v-00001'])
    expect(ids({ texto: 'camioneta' })).toEqual(['v-00003'])
    expect(ids({ caja: 'Automática', precioMaximo: 60_000 })).toEqual([])
    expect(topeDePrecio(carros)).toBe(190_000)
  })

  it('calcula la cuota nivelada', () => {
    // Q100,000 al 12 % anual en 12 meses son Q8,884.88 al mes.
    expect(calcularCuota({ precio: 125_000, enganche: 0.2, meses: 12, tasa: 0.12 })).toEqual({ enganche: 25_000, saldo: 100_000, cuota: 8_885 })
    expect(calcularCuota({ precio: 60_000, enganche: 0, meses: 24, tasa: 0 }).cuota).toBe(2_500)
  })

  it('cada carro tiene su enlace, y el mensaje de WhatsApp lo lleva', () => {
    expect(idDeRuta(rutaDe('v-00012'))).toBe('v-00012')
    expect(idDeRuta('/')).toBeNull()
    const enlace = enlaceWhatsapp('50255123456', mensajeDe(carros[0], 'https://predio.com'))
    expect(decodeURIComponent(enlace)).toBe('https://wa.me/50255123456?text=Hola, me interesa el Toyota Hilux 2019 de Q189,900. ¿Sigue disponible? https://predio.com/carro/v-00001')
  })
})
