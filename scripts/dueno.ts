/** `npm run dueno`: crea al dueño del predio, o le pone una clave nueva si olvidó la suya. */
import { createInterface } from 'node:readline/promises'
import { conectar } from './conexion.ts'

const base = await conectar()
const pregunta = createInterface({ input: process.stdin, output: process.stdout })
const correo = (await pregunta.question('Correo del dueño: ')).trim().toLowerCase()
const [existe] = await base.consultar('select nombre from app.usuarios where correo = $1', [correo])
const nombre = existe ? existe[0] : (await pregunta.question('Nombre: ')).trim()
const clave = await pregunta.question('Clave (al menos 8 caracteres): ')
pregunta.close()

if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo) || !nombre || clave.length < 8) {
  console.error('No se guardó: revisa el correo y que la clave tenga al menos 8 caracteres.')
  process.exitCode = 1
} else {
  await base.consultar(
    `insert into app.usuarios (nombre, correo, clave, rol) values ($1, $2, crypt($3, gen_salt('bf', 10)), 'dueno')
     on conflict (correo) do update set clave = excluded.clave, rol = 'dueno', activo = true`,
    [nombre, correo, clave],
  )
  console.log(`${nombre} ya puede entrar a /panel con ${correo}.`)
}
await base.cerrar()
