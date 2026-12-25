/** Deja lista la base de Neon: guarda su dirección, crea las tablas y el usuario con el que entra el servidor. Se puede repetir sin riesgo. */
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline/promises'
import { conectar, RAIZ, type Base } from './conexion.ts'
import { migrar } from './migraciones.ts'

const ENV = path.join(RAIZ, '.env')

export async function preguntar(texto: string) {
  const consola = createInterface({ input: process.stdin, output: process.stdout })
  const respuesta = await consola.question(texto)
  consola.close()
  return respuesta.trim()
}

async function pedirDireccion() {
  if (process.env.BASE_DUENO || (existsSync(ENV) && /^BASE_DUENO=./m.test(readFileSync(ENV, 'utf8')))) return
  // Neon también la ofrece como comando: psql 'postgresql://…'
  const direccion = (await preguntar('Pega la dirección que da Neon en «Connect»: ')).replace(/^psql\s+/, '').replace(/^['"]|['"]$/g, '')
  if (!/^postgres(ql)?:\/\/[^:]+:[^@]+@[^/]+\/.+/.test(direccion)) {
    console.error('Esa no es la dirección completa. Empieza con postgresql:// e incluye la clave.')
    process.exit(1)
  }
  appendFileSync(ENV, `# Este archivo tiene claves: no se sube a GitHub ni se comparte.\nBASE_DUENO=${direccion}\n`)
}

export async function prepararBase(): Promise<Base> {
  await pedirDireccion()
  const base = await conectar()
  const nuevas = await migrar(base)
  console.log(nuevas.length ? `Tablas al día: ${nuevas.join(', ')}` : 'Las tablas ya estaban al día.')

  if (!process.env.BASE) {
    // El servidor entra con un usuario que solo puede ejecutar funciones. Su clave se crea aquí y nadie tiene que verla.
    const clave = randomBytes(24).toString('base64url')
    await base.ejecutar(`alter role api with login password '${clave}'`)
    const direccion = new URL(process.env.BASE_DUENO!)
    direccion.username = 'api'
    direccion.password = clave
    process.env.BASE = String(direccion)
    appendFileSync(ENV, `BASE=${direccion}\n`)
  }
  return base
}
