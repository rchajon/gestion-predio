/**
 * `npm run suelta`: deja en la carpeta suelta/ una copia del catálogo con los carros de muestra.
 * Son solo archivos: se puede enseñar desde cualquier hospedaje, sin servidor ni base. No se conecta con el panel.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import type { Carro, Publicado } from '../src/catalogo/tipos.ts'
import { desempaquetar } from '../src/vuelta.ts'
import { RAIZ } from './conexion.ts'
import { CARROS, PREDIO } from './vegas.ts'

const SALIDA = path.join(RAIZ, 'suelta')
const FOTOS = path.join(RAIZ, 'datos', 'fotos')

await build({ configFile: false, root: RAIZ, base: './', publicDir: false, logLevel: 'warn', build: { outDir: SALIDA, emptyOutDir: true } })

const publicado: Publicado = {
  predio: { ...PREDIO, ejemplo: true },
  carros: CARROS.map((c, i): Carro => ({
    ...c,
    id: `v-${String(i + 1).padStart(5, '0')}`,
    tipo: c.carroceria,
    caja: c.transmision,
    km: null,
    uso: '',
    desde: '2026-12-25',
    vuelta: !c.vendido && existsSync(path.join(RAIZ, 'datos', 'vuelta', `${c.clave}.vuelta`)) ? `fotos/${c.clave}.json` : null,
    fotos: Array.from({ length: c.fotos }, (_, n) => ({ url: `fotos/${c.clave}-${n + 1}.webp`, noche: existsSync(path.join(FOTOS, `${c.clave}-${n + 1}-m.webp`)) })),
  })),
}

mkdirSync(path.join(SALIDA, 'fotos'))
// Las de día que tienen versión de anochecer solo sirven en el panel.
for (const f of readdirSync(FOTOS)) if (!f.endsWith('-dia.webp')) copyFileSync(path.join(FOTOS, f), path.join(SALIDA, 'fotos', f))
// La vuelta va cuadro por cuadro: muchos hospedajes no reparten un tipo de archivo que no conocen.
for (const f of readdirSync(path.join(RAIZ, 'datos', 'vuelta'))) {
  const carpeta = path.join(SALIDA, 'fotos', path.parse(f).name)
  mkdirSync(carpeta)
  for await (const { encabezado, cuadro, imagen } of desempaquetar(new Blob([readFileSync(path.join(RAIZ, 'datos', 'vuelta', f))]).stream())) {
    writeFileSync(`${carpeta}.json`, JSON.stringify({ ...encabezado, prefijo: `${path.parse(f).name}/` }))
    writeFileSync(path.join(carpeta, `${String(cuadro).padStart(2, '0')}.webp`), new Uint8Array(await imagen.arrayBuffer()))
  }
}

const pagina = path.join(SALIDA, 'index.html')
writeFileSync(
  pagina,
  readFileSync(pagina, 'utf8')
    .replace('<html lang="es">', '<html lang="es" data-suelta>')
    .replaceAll('href="/"', 'href="#inicio"')
    .replace('<a class="acceso" href="/panel">Acceso del predio</a>', '')
    .replace('</head>', () => `  <script type="application/json" id="publicado">${JSON.stringify(publicado).replace(/</g, '\\u003c')}</script>\n  </head>`),
)
console.log('Lista en la carpeta suelta/. Ábrela con un servidor de archivos, por ejemplo: npx vite preview --outDir suelta')
