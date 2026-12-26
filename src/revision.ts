/** Cómo está cada parte del carro. Lo escribe el dueño en el panel y lo lee el público en el catálogo. */

export type Parte = 'motor' | 'caja' | 'carroceria' | 'aire' | 'bolsas'

/** Una parte que no aparece es que todavía no se ha revisado. */
export type Revision = Partial<Record<Parte, { bien: boolean; detalle: string }>>

export const PARTES: { parte: Parte; etiqueta: string; bien: string; ejemplo: string }[] = [
  { parte: 'motor', etiqueta: 'Motor', bien: 'A toda prueba', ejemplo: 'Quema aceite' },
  { parte: 'caja', etiqueta: 'Caja', bien: 'A toda prueba', ejemplo: 'Empieza a fallar' },
  { parte: 'carroceria', etiqueta: 'Carrocería', bien: 'Sin picaduras', ejemplo: 'Golpe en la esquina de atrás' },
  { parte: 'aire', etiqueta: 'Aire acondicionado', bien: 'Sí tiene', ejemplo: 'No enfría' },
  { parte: 'bolsas', etiqueta: 'Bolsas de aire', bien: 'Intactas', ejemplo: 'Reventadas' },
]
