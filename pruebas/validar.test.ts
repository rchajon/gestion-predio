import { describe, expect, it } from 'vitest'
import { fmtNit, leerNumero, validarCliente, validarDpi, validarMapa, validarNit, validarRed, validarTelefonoCliente, validarVideo, validarVin, verificadorCui, verificadorNit, type Red } from '../src/panel/lib/validar.ts'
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
    expect(preparar('guardar_ajustes', { nombre: 'Predio', whatsapp: '5512 3456', whatsappCompra: '', tiktok: 'https://www.tiktok.com/@autoventas.gt?lang=es' })).toMatchObject({
      whatsapp: '50255123456', whatsappCompra: '', tiktok: 'autoventas.gt',
    })
    expect(() => preparar('guardar_ajustes', { nombre: 'Predio', whatsappOtro: '123' })).toThrow()
    expect(preparar('guardar_ajustes', { nombre: 'Predio', facebook: '@predio', verPlaca: 'sí' })).toMatchObject({ facebook: 'https://www.facebook.com/predio', instagram: '', verPlaca: false })
    expect(() => preparar('guardar_ajustes', { nombre: 'Predio', mapa: 'https://otra.com' })).toThrow(/Google Maps/)
  })

  it('un número de la ficha es un número o queda sin dato', () => {
    const con = (extra: object) => preparar('registrar_compra', { marca: 'Kia', modelo: 'Rio', ficha: { color: 'Rojo', ...extra } }).ficha
    expect(con({ puertas: 4, cilindros: '', asientos: null })).toMatchObject({ puertas: 4, cilindros: null, asientos: null })
    expect(() => con({ puertas: 40 })).toThrow('Revisa el número de puertas.')
    expect([leerNumero('asientos', '5'), leerNumero('asientos', 'cinco'), leerNumero('asientos', '0')]).toEqual([5, undefined, undefined])
  })
})

describe('las redes del predio', () => {
  it('aceptan el enlace de la aplicación o solo el nombre, y se guardan limpias', () => {
    const casos: [Red, string, string][] = [
      ['facebook', 'https://m.facebook.com/PredioElSol/?mibextid=wwXIfr', 'https://www.facebook.com/PredioElSol'],
      ['facebook', 'https://www.facebook.com/profile.php?id=100064&ref=x', 'https://www.facebook.com/profile.php?id=100064'],
      ['facebook', 'https://www.facebook.com/share/1ABcd/', 'https://www.facebook.com/share/1ABcd'],
      ['instagram', '@predio.elsol', 'https://www.instagram.com/predio.elsol'],
      ['instagram', 'https://www.instagram.com/predio.elsol?igsh=abc', 'https://www.instagram.com/predio.elsol'],
      ['youtube', '@PredioElSol', 'https://www.youtube.com/@PredioElSol'],
      ['youtube', 'https://youtube.com/@PredioElSol/videos', 'https://www.youtube.com/@PredioElSol'],
      ['facebook', '', ''],
    ]
    for (const [red, entrada, valor] of casos) expect(validarRed(red, entrada), entrada).toEqual({ ok: true, valor })
  })

  it('no aceptan otra página ni el enlace de una sola publicación', () => {
    const casos: [Red, string][] = [
      ['facebook', 'https://facebook.com.otra.com/x'], ['facebook', 'https://www.facebook.com/reel/123'], ['facebook', 'https://www.facebook.com/profile.php'], ['facebook', 'javascript:alert(1)'],
      ['instagram', 'https://www.instagram.com/p/Cxyz/'], ['instagram', 'https://www.tiktok.com/@predio'], ['youtube', 'https://www.youtube.com/watch?v=1'], ['youtube', 'https://youtu.be/abc'],
    ]
    for (const [red, entrada] of casos) expect(validarRed(red, entrada).ok, entrada).toBe(false)
  })

  it('el punto en el mapa es de Google Maps o de Waze', () => {
    for (const bueno of ['https://maps.app.goo.gl/abcDEF123', 'https://www.google.com.gt/maps/place/x', 'https://waze.com/ul/h9fx']) expect(validarMapa(bueno), bueno).toEqual({ ok: true, valor: bueno })
    for (const malo of ['https://www.google.com/search?q=1', 'https://goo.gl/abc', 'https://maps.otra.com/x']) expect(validarMapa(malo).ok, malo).toBe(false)
  })
})

describe('el enlace de TikTok', () => {
  it('se guarda limpio, y no acepta otra página', () => {
    expect(validarVideo('https://www.tiktok.com/@predio/video/77218?is_from_webapp=1&sender_device=pc')).toEqual({ ok: true, valor: 'https://www.tiktok.com/@predio/video/77218' })
    expect(validarVideo('vm.tiktok.com/ZMabc123/')).toEqual({ ok: true, valor: 'https://vm.tiktok.com/ZMabc123' })
    expect(validarVideo('')).toEqual({ ok: true, valor: '' })
    for (const malo of ['https://tiktok.com.otra.com/video/1', 'https://youtube.com/watch?v=1', 'javascript:alert(1)', 'tiktok.com']) expect(validarVideo(malo).ok, malo).toBe(false)
  })
})
