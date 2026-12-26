/** Deja lista la base de Neon: guarda su dirección, crea las tablas y el usuario con el que entra el servidor. Se puede repetir sin riesgo. */
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { conectar, RAIZ, type Base } from './conexion.ts'
import { migrar } from './migraciones.ts'

const ENV = path.join(RAIZ, '.env')

async function leer(texto: string) {
  const consola = createInterface({ input: process.stdin, output: process.stdout })
  const respuesta = await consola.question(texto).catch(() => process.exit(130)) // Ctrl + C
  consola.close()
  return respuesta
}

export const preguntar = async (texto: string) => (await leer(texto)).trim()

/** La respuesta se borra de la pantalla para que no salga en una captura. */
export async function preguntarSecreto(texto: string) {
  const respuesta = await leer(texto)
  if (process.stdout.isTTY) process.stdout.write(`\x1b[${Math.ceil((texto.length + respuesta.length) / process.stdout.columns)}A\x1b[J${texto}recibida\n`)
  return respuesta
}

async function pedirDireccion() {
  const pegada = (await preguntarSecreto('Pega la dirección que da Neon en «Connect»: ')).trim()
  // Neon también la ofrece como comando: psql 'postgresql://…'
  const direccion = pegada.replace(/^psql\s+/, '').replace(/^['"]|['"]$/g, '')
  if (!/^postgres(ql)?:\/\/[^:]+:[^@]+@[^/]+\/.+/.test(direccion)) {
    console.error('Esa no es la dirección completa. Empieza con postgresql:// e incluye la clave.')
    process.exit(1)
  }
  return direccion
}

/** Entra a la base y la pone al día. La primera vez pide su dirección, y la guarda cuando ya comprobó que sirve. */
export async function prepararBase(): Promise<Base> {
  if (existsSync(ENV)) process.loadEnvFile(ENV)
  const nueva = process.env.BASE_DUENO ? undefined : await pedirDireccion()
  const base = await conectar(nueva)
  if (nueva) {
    process.env.BASE_DUENO = nueva
    appendFileSync(ENV, `# Este archivo tiene claves: no se sube a GitHub ni se comparte.\nBASE_DUENO=${nueva}\n`)
  }
  const hechas = await migrar(base)
  console.log(hechas.length ? `Tablas al día: ${hechas.join(', ')}` : 'Las tablas ya estaban al día.')
  return base
}

/** El servidor entra con un usuario que solo puede ejecutar funciones. Su clave se crea aquí y nadie tiene que verla. */
export async function crearAcceso(base: Base) {
  if (process.env.BASE) return
  const clave = randomBytes(24).toString('base64url')
  await base.ejecutar(`alter role api with login password '${clave}'`)
  const direccion = new URL(process.env.BASE_DUENO!)
  direccion.username = 'api'
  direccion.password = clave
  process.env.BASE = String(direccion)
  appendFileSync(ENV, `BASE=${direccion}\n`)
}
