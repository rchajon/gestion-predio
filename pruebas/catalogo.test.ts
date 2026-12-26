import { describe, expect, it } from 'vitest'
import { CARROS } from '../scripts/vegas.ts'
import { accesorios, advertencia, alcanzaPara, claves, comoEsta, elegirDestacados, enCorto, enEscalera, ESTADOS, especificaciones, etiquetas, momentos, nombre, type Estado } from '../src/catalogo/lib/carro.ts'
import { coincide, cuantosFiltros, enOrden, escala, pasa, SIN_FILTROS, type Filtros } from '../src/catalogo/lib/filtros.ts'
import { html } from '../src/catalogo/lib/html.ts'
import { aQuien, enlaceWhatsapp, fmtTelefono, paraComprar, paraPreguntar, paraVender } from '../src/catalogo/lib/mensajes.ts'
import { idDeRuta, rutaDe } from '../src/catalogo/lib/rutas.ts'
import type { Carro, Predio } from '../src/catalogo/tipos.ts'
import { juntar, separar } from '../src/par.ts'
import { desempaquetar, empaquetar, esPaquete, ordenDeCuadros } from '../src/vuelta.ts'

const bien = { bien: true, detalle: '' }
const mal = (detalle: string) => ({ bien: false, detalle })
const carro = (extra: Partial<Carro> = {}): Carro => ({
  id: 'v-00001', marca: 'Toyota', modelo: 'Tacoma', version: 'TRD', anio: 2023, precio: 185_000, km: null, tipo: 'Pickup', caja: 'Automática', cuatroPorCuatro: true, combustible: 'Gasolina', motor: '3.5',
  color: 'Negro', puertas: null, asientos: null, cilindros: null, uso: '', equipo: [], descripcion: 'Recién ingresada. Tiene un golpe atrás.', revision: {}, inactivo: false, soloEfectivo: false,
  tiktok: '', destacado: false, vendido: false, desde: '2026-12-01', vuelta: null, fotos: [], ...extra,
})
const cumple = (estado: Estado, c: Carro) => ESTADOS.find((e) => e.valor === estado)!.cumple(c)

describe('cómo se dice un carro', () => {
  it('habla en masculino o femenino según el tipo', () => {
    expect(nombre(carro())).toBe('Toyota Tacoma TRD 2023')
    expect(nombre(carro({ version: '' }))).toBe('Toyota Tacoma 2023')
    expect(enCorto(carro())).toBe('Automática 4x4, motor 3.5')
    expect(enCorto(carro({ tipo: 'Sedán', caja: 'Mecánica', cuatroPorCuatro: false, combustible: 'Diésel' }))).toBe('Mecánico, motor 3.5, diésel')
    expect(advertencia(carro({ inactivo: true, tipo: 'SUV' }))).toBe('Inactiva')
  })

  it('advierte lo que hay que saber, y no dice «a toda prueba» de un carro sin revisar', () => {
    const golpeado = carro({ revision: { motor: bien, carroceria: mal('Golpe atrás'), caja: mal('Empieza a fallar') } })
    expect(advertencia(golpeado)).toBe('Caja: empieza a fallar. Golpe atrás')
    expect([cumple('bueno', carro()), cumple('bueno', golpeado), cumple('detalle', golpeado)]).toEqual([false, false, true])
    expect(cumple('bueno', carro({ revision: { motor: bien } }))).toBe(true)
    expect(cumple('bueno', carro({ revision: { motor: bien }, inactivo: true }))).toBe(false)
    const dice = (c: Carro) => etiquetas(c).map((e) => e.texto)
    expect(dice(carro({ revision: { motor: bien } }))).toEqual(['A toda prueba'])
    expect(dice({ ...golpeado, inactivo: true, soloEfectivo: true })).toEqual(['Con detalle', 'Inactiva', 'Solo efectivo'])
    expect(dice({ ...golpeado, vendido: true })).toEqual([])
  })

  it('en la ficha, lo que no se ha revisado se dice', () => {
    const filas = Object.fromEntries(comoEsta(carro({ revision: { motor: bien, carroceria: mal('Golpe atrás') }, inactivo: true, soloEfectivo: true })).map((f) => [f.titulo, [f.valor, f.tono]]))
    expect(filas).toEqual({
      Motor: ['A toda prueba', 'bien'],
      Caja: ['Pregunta al escribirnos', 'falta'],
      Carrocería: ['Golpe atrás', 'ojo'],
      'Aire acondicionado': ['Pregunta al escribirnos', 'falta'],
      'Bolsas de aire': ['Pregunta al escribirnos', 'falta'],
      Papeles: ['Inactiva en la SAT', 'ojo'],
      Pago: ['Solo efectivo', 'ojo'],
      Traspaso: ['Obligatorio', undefined],
    })
  })

  it('las especificaciones solo traen lo que se sabe', () => {
    const titulos = (c: Carro) => especificaciones(c).map((f) => f.titulo)
    expect(titulos(carro({ version: '' }))).toEqual(['Marca', 'Línea', 'Año', 'Tipo', 'Color', 'Motor', 'Caja', 'Tracción', 'Combustible', 'Código'])
    const completo = carro({ km: 84_000, cilindros: 6, puertas: 4, asientos: 5, uso: 'Particular', placa: 'P 123ABC', vin: 'JTDBR32E720012345' })
    expect(titulos(completo)).toEqual(['Marca', 'Línea', 'Versión', 'Año', 'Tipo', 'Color', 'Motor', 'Cilindros', 'Caja', 'Tracción', 'Combustible', 'Kilometraje', 'Puertas', 'Asientos', 'Uso', 'Placa', 'VIN', 'Código'])
    expect(especificaciones(completo).find((f) => f.titulo === 'Kilometraje')?.valor).toBe('84,000 km')
    expect(claves(completo).map((d) => d.valor)).toEqual(['2023', '84,000 km', '3.5', 'Automática 4x4'])
    expect(claves(carro()).map((d) => d.valor)).toEqual(['2023', '3.5', 'Automática 4x4', 'Gasolina'])
  })

  it('no anuncia un aire que no enfría', () => {
    expect(accesorios(carro({ revision: { aire: bien, bolsas: mal('Reventadas') }, equipo: ['Neblineras', 'Aire acondicionado'] }))).toEqual(['Aire acondicionado', 'Neblineras'])
    expect(accesorios(carro({ revision: { aire: mal('No enfría') } }))).toEqual([])
  })

  it('la vuelta cuenta el carro en cuatro momentos', () => {
    const panamera = carro({ marca: 'Porsche', modelo: 'Panamera', version: 'S', anio: 2016, tipo: 'Deportivo', cuatroPorCuatro: false, combustible: 'Híbrido', motor: '3.0 supercargado', precio: 279_000, revision: { motor: bien, carroceria: bien, aire: bien, bolsas: bien } })
    expect(momentos(panamera)).toEqual([
      { titulo: 'Porsche Panamera S', texto: '2016' },
      { titulo: '3.0 supercargado', texto: 'Híbrido y automático.' },
      { titulo: 'A toda prueba', texto: 'Sin picaduras, con aire y con sus bolsas intactas.' },
      { titulo: 'Q279,000', texto: '' },
    ])
    expect(momentos(carro({ revision: { carroceria: mal('Golpe atrás') } }))[2]).toEqual({ titulo: 'Lo que hay que saber', texto: 'Golpe atrás.' })
  })
})

describe('la lista', () => {
  const muestra = CARROS.map((c, i): Carro => ({ ...c, id: `v-${i}`, tipo: c.carroceria, caja: c.transmision, km: null, uso: '', desde: '2026-12-25', vuelta: null, fotos: [] }))
  const quedan = (f: Partial<Filtros>) => muestra.filter((c) => pasa(c, { ...SIN_FILTROS, ...f })).map((c) => c.modelo)

  it('al filtrar por precio cuenta los mismos carros que «¿Con cuánto cuentas?», sin los vendidos', () => {
    expect(quedan({ marca: 'Mazda' })).toEqual(['3', 'Protegé'])
    const alcanza = quedan({ precioHasta: 39_000 })
    expect(alcanza).not.toContain('Protegé')
    expect(alcanzaPara(muestra, 39_000)).toBe(`te alcanza para ${alcanza.length} de los 11 carros`)
  })

  it('encuentra un carro como la gente lo escribe', () => {
    const busca = (texto: string) => muestra.filter((c) => coincide(c, texto)).map((c) => c.modelo)
    expect(busca('crv')).toEqual(['CR-V'])
    expect(busca('protege')).toEqual(['Protegé'])
    expect(busca('  toyota   2009 ')).toEqual(['Corolla'])
    expect(busca('hibrido')).toEqual(['Panamera'])
    expect(busca('mecanico')).toEqual(['Accent'])
    expect(busca('toyota rojo')).toEqual([])
  })

  it('los filtros se suman, y un rango cuenta como uno', () => {
    expect(quedan({})).toHaveLength(muestra.length)
    expect(quedan({ marca: 'Toyota' })).toEqual(['Tacoma', 'Corolla', 'Yaris'])
    expect(quedan({ marca: 'Toyota', tipo: 'Pickup' })).toEqual(['Tacoma'])
    expect(quedan({ anioDesde: 2016, anioHasta: 2019 })).toEqual(['Panamera', '3', 'Veloster'])
    expect(quedan({ precioDesde: 39_000, precioHasta: 52_000, texto: 'automatico' })).toEqual(['Mustang', '3', 'Corolla', 'Fit'])
    expect(quedan({ combustible: 'Híbrido', caja: 'Mecánica' })).toEqual([])
    expect(cuantosFiltros(SIN_FILTROS)).toBe(0)
    expect(cuantosFiltros({ ...SIN_FILTROS, estado: 'bueno', anioDesde: 2010, anioHasta: 2016, precioHasta: 40_000 })).toBe(3)
  })

  it('los vendidos van al final en cualquier orden', () => {
    const lista = [carro({ id: 'a', precio: 30, anio: 2010 }), carro({ id: 'b', precio: 5, anio: 2024, vendido: true }), carro({ id: 'c', precio: 10, anio: 2020 })]
    const ids = (o?: Parameters<typeof enOrden>[1]) => enOrden(lista, o).map((c) => c.id).join('')
    expect([ids(), ids('barato'), ids('caro'), ids('nuevo')]).toEqual(['acb', 'cab', 'acb', 'cab'])
  })

  it('cada parada del precio cambia algo', () => {
    const precios = [11_500, 12_500, 17_500, 23_000, 23_500, 25_500, 39_000, 39_500, 39_500, 52_000, 185_000, 279_000]
    const paradas = escala(precios)
    expect([paradas[0], paradas.at(-1)]).toEqual([11_000, 280_000])
    const hasta = paradas.map((t) => precios.filter((p) => p <= t).length)
    expect(hasta).toEqual([...new Set(hasta)])
    expect(escala([])).toEqual([])
    expect(escala([20_500])).toEqual([20_000, 22_000])
  })

  it('dice para cuántos alcanza, sin contar los vendidos', () => {
    const foto = [{ url: '/fotos/a', noche: true }]
    const lista = [carro({ id: 'a', precio: 40, fotos: foto }), carro({ id: 'b', precio: 10, fotos: foto }), carro({ id: 'c', precio: 25 }), carro({ id: 'd', precio: 5, fotos: foto, vendido: true })]
    // En la fila solo van los que tienen foto, pero todos cuentan.
    expect(enEscalera(lista).map((c) => c.id)).toEqual(['b', 'a'])
    expect([alcanzaPara(lista, 10), alcanzaPara(lista, 25), alcanzaPara(lista, 40)]).toEqual(['te alcanza para 1 de los 3 carros', 'te alcanza para 2 de los 3 carros', 'te alcanza para cualquiera de los 3'])
    const muchos = Array.from({ length: 90 }, (_, i) => carro({ id: String(i), precio: 1_000 * (90 - i), fotos: foto }))
    const fila = enEscalera(muchos, 10)
    expect([fila.length, fila[0].precio, fila.at(-1)!.precio]).toEqual([10, 1_000, 90_000])
    expect(new Set(fila).size).toBe(10)
  })

  it('destaca los que marcó el dueño, y si no marcó ninguno, los más caros con foto de anochecer', () => {
    const foto = (noche: boolean) => [{ url: '/fotos/a', noche }]
    const lista = [carro({ id: 'a', precio: 10, fotos: foto(true) }), carro({ id: 'b', precio: 30, fotos: foto(true) }), carro({ id: 'c', precio: 50, fotos: foto(false) }), carro({ id: 'd', precio: 90, fotos: foto(true), vendido: true })]
    expect(elegirDestacados(lista).map((c) => c.id)).toEqual(['b', 'a'])
    expect(elegirDestacados([...lista, carro({ id: 'e', destacado: true, fotos: foto(false) }), carro({ id: 'f', destacado: true })]).map((c) => c.id)).toEqual(['e'])
  })

  it('un texto escrito en el panel no se puede colar como código', () => {
    expect(html`<p title="${'"><script>'}">${'<b>hola</b>'}${false}${null}${[html`<i>${'a&b'}</i>`]}</p>`.texto).toBe('<p title="&quot;&gt;&lt;script&gt;">&lt;b&gt;hola&lt;/b&gt;<i>a&amp;b</i></p>')
  })
})

describe('los mensajes de WhatsApp', () => {
  it('llevan el carro, su código, cómo lo quiere pagar y su enlace', () => {
    const enlace = enlaceWhatsapp('50230801286', paraComprar(carro(), ['Efectivo', 'Mi carro', 'Visacuotas'], `https://vegas.com${rutaDe('v-00001')}`))
    expect(decodeURIComponent(enlace)).toBe(
      'https://wa.me/50230801286?text=Hola, me interesa el Toyota Tacoma TRD 2023 de Q185,000, código V-00001. Quiero pagar con efectivo, mi carro y Visacuotas. ¿Todavía está? https://vegas.com/carro/v-00001',
    )
    expect(paraComprar(carro(), [], '')).toMatch(/¿Todavía está\?$/)
    expect(paraComprar(null, [], '')).toBe('Hola, busco un carro del predio. ¿Cuáles tienen?')
    expect(paraVender('Kia Rio 2012', 'Chocado', 'Q18,000')).toBe('Hola, quiero vender un Kia Rio 2012 que está chocado. Pido Q18,000.')
    expect(paraVender('', 'Camina', '')).toBe('Hola, quiero vender mi carro que camina. ¿Cuánto me dan?')
    expect(paraPreguntar(' Ana ', '¿Abren el domingo?')).toBe('Hola, soy Ana. ¿Abren el domingo?')
    expect(paraPreguntar('', '')).toBe('Hola. Quiero más información.')
    expect(fmtTelefono('50230801286')).toBe('3080-1286')
  })

  it('con datos de muestra nada le llega al predio', () => {
    const predio = (extra: Partial<Predio>) => ({ whatsapp: '50230801286', whatsappPrueba: '', ejemplo: true, ...extra }) as Predio
    expect(aQuien(predio({ ejemplo: false, whatsappPrueba: '50255550000' }), '50230801286')).toBe('50230801286')
    expect(aQuien(predio({ whatsappPrueba: '50255550000' }), '50230801286')).toBe('50255550000')
    // Sin número de prueba, WhatsApp pregunta a quién mandarlo.
    expect(enlaceWhatsapp(aQuien(predio({}), '50230801286'), 'Hola')).toBe('https://wa.me/?text=Hola')
  })

  it('la dirección de un carro se lee igual en mayúsculas, y otra página no es un carro', () => {
    expect(idDeRuta(rutaDe('v-00012'))).toBe('v-00012')
    expect(idDeRuta('/carro/V-00012/')).toBe('v-00012')
    expect([idDeRuta('/'), idDeRuta('/carro/'), idDeRuta('/panel')]).toEqual([null, null, null])
  })
})

describe('la vuelta al carro', () => {
  const cuadros = Array.from({ length: 20 }, (_, i) => new Blob([`cuadro ${i} `.repeat(i + 1)]))
  const paquete = empaquetar(cuadros, { ancho: 1280, alto: 1300, caja: cuadros.map(() => [100, 900]) })

  /** Entrega el archivo en pedazos de otro tamaño, como llega de internet. */
  const enPedazos = (datos: ArrayBuffer, tamano: number) =>
    new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < datos.byteLength; i += tamano) c.enqueue(new Uint8Array(datos.slice(i, i + tamano)))
        c.close()
      },
    })
  async function leer(datos: ArrayBuffer, tamano: number) {
    const salida: [number, string][] = []
    for await (const { cuadro, imagen } of desempaquetar(enPedazos(datos, tamano))) salida.push([cuadro, await imagen.text()])
    return salida
  }

  it('los primeros cuadros en llegar están repartidos por toda la vuelta', () => {
    expect(ordenDeCuadros(20).slice(0, 5)).toEqual([0, 16, 8, 4, 12])
    expect([...ordenDeCuadros(72)].sort((a, b) => a - b)).toEqual(Array.from({ length: 72 }, (_, i) => i))
  })

  it('se lee igual aunque llegue en pedazos, y si se corta entrega lo que sí llegó', async () => {
    const datos = await paquete.arrayBuffer()
    expect(esPaquete(datos)).toBe(true)
    for (const tamano of [1, 7, 4096]) {
      const salida = await leer(datos, tamano)
      expect(salida.length).toBe(20)
      for (const [i, texto] of salida) expect(texto).toBe(`cuadro ${i} `.repeat(i + 1))
    }
    expect((await leer(datos.slice(0, datos.byteLength - 10), 64)).length).toBe(19)
    expect(await leer(new TextEncoder().encode('<html>no es una vuelta</html>').buffer, 8)).toEqual([])
  })

  it('los dos tamaños viajan juntos o no se guardan', async () => {
    const [grande, chico] = separar(await juntar(new Blob(['grande']), new Blob(['chico'])).arrayBuffer())!
    expect([grande, chico].map((b) => new TextDecoder().decode(b))).toEqual(['grande', 'chico'])
    expect(separar(new ArrayBuffer(3))).toBeNull()
    expect(separar(new TextEncoder().encode('nada que ver con esto').buffer)).toBeNull()
  })
})
