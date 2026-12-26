/**
 * `npm run demo`: el sistema completo en tu computadora, sin cuentas ni internet.
 * Es el mismo servidor que se publica; solo cambia dónde está la base. Los datos quedan en la carpeta .datos (bórrala para empezar de nuevo).
 */
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { conectarLocal, RAIZ } from './conexion.ts'
import { cargarEjemplo, CLAVE_LOCAL, DUENO } from './ejemplo.ts'
import { subirFotos } from './fotos.ts'
import { migrar } from './migraciones.ts'
import { abrirNeonLocal } from './neon-local.ts'

const PUERTO = Number(process.env.PUERTO ?? 8787)

// Dos programas no pueden abrir la misma base a la vez: se revisa antes de tocarla.
const ocupado = await new Promise<boolean>((r) => {
  const prueba = createServer().once('error', () => r(true)).listen(PUERTO + 1, '127.0.0.1', () => prueba.close(() => r(false)))
})
if (ocupado) {
  console.error(`El sistema ya está abierto en otra terminal: http://localhost:${PUERTO}`)
  process.exit(1)
}

const carpeta = path.join(RAIZ, '.datos')
mkdirSync(carpeta, { recursive: true })
const base = await conectarLocal(path.join(carpeta, 'base'))
await migrar(base)
const [fila] = await base.consultar('select count(*) from app.usuarios')
const nueva = fila[0] === '0'
if (nueva) {
  console.log('Cargando los carros de muestra…')
  await cargarEjemplo(base, { dueno: CLAVE_LOCAL, vendedora: CLAVE_LOCAL })
}

// Las peticiones pasan una por una y con el usuario «api», con los mismos permisos que tendrá en internet.
let turno: Promise<unknown> = Promise.resolve()
await abrirNeonLocal((sql, valores) => {
  const mia = turno.then(async () => {
    await base.ejecutar('begin; set local role api')
    try {
      const filas = await base.consultar(sql, valores)
      await base.ejecutar('commit')
      return filas
    } catch (e) {
      await base.ejecutar('rollback')
      throw e
    }
  })
  turno = mia.catch(() => {})
  return mia
}, PUERTO + 1)

const servidor = spawn(
  process.execPath,
  [
    path.join(RAIZ, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', String(PUERTO), '--ip', '127.0.0.1', '--persist-to', path.join(carpeta, 'cloudflare'),
    '--var', `BASE:postgres://api:local@localhost/predio`, '--var', `BASE_LOCAL:http://127.0.0.1:${PUERTO + 1}/sql`, '--log-level', 'error', '--show-interactive-dev-session=false',
  ],
  { cwd: RAIZ, stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' } },
)
servidor.on('exit', async (codigo) => {
  await base.cerrar()
  process.exit(codigo ?? 0)
})
process.on('SIGINT', () => servidor.kill('SIGINT'))

for (let i = 0; i < 120; i++) {
  if (await fetch(`http://127.0.0.1:${PUERTO}/api/catalogo`).then((r) => r.ok, () => false)) break
  await new Promise((r) => setTimeout(r, 500))
}
if (nueva) {
  console.log('Subiendo sus fotos…')
  await subirFotos(`http://127.0.0.1:${PUERTO}`, DUENO.correo, CLAVE_LOCAL)
}
console.log(`
  Catálogo público:  http://localhost:${PUERTO}
  Panel del predio:  http://localhost:${PUERTO}/panel

  Entra como dueño:     dueno@ejemplo.com    clave: ${CLAVE_LOCAL}
  O como vendedora:     andrea@ejemplo.com   clave: ${CLAVE_LOCAL}

  Para terminar, presiona Ctrl + C.
`)
