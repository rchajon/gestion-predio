/** Responde como Neon pero desde tu computadora: el servidor corre igual aquí y en internet. Solo para `npm run demo` y las pruebas. */
import { createServer, type Server } from 'node:http'

interface Peticion {
  query: string
  params: unknown[]
}
export type Ejecutor = (sql: string, valores: unknown[]) => Promise<(string | null)[][]>

export function abrirNeonLocal(ejecutar: Ejecutor, puerto: number): Promise<Server> {
  const servidor = createServer(async (req, res) => {
    // Un cuerpo largo llega en pedazos, y una tilde puede quedar partida entre dos.
    req.setEncoding('utf8')
    let cuerpo = ''
    for await (const parte of req) cuerpo += parte
    const { query, params } = JSON.parse(cuerpo) as Peticion
    try {
      const rows = await ejecutar(query, params)
      const fields = (rows[0] ?? []).map((_, i) => ({ name: `c${i}`, dataTypeID: 25 }))
      res.setHeader('content-type', 'application/json').end(JSON.stringify({ command: 'SELECT', rowCount: rows.length, rowAsArray: true, fields, rows }))
    } catch (e) {
      const { message, code, detail } = e as { message: string; code?: string; detail?: string }
      res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ message, code, detail }))
    }
  })
  return new Promise((listo, falla) => servidor.once('error', falla).listen(puerto, '127.0.0.1', () => listo(servidor)))
}
