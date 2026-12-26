import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Dice que una fila o una tarjeta se abre. La flecha va a la derecha porque lleva a otra pantalla; hacia abajo prometería que algo se despliega ahí mismo.
 * Va dentro de un elemento con la clase `group`. El lector de pantalla ya lee el nombre del enlace.
 * `corto`: en el celular queda solo la flecha, para las tablas donde no cabe más.
 */
export function Ver({ children = 'Ver', corto, className }: { children?: ReactNode; corto?: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn('inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap text-acento', className)}>
      <span className={cn(corto && 'max-sm:hidden')}>{children}</span>
      <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
    </span>
  )
}
