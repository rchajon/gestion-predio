/** `npm run dueno`: le pone una clave nueva a una cuenta del panel, o crea la de un dueño. */
import { conectar } from './conexion.ts'
import { CLAVE_LOCAL } from './ejemplo.ts'
import { preguntar, preguntarSecreto } from './preparar.ts'

function terminar(mensaje: string): never {
  console.error(`${mensaje} No se cambió nada.`)
  process.exit(1)
}

const base = await conectar()
const cuentas = await base.consultar('select correo, nombre, rol from app.usuarios where correo is not null and not visita order by id')
if (cuentas.length) {
  console.log('\nCuentas del panel:')
  for (const [i, [correo, nombre, rol]] of cuentas.entries()) console.log(`  ${i + 1}. ${correo} (${nombre}${rol === 'vendedor' ? ', ventas' : ''})`)
}
const respuesta = await preguntar(cuentas.length ? '\nEscribe el número de la cuenta para cambiar su clave, o un correo nuevo para crear otro dueño: ' : 'Correo del dueño: ')
const cuenta = cuentas[Number(respuesta) - 1] ?? cuentas.find(([c]) => c === respuesta.toLowerCase())
const correo = cuenta?.[0] ?? respuesta.toLowerCase()
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) terminar('Escribe un número de la lista o un correo completo.')
const nombre = cuenta?.[1] ?? (await preguntar('Nombre: '))
if (!nombre) terminar('Falta el nombre.')

let clave = await preguntarSecreto('Clave nueva (al menos 8 caracteres): ')
while (clave.length < 8 || clave === CLAVE_LOCAL) {
  console.log(clave === CLAVE_LOCAL ? 'Esa clave está en el README: cualquiera podría entrar. Escribe otra.' : 'Es muy corta.')
  clave = await preguntarSecreto('Clave nueva (al menos 8 caracteres): ')
}

// Cierra las sesiones abiertas con la clave anterior y olvida los intentos fallidos, para poder entrar de una vez.
await base.consultar(
  `with cuenta as (
     insert into app.usuarios (nombre, correo, clave, rol) values ($1, $2, crypt($3, gen_salt('bf', 10)), 'dueno')
     on conflict (correo) do update set clave = excluded.clave, activo = true returning id, correo
   ), cerradas as (delete from app.sesiones where usuario_id in (select id from cuenta))
   delete from app.intentos where correo in (select correo from cuenta)`,
  [nombre, correo, clave],
)
await base.cerrar()
console.log(`\nListo. Entra a /panel con ${correo} y la clave que acabas de escribir.`)
