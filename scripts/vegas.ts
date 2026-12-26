/**
 * Los carros que el predio tenía publicados en TikTok el 25 de diciembre de 2026: precio, video y lo que dijo de cada uno.
 * Los accesorios son los que se ven en sus fotos (datos/fotos), y los cilindros, puertas y asientos son los de fábrica de cada modelo.
 * Lo que no se sabe queda sin dato.
 */
import type { Carroceria, Combustible, Transmision } from '../src/panel/api/tipos.ts'
import type { Parte, Revision } from '../src/revision.ts'

export const PREDIO = {
  nombre: 'Vegas Company',
  direccion: 'San Miguel Petapa',
  mapa: '',
  horario: '',
  correo: '',
  whatsapp: '50230801286',
  whatsappOtro: '50230800119',
  whatsappCompra: '50230800380',
  tiktok: 'autoventaslasvegasguate',
  seguidores: '109.5K',
  facebook: '',
  instagram: '',
  youtube: '',
  /** Mientras los datos son de muestra, los botones de WhatsApp escriben aquí y no al predio. Vacío: WhatsApp pregunta a quién. Quien abra la página lo puede ver. */
  whatsappPrueba: '50254156116',
}

export interface CarroPublicado {
  /** Con qué empiezan los nombres de sus fotos en datos/fotos */
  clave: string
  marca: string
  modelo: string
  version: string
  anio: number
  carroceria: Carroceria
  color: string
  combustible: Combustible
  transmision: Transmision
  cuatroPorCuatro: boolean
  motor: string
  cilindros: number
  puertas: number
  asientos: number
  equipo: string[]
  precio: number
  descripcion: string
  revision: Revision
  inactivo: boolean
  soloEfectivo: boolean
  destacado: boolean
  tiktok: string
  vendido: boolean
  /** Cuántas fotos tiene */
  fotos: number
}

type Datos = Pick<CarroPublicado, 'clave' | 'marca' | 'modelo' | 'anio' | 'carroceria' | 'color' | 'motor' | 'precio' | 'descripcion' | 'equipo' | 'fotos'> & Partial<CarroPublicado> & { video: string; bien: Parte[]; mal?: Partial<Record<Parte, string>> }

const carro = ({ video, bien, mal = {}, ...d }: Datos): CarroPublicado => ({
  version: '',
  combustible: 'Gasolina',
  transmision: 'Automática',
  cilindros: 4,
  puertas: 4,
  asientos: 5,
  cuatroPorCuatro: false,
  inactivo: false,
  soloEfectivo: false,
  destacado: false,
  vendido: false,
  ...d,
  revision: Object.fromEntries([...bien.map((p) => [p, { bien: true, detalle: '' }]), ...Object.entries(mal).map(([p, detalle]) => [p, { bien: false, detalle }])]) as Revision,
  tiktok: `https://www.tiktok.com/@autoventaslasvegasguate/video/${video}`,
})

export const CARROS: CarroPublicado[] = [
  carro({
    clave: 'panamera-2016', marca: 'Porsche', modelo: 'Panamera', version: 'S', anio: 2016, carroceria: 'Deportivo', color: 'Gris', combustible: 'Híbrido', motor: '3.0 supercargado', cilindros: 6, asientos: 4, precio: 279_000,
    equipo: ['Asientos de cuero', 'Asientos eléctricos', 'Aros negros', 'Alerón'],
    descripcion: 'Motor 3.0 supercargado híbrido. A toda prueba, con aire y con sus bolsas intactas.', bien: ['motor', 'carroceria', 'aire', 'bolsas'], video: '7721821806650199314', fotos: 5,
  }),
  carro({
    clave: 'tacoma-2023', marca: 'Toyota', modelo: 'Tacoma', version: 'TRD', anio: 2023, carroceria: 'Pickup', color: 'Negro', cuatroPorCuatro: true, motor: '3.5', cilindros: 6, precio: 185_000, soloEfectivo: true, destacado: true,
    equipo: ['Pantalla táctil', 'Controles en el timón', 'Neblineras', 'Llantas todoterreno', 'Alfombras de hule'],
    descripcion: 'Recién ingresada de California. Tiene un golpe atrás, está en las fotos.', bien: ['motor', 'aire', 'bolsas'], mal: { carroceria: 'Golpe atrás' }, video: '7722543433902001460', fotos: 5,
  }),
  carro({
    clave: 'mustang-2006', marca: 'Ford', modelo: 'Mustang', version: 'GT', anio: 2006, carroceria: 'Deportivo', color: 'Rojo', motor: 'V8', cilindros: 8, puertas: 2, asientos: 4, precio: 39_000, destacado: true,
    equipo: ['Convertible', 'Asientos de cuero rojo', 'Aros negros', 'Pantalla'],
    descripcion: 'V8 automático y convertible, con el interior en rojo. A toda prueba.', bien: ['motor', 'carroceria'], video: '7717039075315698952', fotos: 4,
  }),
  carro({
    clave: 'mazda3-2019', marca: 'Mazda', modelo: '3', anio: 2019, carroceria: 'Sedán', color: 'Negro', motor: '2.5', precio: 52_000, destacado: true,
    equipo: ['Aros de aleación', 'Control multimedia en la consola', 'Asientos de tela'],
    descripcion: 'Motor 2.5 automático. A toda prueba y con aire.', bien: ['motor', 'carroceria', 'aire'], video: '7722115741289319688', fotos: 3,
  }),
  carro({
    clave: '328i-2011', marca: 'BMW', modelo: '328i', anio: 2011, carroceria: 'Sedán', color: 'Plateado', motor: '3.0', cilindros: 6, precio: 23_000, destacado: true,
    equipo: ['Aros de aleación', 'Neblineras', 'Controles en el timón'],
    descripcion: 'Motor 3.0 automático. A toda prueba, con aire y con sus bolsas intactas.', bien: ['motor', 'carroceria', 'aire', 'bolsas'], video: '7720244560739339538', fotos: 4,
  }),
  carro({
    clave: 'corolla-2009', marca: 'Toyota', modelo: 'Corolla', anio: 2009, carroceria: 'Sedán', color: 'Gris', motor: '1.8', precio: 39_500,
    equipo: ['Aros de aleación', 'Vidrios eléctricos', 'Radio con CD', 'Asientos de tela'],
    descripcion: 'Motor 1.8 automático. A toda prueba.', bien: ['motor', 'carroceria'], video: '7720100771492154642', fotos: 3,
  }),
  carro({
    clave: 'cr-v-2010', marca: 'Honda', modelo: 'CR-V', anio: 2010, carroceria: 'SUV', color: 'Gris', cuatroPorCuatro: true, motor: '2.4', precio: 25_500, inactivo: true,
    equipo: ['Controles en el timón', 'Asientos de tela'],
    descripcion: 'Está inactiva en la SAT, pero a toda prueba. Con aire y con sus bolsas intactas.', bien: ['motor', 'carroceria', 'aire', 'bolsas'], video: '7720332674287668498', fotos: 3,
  }),
  carro({
    clave: 'fit-2015', marca: 'Honda', modelo: 'Fit', version: 'EX', anio: 2015, carroceria: 'Hatchback', color: 'Blanco', motor: '1.5', precio: 39_500,
    equipo: ['Pantalla táctil', 'Neblineras', 'Asientos de tela'],
    descripcion: 'Motor 1.5 automático. A toda prueba, con aire y con sus bolsas intactas.', bien: ['motor', 'carroceria', 'aire', 'bolsas'], video: '7722539209659108626', fotos: 3,
  }),
  carro({
    clave: 'yaris-2007', marca: 'Toyota', modelo: 'Yaris', anio: 2007, carroceria: 'Hatchback', color: 'Azul', motor: '1.5', puertas: 2, precio: 23_500,
    equipo: ['Aros de aleación', 'Asientos de tela'],
    descripcion: 'Motor 1.5 automático. A toda prueba.', bien: ['motor', 'carroceria'], video: '7719886341848239367', fotos: 3,
  }),
  carro({
    clave: 'veloster-2016', marca: 'Hyundai', modelo: 'Veloster', anio: 2016, carroceria: 'Hatchback', color: 'Negro', motor: '1.6 turbo', puertas: 3, asientos: 4, precio: 17_500,
    equipo: ['Sensores de parqueo', 'Controles en el timón', 'Pantalla'],
    descripcion: 'Motor 1.6 turbo. La caja automática empieza a fallar, por eso el precio.', bien: ['carroceria'], mal: { caja: 'Empieza a fallar' }, video: '7717068359975636231', fotos: 3,
  }),
  carro({
    clave: 'accent-2001', marca: 'Hyundai', modelo: 'Accent', anio: 2001, carroceria: 'Sedán', color: 'Blanco', transmision: 'Mecánica', motor: '1.5', precio: 11_500,
    equipo: ['Asientos de tela'],
    descripcion: 'Motor 1.5 mecánico. A toda prueba, con aire y con sus bolsas intactas. Los asientos están gastados.', bien: ['motor', 'carroceria', 'aire', 'bolsas'], video: '7722114522890243334', fotos: 3,
  }),
  carro({
    clave: 'protege-2002', marca: 'Mazda', modelo: 'Protegé', anio: 2002, carroceria: 'Sedán', color: 'Plateado', motor: '2.0', precio: 12_500, vendido: true,
    equipo: ['Aros de aleación'],
    descripcion: 'Motor 2.0 automático.', bien: ['carroceria'], video: '7720665511180143880', fotos: 1,
  }),
]
