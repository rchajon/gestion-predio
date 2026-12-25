import { redirect } from '@tanstack/react-router'
import type { Sesion } from '@/api/endpoints'

/** Para `beforeLoad`: un vendedor que abre una pantalla del dueño pasa al inventario. La API tampoco le daría los datos. */
export function soloDueno({ context }: { context: { yo: Sesion } }) {
  if (context.yo.rol !== 'dueno') throw redirect({ to: '/inventario' })
}
