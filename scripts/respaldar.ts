/** `npm run respaldar`: baja una copia de la base a la carpeta respaldos. No incluye las claves ni las fotos. */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { conectar, RAIZ } from './conexion.ts'

const base = await conectar()
const [fila] = await base.consultar('select app.copia()::text')
await base.cerrar()
const carpeta = path.join(RAIZ, 'respaldos')
mkdirSync(carpeta, { recursive: true })
const archivo = path.join(carpeta, `${new Date().toLocaleString('sv-SE', { timeZone: 'America/Guatemala' }).slice(0, 16).replace(/[ :]/g, '-')}.json`)
writeFileSync(archivo, fila[0]!)
console.log(`Copia guardada en ${archivo}`)
