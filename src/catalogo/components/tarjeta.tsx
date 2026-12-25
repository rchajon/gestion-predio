import { fmtKm, fmtPrecio } from '../lib/formato'
import type { Carro } from '../tipos'
import { EnlaceCarro } from './enlace'
import { Imagen } from './imagen'

export function Tarjeta({ carro, nuevo }: { carro: Carro; nuevo: boolean }) {
  return (
    <article className={carro.vendido ? 'tarjeta vendido' : 'tarjeta'}>
      <Imagen carro={carro} />
      {carro.vendido ? <p className="etiqueta">Vendido</p> : nuevo && <p className="etiqueta nueva">Recién ingresado</p>}
      <h3>
        <EnlaceCarro id={carro.id}>
          {carro.marca} {carro.modelo}
        </EnlaceCarro>
      </h3>
      <p className="datos">
        {carro.anio} · {fmtKm(carro.km)} · {carro.caja}
      </p>
      <p className="precio">{fmtPrecio(carro.precio)}</p>
    </article>
  )
}
