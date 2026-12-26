/**
 * Carga la muestra: los carros que el predio publicó en TikTok, con costos, ventas y clientes inventados.
 * `npm run ejemplo` la carga en la base de Neon; `npm run demo` la usa en tu computadora. Las fotos se suben aparte (fotos.ts).
 */
import { randomBytes } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { CLAVE_VISITA, VISITAS } from '../src/panel/lib/visita.ts'
import { conectar, type Base } from './conexion.ts'
import { preguntar } from './preparar.ts'
import { generarSemilla, VENDEDORES, type Semilla } from './semilla.ts'
import { PREDIO } from './vegas.ts'

export const DUENO = { nombre: 'Dueño de ejemplo', correo: 'dueno@ejemplo.com' }
const VENDEDORA = 'andrea@ejemplo.com'
/** La de las cuentas en tu computadora. Está a la vista en el README, así que el sitio publicado usa otras. */
export const CLAVE_LOCAL = 'ejemplo2027'

const MOTORES: Record<string, string> = {
  Corolla: '1.8', Yaris: '1.5', RAV4: '2.5', Hilux: '2.5', Civic: '1.8', 'CR-V': '2.4', Fit: '1.5', '3': '2.0', Protegé: '1.6', Sentra: '1.8', Frontier: '2.5',
  Accent: '1.6', Tucson: '2.0', Elantra: '1.8', Rio: '1.4', Sportage: '2.0', Lancer: '2.0', L200: '2.5', Focus: '2.0', Escape: '2.5', Aveo: '1.6',
}
const TEXTOS = [
  'Aire acondicionado, vidrios eléctricos y cámara de retroceso. Llantas nuevas.',
  'Un solo dueño, con servicios al día. Incluye segunda llave.',
  'Interior en muy buen estado. Pantalla con Bluetooth.',
  'Recién pintado de los bumpers. Motor y caja revisados en taller.',
  'Papelería lista para el traspaso.',
]

export const clavesNuevas = () => ({ dueno: randomBytes(9).toString('base64url'), vendedora: randomBytes(9).toString('base64url') })

/** Los costos de la muestra van junto a carros de verdad: quien publica decide si los puede ver cualquiera. */
export const preguntarVisitas = async () =>
  /^s/i.test(await preguntar('¿Dejar que cualquiera entre al panel a mirar, sin guardar? Los costos son inventados, pero alguien puede creer que son los del predio. (s/n): '))

/** `visitas`: crea las cuentas con las que cualquiera puede recorrer el panel sin guardar nada. */
export async function cargarEjemplo(base: Base, claves: { dueno: string; vendedora: string }, visitas = true, ahora = Date.now(), datos: Semilla = generarSemilla(ahora)) {
  const [fila] = await base.consultar('select (select count(*) from app.usuarios) + (select count(*) from app.vehiculos)')
  if (fila[0] !== '0') throw new Error('La base ya tiene datos. El ejemplo solo se carga en una base vacía.')

  const clave = (s: string) => Number(s.slice(2))
  const vehiculos = datos.vehiculos.map((v, i) => ({
    ...v,
    ...v.ficha,
    proveedorId: clave(v.proveedorId),
    motor: MOTORES[v.modelo] ?? '',
    // Los pickups son casi todos mecánicos; los demás, mitad y mitad.
    transmision: (v.carroceria === 'Pickup' ? i % 5 !== 0 : i % 2 === 0) ? 'Mecánica' : 'Automática',
    cuatroPorCuatro: false,
    version: '',
    cilindros: null,
    puertas: null,
    asientos: null,
    equipo: [],
    descripcion: TEXTOS[i % TEXTOS.length],
    revision: {},
    inactivo: false,
    soloEfectivo: false,
    tiktok: '',
    destacado: false,
    ...v.publicado,
    venta: v.venta && { ...v.venta, compradorId: clave(v.venta.compradorId) },
  }))

  await base.ejecutar('begin')
  try {
    await base.consultar(
      `update app.configuracion set nombre = x ->> 'nombre', direccion = x ->> 'direccion', mapa = x ->> 'mapa', horario = x ->> 'horario', correo = x ->> 'correo',
              whatsapp = x ->> 'whatsapp', whatsapp_otro = x ->> 'whatsappOtro', whatsapp_compra = x ->> 'whatsappCompra', whatsapp_prueba = x ->> 'whatsappPrueba',
              tiktok = x ->> 'tiktok', facebook = x ->> 'facebook', instagram = x ->> 'instagram', youtube = x ->> 'youtube',
              ejemplo = true, ejemplo_al = app.gt(now())::date
         from (select $1::jsonb as x) p`,
      [JSON.stringify(PREDIO)],
    )
    await base.consultar(
      `insert into app.usuarios (nombre, correo, clave, rol) values ($1, $2, crypt($3, gen_salt('bf', 10)), 'dueno'), ($4, $5, crypt($6, gen_salt('bf', 10)), 'vendedor')`,
      [DUENO.nombre, DUENO.correo, claves.dueno, VENDEDORES[0].nombre, VENDEDORA, claves.vendedora],
    )
    await base.consultar(`insert into app.usuarios (nombre, rol) select x, 'vendedor' from jsonb_array_elements_text($1::jsonb) x`, [
      JSON.stringify(VENDEDORES.slice(1).map((v) => v.nombre)),
    ])
    for (const v of visitas ? VISITAS : [])
      await base.consultar(`insert into app.usuarios (nombre, correo, clave, rol, visita) values ($1, $2, crypt($3, gen_salt('bf', 10)), $4, true)`, [
        v.nombre, v.correo, CLAVE_VISITA, v.rol,
      ])
    await base.consultar(
      `insert into app.clientes (nombres, apellidos, documento, nit, telefono, correo, direccion, creado)
       select x ->> 'nombres', x ->> 'apellidos', x ->> 'dpi', x ->> 'nit', x ->> 'telefono', x ->> 'correo', x ->> 'direccion', app.fecha((x ->> 'creado')::numeric)
         from jsonb_array_elements($1::jsonb) with ordinality e(x, n) order by n`,
      [JSON.stringify(datos.clientes)],
    )
    const v = JSON.stringify(vehiculos)
    await base.consultar(
      `insert into app.vehiculos (marca, modelo, version, anio, carroceria, placa, modalidad, color, combustible, transmision, cuatro_x_cuatro, cilindros, puertas, asientos,
                                  equipo, revision, inactivo, solo_efectivo, tiktok, destacado,
                                  motor, kilometraje, vin, numero_motor, descripcion, fecha_compra, precio_compra, proveedor_id, fecha_disponible, precio_pedido)
       select x ->> 'marca', x ->> 'modelo', x ->> 'version', (x ->> 'anio')::int, x ->> 'carroceria', x ->> 'placa', x ->> 'modalidad', x ->> 'color', x ->> 'combustible', x ->> 'transmision',
              (x ->> 'cuatroPorCuatro')::boolean, (x ->> 'cilindros')::int, (x ->> 'puertas')::int, (x ->> 'asientos')::int,
              x -> 'equipo', x -> 'revision', (x ->> 'inactivo')::boolean, (x ->> 'soloEfectivo')::boolean, x ->> 'tiktok', (x ->> 'destacado')::boolean,
              x ->> 'motor', (x ->> 'kilometraje')::int, x ->> 'vin', x ->> 'numeroMotor', x ->> 'descripcion', app.fecha((x ->> 'fechaCompra')::numeric),
              (x ->> 'precioCompra')::numeric, (x ->> 'proveedorId')::int, app.fecha((x ->> 'fechaDisponible')::numeric), (x ->> 'precioPedido')::numeric
         from jsonb_array_elements($1::jsonb) with ordinality e(x, n) order by n`,
      [v],
    )
    await base.consultar(
      `insert into app.ventas (vehiculo_id, fecha, precio, vendedor_id, forma_pago, comprador_id)
       select n, app.fecha((x -> 'venta' ->> 'fecha')::numeric), (x -> 'venta' ->> 'precio')::numeric, u.id, x -> 'venta' ->> 'formaPago', (x -> 'venta' ->> 'compradorId')::int
         from jsonb_array_elements($1::jsonb) with ordinality e(x, n) join app.usuarios u on u.nombre = x -> 'venta' ->> 'vendedor' order by n`,
      [v],
    )
    await base.consultar(
      `insert into app.gastos (vehiculo_id, venta_id, fecha, tipo, descripcion, monto)
       select e.n, case when g ->> 'tipo' = 'comision' then s.id end, app.fecha((g ->> 'fecha')::numeric), g ->> 'tipo', g ->> 'descripcion', (g ->> 'monto')::numeric
         from jsonb_array_elements($1::jsonb) with ordinality e(x, n) cross join lateral jsonb_array_elements(x -> 'gastos') g left join app.ventas s on s.vehiculo_id = e.n`,
      [v],
    )
    await base.consultar(
      `insert into app.notas (vehiculo_id, usuario_id, fecha, texto)
       select e.n, 1 + (e.n % 8), app.fecha((t ->> 'fecha')::numeric), t ->> 'texto'
         from jsonb_array_elements($1::jsonb) with ordinality e(x, n) cross join lateral jsonb_array_elements(x -> 'notas') t`,
      [v],
    )
    await base.ejecutar('commit')
  } catch (error) {
    await base.ejecutar('rollback')
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const base = await conectar()
  const claves = clavesNuevas()
  const fallo = await cargarEjemplo(base, claves, await preguntarVisitas()).then(() => null, (e: Error) => e.message)
  await base.cerrar()
  if (fallo) {
    console.error(fallo)
    process.exit(1)
  }
  console.log(`Listo. Entra a /panel con:\n  Dueño:     ${DUENO.correo}  clave: ${claves.dueno}\n  Vendedora: ${VENDEDORA}  clave: ${claves.vendedora}`)
}
