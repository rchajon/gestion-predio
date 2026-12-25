/** Cuentas públicas de la demostración. La base no les permite guardar cambios (columna `visita`). */
export const CLAVE_VISITA = 'visita2027'
export const VISITAS = [
  { rol: 'dueno', nombre: 'Visita', correo: 'visita@ejemplo.com', etiqueta: 'Como dueño' },
  { rol: 'vendedor', nombre: 'Visita de ventas', correo: 'ventas@ejemplo.com', etiqueta: 'Como vendedor' },
] as const
