/**
 * Historia inventada para la muestra: compras, gastos, ventas y clientes de los últimos 26 meses (misma semilla, mismos datos).
 * Los carros que están a la venta no salen de aquí: son los de vegas.ts. Solo se cargan en una base vacía (ver ejemplo.ts).
 */

import { verificadorCui, verificadorNit } from '../src/panel/lib/validar.ts'
import { COLORES, type Carroceria, type Combustible, type FormaPago, type TipoGasto } from '../src/panel/api/tipos.ts'
import { CARROS, type CarroPublicado } from './vegas.ts'

const DIA = 86_400_000

/** Vendedores del predio. `habilidad` cambia cuánto venden. */
export const VENDEDORES = [
  { nombre: 'Andrea Morales', habilidad: 1.2 },
  { nombre: 'Luis Fernández', habilidad: 0.95 },
  { nombre: 'Carla Méndez', habilidad: 0.8 },
  { nombre: 'Jorge Pineda', habilidad: 1.05 },
  { nombre: 'Sofía Ramírez', habilidad: 0.9 },
  { nombre: 'Diego Castillo', habilidad: 1.0 },
  { nombre: 'Mariela López', habilidad: 0.7 },
]

interface Gasto {
  id: string
  fecha: number
  tipo: TipoGasto
  descripcion: string
  monto: number
}
interface Cliente {
  id: string
  nombres: string
  apellidos: string
  telefono: string
  correo: string
  dpi: string
  nit: string
  direccion: string
  creado: number
}
interface Nota {
  id: string
  fecha: number
  texto: string
}
interface VehiculoBase {
  id: string
  marca: string
  modelo: string
  anio: number
  carroceria: Carroceria
  placa: string
  fechaCompra: number
  precioCompra: number
  fechaDisponible: number | null
  precioPedido: number | null
  venta: { fecha: number; precio: number; vendedor: string; formaPago: FormaPago } | null
  gastos: Gasto[]
}
export interface Vehiculo extends Omit<VehiculoBase, 'venta'> {
  venta: (NonNullable<VehiculoBase['venta']> & { compradorId: string }) | null
  modalidad: 'propio' | 'consignacion'
  ficha: { color: string; combustible: Combustible; kilometraje: number | null; vin: string; numeroMotor: string }
  proveedorId: string
  notas: Nota[]
  /** Solo los carros de verdad: cómo se enseñan en el catálogo */
  publicado?: CarroPublicado
}

/** Perfil por marca: días base para vender y margen objetivo. */
const PERFIL: Record<string, { dias: number; margen: number }> = {
  Toyota: { dias: 12, margen: 0.17 },
  Honda: { dias: 15, margen: 0.16 },
  Mazda: { dias: 18, margen: 0.15 },
  Nissan: { dias: 19, margen: 0.14 },
  Hyundai: { dias: 20, margen: 0.14 },
  Kia: { dias: 22, margen: 0.13 },
  Mitsubishi: { dias: 24, margen: 0.15 },
  Ford: { dias: 32, margen: 0.12 },
  Chevrolet: { dias: 36, margen: 0.1 },
}

/** Lo que vende un predio como este: carros de 6 a 22 años. El precio es el de uno de 6. */
const MODELOS: [marca: string, modelo: string, carroceria: Carroceria, precioBase: number][] = [
  ['Toyota', 'Corolla', 'Sedán', 72_000],
  ['Toyota', 'Yaris', 'Hatchback', 56_000],
  ['Toyota', 'RAV4', 'SUV', 98_000],
  ['Toyota', 'Hilux', 'Pickup', 128_000],
  ['Honda', 'Civic', 'Sedán', 74_000],
  ['Honda', 'CR-V', 'SUV', 92_000],
  ['Honda', 'Fit', 'Hatchback', 58_000],
  ['Mazda', '3', 'Sedán', 66_000],
  ['Mazda', 'Protegé', 'Sedán', 42_000],
  ['Nissan', 'Sentra', 'Sedán', 52_000],
  ['Nissan', 'Frontier', 'Pickup', 105_000],
  ['Hyundai', 'Accent', 'Sedán', 46_000],
  ['Hyundai', 'Tucson', 'SUV', 82_000],
  ['Hyundai', 'Elantra', 'Sedán', 54_000],
  ['Kia', 'Rio', 'Hatchback', 45_000],
  ['Kia', 'Sportage', 'SUV', 80_000],
  ['Mitsubishi', 'Lancer', 'Sedán', 50_000],
  ['Mitsubishi', 'L200', 'Pickup', 110_000],
  ['Ford', 'Focus', 'Sedán', 48_000],
  ['Ford', 'Escape', 'SUV', 70_000],
  ['Chevrolet', 'Aveo', 'Sedán', 38_000],
]

const PAGOS: { nombre: FormaPago; peso: number }[] = [
  { nombre: 'Contado', peso: 0.38 },
  { nombre: 'Financiamiento', peso: 0.44 },
  { nombre: 'Trade-in', peso: 0.18 },
]

const DESCRIPCIONES: Record<TipoGasto, string[]> = {
  mecanica: ['Servicio y cambio de aceite', 'Frenos delanteros', 'Kit de clutch', 'Suspensión', 'Afinado mayor'],
  pintura: ['Pintura de bumper', 'Enderezado de puerta', 'Pulido completo', 'Pintura de capó'],
  llantas: ['Juego de 4 llantas', 'Dos llantas delanteras'],
  limpieza: ['Detallado interior y exterior', 'Lavado de motor y tapicería'],
  tramites: ['Traspaso y placas', 'Solvencia y traspaso'],
  traslado: ['Grúa desde el vendedor', 'Traslado al taller'],
  publicidad: ['Anuncio destacado en Marketplace', 'Pauta en Facebook'],
  comision: ['Comisión del vendedor'],
  otro: ['Gastos varios'],
}

function mulberry32(semilla: number) {
  let a = semilla
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Semilla {
  vehiculos: Vehiculo[]
  clientes: Cliente[]
}

/** Genera unos 26 meses de historia que terminan hoy. */
export function generarSemilla(ahora: number): Semilla {
  // De la historia inventada solo quedan los ya vendidos, y ninguno tan reciente como para salir en el catálogo.
  const historia = generarBase(ahora).filter((v) => v.venta && v.venta.fecha < ahora - 11 * DIA)
  const base = [...historia, ...carrosDeVerdad(ahora)].map((v, i) => ({ ...v, id: `V-${String(i + 1).padStart(5, '0')}` }))
  return completarSemilla(base, ahora)
}

/** Los carros de TikTok con costos inventados. El primero de la lista es el más reciente. */
function carrosDeVerdad(ahora: number): (VehiculoBase & { publicado: CarroPublicado })[] {
  const mediodia = new Date(ahora).setHours(12, 0, 0, 0)
  return CARROS.map((c, i) => {
    const fechaDisponible = mediodia - (i + 1) * DIA
    const fechaCompra = fechaDisponible - (3 + (i % 4)) * DIA
    const gastos = (
      [
        ['tramites', 'Solvencia y traspaso', 450 + i * 25],
        ['mecanica', 'Servicio y cambio de aceite', Math.round((c.precio * 0.012) / 50) * 50 + 300],
      ] as [TipoGasto, string, number][]
    ).map(([tipo, descripcion, monto], n) => ({ id: `G-V${i}${n}`, fecha: fechaCompra + (n + 1) * DIA, tipo, descripcion, monto }))
    return {
      id: '',
      marca: c.marca,
      modelo: c.modelo,
      anio: c.anio,
      carroceria: c.carroceria,
      placa: '',
      fechaCompra,
      precioCompra: Math.round((c.precio * 0.82) / 500) * 500,
      fechaDisponible,
      precioPedido: c.precio,
      venta: c.vendido ? { fecha: mediodia - 3 * DIA, precio: c.precio, vendedor: VENDEDORES[0].nombre, formaPago: 'Contado' as const } : null,
      gastos,
      publicado: c,
    }
  })
}

function generarBase(ahora: number): VehiculoBase[] {
  const rnd = mulberry32(20261114)
  const entre = (min: number, max: number) => min + rnd() * (max - min)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())
  const redondear = (n: number, a: number) => Math.round(n / a) * a
  const elegir = <T>(items: T[], peso: (t: T) => number): T => {
    const total = items.reduce((s, x) => s + peso(x), 0)
    let r = rnd() * total
    for (const x of items) {
      r -= peso(x)
      if (r <= 0) return x
    }
    return items[items.length - 1]
  }
  const letras = 'BCDFGHJKLMNPRSTVWXYZ'
  const placa = () =>
    `P ${100 + Math.floor(rnd() * 900)}${Array.from({ length: 3 }, () => letras[Math.floor(rnd() * letras.length)]).join('')}`

  const hoy = new Date(ahora)
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime()
  const anioActual = hoy.getFullYear()
  const dias = 800
  const inicio = inicioHoy - dias * DIA
  const vehiculos: VehiculoBase[] = []
  let sigGasto = 1

  for (let d = 0; d < dias; d++) {
    const llegadas = rnd() < 0.62 ? 1 : 0
    for (let k = 0; k < llegadas; k++) {
      const [marca, modelo, carroceria, precioBase] = MODELOS[Math.floor(rnd() * MODELOS.length)]
      const perfil = PERFIL[marca]
      const anio = anioActual - 6 - Math.floor(rnd() * 16)
      const edad = anioActual - anio
      const precioCompra = redondear(precioBase * Math.max(0.24, 1 - 0.07 * (edad - 6)) * entre(0.92, 1.08), 500)
      const fechaCompra = inicio + d * DIA + (8 + Math.floor(rnd() * 9)) * 3_600_000
      if (fechaCompra > ahora) continue

      const vendedor = elegir(VENDEDORES, (v) => v.habilidad)
      const diasPrep = 3 + Math.floor(rnd() * 9)

      const gastos: Gasto[] = []
      const gasto = (tipo: TipoGasto, monto: number, fecha: number) => {
        if (fecha > ahora) return
        const opciones = DESCRIPCIONES[tipo]
        gastos.push({
          id: `G-${sigGasto++}`,
          fecha,
          tipo,
          descripcion: opciones[Math.floor(rnd() * opciones.length)],
          monto: redondear(monto, 50),
        })
      }
      const enPrep = () => fechaCompra + Math.floor(rnd() * diasPrep) * DIA
      if (rnd() < 0.4) gasto('traslado', entre(250, 700), fechaCompra)
      gasto('mecanica', entre(300, 2_400), enPrep())
      if (rnd() < 0.4) gasto('pintura', entre(600, 2_800), enPrep())
      if (rnd() < 0.25) gasto('llantas', entre(900, 2_600), enPrep())
      gasto('limpieza', entre(150, 400), fechaCompra + (diasPrep - 1) * DIA)
      gasto('tramites', entre(350, 900), enPrep())

      const costoPrep = gastos.reduce((s, g) => s + g.monto, 0)
      const base = precioCompra + costoPrep
      const fechaDisponible = fechaCompra + diasPrep * DIA
      const disponible = fechaDisponible <= ahora
      if (disponible && rnd() < 0.5) gasto('publicidad', entre(100, 350), fechaDisponible + 2 * DIA)

      const lentitud = Math.exp(gauss() * 0.5) / (0.85 + vendedor.habilidad * 0.15)
      const diasVenta = Math.max(
        diasPrep + 2,
        Math.round(diasPrep + perfil.dias * (1 + Math.max(0, edad - 5) * 0.05) * lentitud),
      )
      let margen = perfil.margen * entre(0.8, 1.2) * (0.9 + vendedor.habilidad * 0.1)
      if (diasVenta > 60) margen -= 0.035
      if (diasVenta > 90) margen -= 0.03

      const fechaVenta = fechaCompra + diasVenta * DIA
      const vendido = fechaVenta <= ahora
      const precioVenta = redondear(base * (1 + margen), 100)
      if (vendido) gasto('comision', precioVenta * 0.015, fechaVenta)

      vehiculos.push({
        id: `V-${String(vehiculos.length + 1).padStart(5, '0')}`,
        marca,
        modelo,
        anio,
        carroceria,
        placa: placa(),
        fechaCompra,
        precioCompra,
        fechaDisponible: disponible ? fechaDisponible : null,
        precioPedido: disponible ? redondear(base * (1 + perfil.margen + 0.06), 500) : null,
        venta: vendido
          ? { fecha: fechaVenta, precio: precioVenta, vendedor: vendedor.nombre, formaPago: elegir(PAGOS, (p) => p.peso).nombre }
          : null,
        gastos: gastos.sort((a, b) => a.fecha - b.fecha),
      })
    }
  }
  return vehiculos
}

// ------------------------------------------------------------------ Ficha técnica, clientes y notas

/** Primeros y segundos nombres, en dos grupos para que combinen. */
const NOMBRES = [
  ['José', 'Juan', 'Carlos', 'Luis', 'Pedro', 'Marco', 'Óscar', 'Edgar', 'Byron', 'Erick', 'Héctor', 'Walter', 'Kevin', 'Julio', 'Rodrigo'],
  ['María', 'Ana', 'Rosa', 'Gabriela', 'Lucía', 'Claudia', 'Fernanda', 'Silvia', 'Karla', 'Mónica', 'Paola', 'Andrea', 'Brenda', 'Ingrid', 'Lesly'],
]
const SEGUNDOS = [
  ['Antonio', 'Manuel', 'Eduardo', 'Fernando', 'Roberto', 'Daniel', '', '', ''],
  ['Alejandra', 'Isabel', 'Beatriz', 'Elena', 'Lucía', 'Fernanda', '', '', ''],
]
const APELLIDOS = ['García', 'López', 'Pérez', 'Hernández', 'González', 'Rodríguez', 'Morales', 'Ramírez', 'Cifuentes', 'Juárez', 'Castillo', 'Orellana', 'Barrios', 'Sandoval', 'Monterroso', 'Estrada', 'Aguilar', 'Recinos', 'Gálvez', 'Cabrera', 'Ajú', 'Xicará', 'Tzoc', 'Coyoy', 'Batz', 'Sicán', 'Mazariegos', 'Quiñónez', 'Arriaza', 'Solórzano']
const ZONAS = ['Zona 1', 'Zona 7', 'Zona 11', 'Zona 12', 'Zona 18', 'Mixco', 'Villa Nueva', 'San Miguel Petapa', 'Villa Canales', 'Santa Catarina Pinula', 'Chinautla', 'Amatitlán']
const DOMINIOS = ['gmail.com', 'gmail.com', 'hotmail.com', 'yahoo.com', 'outlook.com']
const OBSERVACIONES = [
  'Llegó con el aire acondicionado sin enfriar; se revisa en el taller.',
  'El dueño entregó tarjeta de circulación y título de propiedad.',
  'Rayón en la puerta trasera derecha, se incluye en pintura.',
  'Cliente preguntó por financiamiento; quedó de regresar el sábado.',
  'Se cambió la batería. La anterior no retenía carga.',
  'Pendiente la segunda llave; el dueño la trae esta semana.',
  'Prueba de manejo sin problemas. Ruido leve en la suspensión delantera.',
  'Se tomaron fotos nuevas para el anuncio.',
]
const sinAcentos = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Agrega ficha técnica, modalidad, clientes y notas. Usa su propio generador para no cambiar las cifras de compras y ventas. */
function completarSemilla(base: (VehiculoBase & { publicado?: CarroPublicado })[], ahora: number): Semilla {
  const rnd = mulberry32(5021)
  const entre = (min: number, max: number) => min + rnd() * (max - min)
  const uno = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
  const digitos = (n: number) => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join('')

  const clientes: Cliente[] = []
  let sigCliente = 1
  let sigNota = 1
  const nuevoCliente = (creado: number): Cliente => {
    const grupo = rnd() < 0.5 ? 0 : 1
    const nombre = uno(NOMBRES[grupo])
    const segundo = uno(SEGUNDOS[grupo])
    const apellido1 = uno(APELLIDOS)
    const apellido2 = uno(APELLIDOS)
    // Un CUI real nunca tiene verificador 10: se busca un correlativo que dé un solo dígito.
    let ocho = String(1000 + Math.floor(rnd() * 3000)) + digitos(4)
    while (verificadorCui(ocho) === 10) ocho = String(1000 + Math.floor(rnd() * 3000)) + digitos(4)
    const depto = rnd() < 0.7 ? 1 : 1 + Math.floor(rnd() * 22)
    const muni = depto === 1 ? 1 + Math.floor(rnd() * 17) : 1
    const cuerpoNit = String(1 + Math.floor(rnd() * 9)) + digitos(6)
    const c: Cliente = {
      id: `C-${String(sigCliente++).padStart(4, '0')}`,
      nombres: segundo ? `${nombre} ${segundo}` : nombre,
      apellidos: `${apellido1} ${apellido2}`,
      telefono: uno(['3', '4', '5', '5', '2']) + digitos(7),
      correo: rnd() < 0.75 ? `${sinAcentos(nombre)}.${sinAcentos(apellido1)}${Math.floor(rnd() * 90 + 10)}@${uno(DOMINIOS)}` : '',
      dpi: `${ocho}${verificadorCui(ocho)}${String(depto).padStart(2, '0')}${String(muni).padStart(2, '0')}`,
      nit: rnd() < 0.15 ? 'CF' : cuerpoNit + verificadorNit(cuerpoNit),
      direccion: rnd() < 0.6 ? `${Math.floor(rnd() * 30 + 1)} calle ${Math.floor(rnd() * 20 + 1)}-${Math.floor(rnd() * 80 + 10)}, ${uno(ZONAS)}` : '',
      creado,
    }
    clientes.push(c)
    return c
  }
  /** A veces es alguien que ya hizo negocio con el predio antes. */
  const cliente = (fecha: number) => {
    const previos = clientes.filter((c) => c.creado <= fecha)
    return previos.length > 20 && rnd() < 0.18 ? uno(previos) : nuevoCliente(fecha)
  }

  const vehiculos: Vehiculo[] = base.map((base) => {
    const edad = new Date(base.fechaCompra).getFullYear() - base.anio
    const combustible: Combustible =
      base.carroceria === 'Pickup' || base.carroceria === 'Microbús'
        ? rnd() < 0.75 ? 'Diésel' : 'Gasolina'
        : rnd() < 0.06 ? 'Híbrido' : 'Gasolina'
    const consignacion = !base.publicado && rnd() < 0.2
    const proveedor = cliente(base.fechaCompra)
    const notas: Nota[] = []
    const nNotas = !base.publicado && rnd() < 0.55 ? 1 + Math.floor(rnd() * 3) : 0
    for (let i = 0; i < nNotas; i++) {
      const fin = base.venta?.fecha ?? Math.max(base.fechaCompra, ahora - DIA)
      notas.push({
        id: `N-${sigNota++}`,
        // Un día entre la compra y la venta, en horario del predio (8:00 a 17:00).
        fecha: new Date(entre(base.fechaCompra, fin)).setHours(8 + Math.floor(rnd() * 9), Math.floor(rnd() * 60), 0, 0),
        texto: uno(OBSERVACIONES),
      })
    }
    return {
      ...base,
      modalidad: consignacion ? 'consignacion' : 'propio',
      ficha: base.publicado ? { color: base.publicado.color, combustible: base.publicado.combustible, kilometraje: null, vin: '', numeroMotor: '' } : {
        color: uno(COLORES.slice(0, rnd() < 0.7 ? 4 : COLORES.length)),
        combustible,
        kilometraje: Math.round((Math.max(1, edad) * entre(11_000, 21_000)) / 100) * 100,
        vin: vinDe(base.marca, rnd),
        numeroMotor: Array.from({ length: 2 }, () => 'ABCDEFGHJKLMNPRSTVWXYZ'[Math.floor(rnd() * 22)]).join('') + digitos(7),
      },
      proveedorId: proveedor.id,
      notas: notas.sort((a, b) => a.fecha - b.fecha),
      venta: base.venta ? { ...base.venta, compradorId: cliente(base.venta.fecha).id } : null,
    }
  })

  return { vehiculos, clientes }
}

/** Prefijo de fabricante aproximado por marca, para que el VIN se vea real. */
const WMI: Record<string, string> = {
  Toyota: 'JTD', Nissan: '3N1', Hyundai: 'KMH', Kia: 'KNA', Mazda: 'JM1', Honda: 'JHM',
  Mitsubishi: 'JA3', Suzuki: 'JS2', Chevrolet: '1G1', Ford: '1FA',
}

function vinDe(marca: string, rnd: () => number) {
  const c = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
  return (WMI[marca] ?? '1XX') + Array.from({ length: 14 }, () => c[Math.floor(rnd() * c.length)]).join('')
}
