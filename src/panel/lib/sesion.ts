/**
 * Al cerrar la página o el navegador se cierra la sesión.
 * No basta con que la cookie se borre al cerrar: con «Continuar donde lo dejaste», el navegador la revive junto con las pestañas.
 */
const CLAVE = 'panel'
let abierta = false

/** Cuándo empezó a cargar esta página. */
const empezo = Date.now() - performance.now()

/** Recargar, ir y volver, o abrir otra pestaña del panel no cierra la sesión. Volver a abrir la que se cerró, sí. */
async function sigueAbierta(): Promise<boolean> {
  // La pestaña la descargó el navegador para liberar memoria; nadie la cerró.
  if ((document as { wasDiscarded?: boolean }).wasDiscarded) return true
  // Al recargar, la página anterior se va cuando esta ya empezó a cargar. Al cerrar y abrir, se fue antes.
  if (Number(sessionStorage.getItem(CLAVE)) > empezo - 100) return true
  const { held } = (await navigator.locks?.query()) ?? {}
  return !!held?.some((candado) => candado.name === CLAVE)
}

/** Se llama antes de preguntar quién está: si la página se había cerrado, hay que entrar de nuevo. */
export const hayQueEntrar = async () => !abierta && !(await sigueAbierta())

/** Ya hay alguien adentro. Mientras esta pestaña viva, las demás pestañas del panel lo saben por el candado. */
export function marcarAbierta() {
  if (abierta) return
  abierta = true
  void navigator.locks?.request(CLAVE, { mode: 'shared' }, () => new Promise(() => {}))
  addEventListener('pagehide', () => sessionStorage.setItem(CLAVE, String(Date.now())))
}
