import { cn } from '@/lib/utils'

/** El nombre del predio como en el catálogo: la primera palabra gruesa y en mayúsculas, el resto delgado. */
export function Marca({ nombre, className }: { nombre: string; className?: string }) {
  const [primera, ...resto] = nombre.split(' ')
  return (
    <span className={cn('ancha text-lg font-light', className)}>
      <b className="font-semibold uppercase">{primera}</b> {resto.join(' ')}
    </span>
  )
}
