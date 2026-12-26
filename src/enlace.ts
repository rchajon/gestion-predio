/**
 * La conexión que se queda abierta con el servidor para enterarse de los cambios (ver servidor/avisos.ts).
 * La usan el catálogo y el panel. Si se corta, vuelve a intentarlo mientras la página esté a la vista.
 */
const LATIDO = 45_000
/** Un celular dormido no se entera de que se cortó: al volver después de este rato, se conecta de nuevo. */
const AUSENCIA = 20_000

interface Opciones {
  /** «/api/avisos?…». Se pregunta cada vez que se conecta. */
  ruta: () => string
  alLlegar: (mensaje: string) => void
  /** La red no deja conectarse así: hay que preguntar de otra forma. */
  alFallar: () => void
  /** Se conectó otra vez. Pudo cambiar algo mientras no había conexión. */
  alVolver?: () => void
}

export function escuchar({ ruta, alLlegar, alFallar, alVolver }: Opciones) {
  let enlace: WebSocket | null = null
  let latido = 0
  let intento = 0
  let fallos = 0
  let desdeQueSeFue = 0
  let primera = true

  function soltar() {
    clearInterval(latido)
    clearTimeout(intento)
    const viejo = enlace
    enlace = null
    viejo?.close()
  }

  function abrir() {
    if (enlace || document.hidden) return
    clearTimeout(intento)
    const mio = new WebSocket(location.origin.replace(/^http/, 'ws') + ruta())
    let contesta = true
    let abrio = false
    enlace = mio
    mio.onopen = () => {
      abrio = true
      fallos = 0
      if (!primera) alVolver?.()
      primera = false
      latido = window.setInterval(() => {
        // No contestó al anterior: está cortada aunque el navegador todavía no lo sepa.
        if (!contesta) return cerrar()
        contesta = false
        mio.send('ping')
      }, LATIDO)
    }
    mio.onmessage = ({ data }) => {
      contesta = true
      if (data !== 'pong') alLlegar(String(data))
    }
    function cerrar() {
      if (enlace !== mio) return
      soltar()
      if (!abrio) alFallar()
      // Cada vez espera el doble, hasta un minuto.
      intento = window.setTimeout(abrir, Math.min(60_000, 1000 * 2 ** ++fallos))
    }
    mio.onclose = cerrar
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return void (desdeQueSeFue = Date.now())
    if (Date.now() - desdeQueSeFue > AUSENCIA) soltar()
    abrir()
  })
  addEventListener('online', abrir)
  // Con una conexión abierta el navegador no guarda la página para «atrás»: se suelta al salir y se retoma al volver.
  addEventListener('pagehide', soltar)
  addEventListener('pageshow', (e) => e.persisted && abrir())
  abrir()
}
