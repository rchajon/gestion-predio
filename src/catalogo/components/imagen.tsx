import type { Carro } from '../tipos'
import { Dibujo } from './dibujo'

/** Las fotos del carro o, si todavía no tiene, un dibujo de su tipo y color. */
export function Imagen({ carro, galeria = false }: { carro: Carro; galeria?: boolean }) {
  if (carro.fotos.length === 0)
    return (
      <div className="imagen dibujada">
        <Dibujo tipo={carro.tipo} color={carro.color} />
      </div>
    )

  const fotos = galeria ? carro.fotos : carro.fotos.slice(0, 1)
  return (
    <div className="imagen fotos" tabIndex={galeria ? 0 : undefined}>
      {fotos.map((src, i) => (
        <img key={src} src={src} alt={`${carro.marca} ${carro.modelo} ${carro.anio}, foto ${i + 1}`} loading="lazy" decoding="async" />
      ))}
    </div>
  )
}
