/**
 * `npm run desplegar`: publica el sistema en Cloudflare y Neon, con sus planes gratis.
 * La primera vez prepara la base, abre el navegador para conectar Cloudflare y crea lo que falta. Después solo sube la versión nueva.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { RAIZ } from './conexion.ts'
import { cargarEjemplo, clavesNuevas, DUENO, preguntarVisitas } from './ejemplo.ts'
import { subirFotos } from './fotos.ts'
import { crearAcceso, prepararBase, preguntar } from './preparar.ts'

const TEMPORAL = path.join(RAIZ, '.wrangler')
const SECRETOS = path.join(TEMPORAL, 'secretos.json')
const SALIDA = path.join(TEMPORAL, 'salida.ndjson')
const AJUSTES = path.join(RAIZ, 'wrangler.jsonc')

function wrangler(argumentos: string[], callado = false) {
  return spawnSync(process.execPath, [path.join(RAIZ, 'node_modules/wrangler/bin/wrangler.js'), ...argumentos], {
    cwd: RAIZ,
    stdio: callado ? 'ignore' : 'inherit',
    env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: SALIDA, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  }).status === 0
}

function terminar(mensaje: string): never {
  console.error(`\n${mensaje}`)
  process.exit(1)
}

console.log('\n1 de 3. Base de datos')
const base = await prepararBase()
await crearAcceso(base)
const [[usuarios]] = await base.consultar('select count(*) from app.usuarios')
if (usuarios === '0') {
  const respuesta = await preguntar('¿Cargar los carros de muestra, para enseñar el sistema? Para empezar a trabajar de verdad, responde n. (s/n): ')
  if (/^s/i.test(respuesta)) {
    const visitas = await preguntarVisitas()
    const claves = clavesNuevas()
    await cargarEjemplo(base, claves, visitas)
    process.env.CLAVE_MUESTRA = claves.dueno
    appendFileSync(path.join(RAIZ, '.env'), `# Tu cuenta en la demostración, con permiso de guardar: ${DUENO.correo}\nCLAVE_MUESTRA=${claves.dueno}\n`)
    console.log(`Datos cargados. Tu cuenta con permiso de guardar: ${DUENO.correo}, clave ${claves.dueno} (también quedó en .env).`)
  } else console.log('La base queda vacía. Al terminar corre `npm run dueno` para crear la primera cuenta.')
}
// Si un intento anterior cargó la muestra pero no llegó a publicar, las fotos todavía faltan.
const [[sinFotos]] = await base.consultar('select ejemplo and not exists (select 1 from app.fotos) from app.configuracion')
await base.cerrar()

console.log('\n2 de 3. Cuenta de Cloudflare')
mkdirSync(TEMPORAL, { recursive: true })
while (!wrangler(['whoami', '--json'], true)) {
  console.log('Si no tienes cuenta, créala en https://dash.cloudflare.com/sign-up y confirma el correo.')
  await preguntar('Presiona Enter cuando estés listo. Se abre el navegador y tienes 2 minutos para autorizar. ')
  if (!wrangler(['login'])) console.log('\nNo se completó. Inténtalo otra vez, o presiona Ctrl + C para salir.')
}
console.log('Conectada.')

console.log('\n3 de 3. Publicación')
rmSync(SALIDA, { force: true })
writeFileSync(SECRETOS, JSON.stringify({ BASE: process.env.BASE }))
const ajustes = readFileSync(AJUSTES, 'utf8')
const publicado = wrangler(['deploy', '--secrets-file', SECRETOS])
rmSync(SECRETOS, { force: true })
// Al crear el almacén de fotos, wrangler anota su `id` y le cambia el formato a todo el archivo. Se deja como estaba, con el `id` puesto.
const almacen = /"binding": "ARCHIVOS",\s*"id": "(\w+)"/.exec(readFileSync(AJUSTES, 'utf8'))?.[1]
if (almacen && !ajustes.includes(almacen)) {
  const anotado = ajustes.replace('"binding": "ARCHIVOS"', `"binding": "ARCHIVOS", "id": "${almacen}"`)
  if (anotado !== ajustes) writeFileSync(AJUSTES, anotado)
}
if (!publicado) terminar('No se publicó. Lee el mensaje de arriba, corrígelo y vuelve a correr `npm run desplegar`.')

/** La dirección pública, que wrangler deja escrita en su archivo de salida. */
function leerSitio() {
  if (!existsSync(SALIDA)) return
  const lineas = readFileSync(SALIDA, 'utf8').split('\n').filter(Boolean)
  const publicaciones = lineas.map((l) => JSON.parse(l) as { type: string; targets?: string[] }).filter((l) => l.type === 'deploy')
  const destino = publicaciones.at(-1)?.targets?.find((t) => t.includes('workers.dev'))
  return destino && (destino.startsWith('http') ? destino : `https://${destino}`)
}

const sitio = leerSitio()
if (!sitio) {
  console.log('\nPublicado. La dirección está arriba, en la línea que termina en workers.dev.')
  process.exit(0)
}
// La primera vez, Cloudflare tarda unos minutos en activar la dirección. Sin ella no se pueden subir las fotos.
let responde = false
for (let i = 0; i < 100; i++) {
  responde = await fetch(`${sitio}/api/catalogo`).then((r) => r.ok, () => false)
  if (responde) break
  if (i === 0) console.log(`\nEsperando a que ${sitio} empiece a responder. Puede tardar unos minutos; no cierres esta ventana…`)
  await new Promise((r) => setTimeout(r, 3000))
}
if (responde && sinFotos === 't' && process.env.CLAVE_MUESTRA) {
  console.log('\nSubiendo las fotos de muestra…')
  await subirFotos(sitio, DUENO.correo, process.env.CLAVE_MUESTRA, (van, de) => console.log(`  ${van} de ${de} carros`)).catch((e: Error) => console.error(`${e.message}\nEl resto quedó bien. Para intentarlo otra vez: npm run fotos ${sitio}`))
}
console.log(responde ? `\nListo.\n  Catálogo: ${sitio}\n  Panel:    ${sitio}/panel\n\nSi no recuerdas tu clave del panel, corre \`npm run dueno\`.\n` : `\nSe publicó en ${sitio}, pero todavía no responde. Espera unos minutos y vuelve a correr \`npm run desplegar\`${sinFotos === 't' ? ': así suben las fotos que faltan' : ''}.`)
