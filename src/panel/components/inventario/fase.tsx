import { etiquetaFase, type Fase } from '@/api/tipos'
import { cn } from '@/lib/utils'

const ESTILO: Record<Fase, string> = {
  preparacion: 'bg-muted text-muted-foreground',
  disponible: 'bg-accent text-accent-foreground',
  vendido: 'border text-muted-foreground',
}

/** Fase del vehículo. No usa colores semánticos: no es una alerta. */
export function EtiquetaFase({ fase, className }: { fase: Fase; className?: string }) {
  return (
    <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', ESTILO[fase], className)}>
      {etiquetaFase(fase)}
    </span>
  )
}

/** Consignación sí se marca: cambia de quién es el auto y a quién se le paga al venderlo. */
export function EtiquetaConsignacion({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex rounded-full border border-acento/60 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-acento', className)}>
      Consignación
    </span>
  )
}
