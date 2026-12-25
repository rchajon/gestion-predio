import { useEffect, useRef } from 'react'
import { enlaceWhatsapp, mensajeDe } from '../lib/enlaces'
import { fmtKm, fmtPrecio } from '../lib/formato'
import type { Carro, Predio } from '../tipos'
import { Cuotas } from './cuotas'
import { Imagen } from './imagen'

export function Ficha({ carro, predio, onCerrar }: { carro: Carro; predio: Predio; onCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!dialogo.current?.open) dialogo.current?.showModal()
  }, [])

  const datos = [
    ['Kilometraje', fmtKm(carro.km)],
    ['Caja', carro.caja],
    ['Combustible', carro.combustible],
    ['Motor', carro.motor],
    ['Código', carro.id.toUpperCase()],
  ].filter(([, valor]) => valor)

  return (
    <dialog
      ref={dialogo}
      className="ficha"
      aria-labelledby="titulo-carro"
      onClose={onCerrar}
      onClick={(e) => {
        // Un toque fuera de la ficha la cierra.
        if (e.target === dialogo.current) dialogo.current.close()
      }}
    >
      <div className="ficha-cuerpo">
        <button type="button" className="cerrar" aria-label="Cerrar" onClick={() => dialogo.current?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 5L19 19M19 5L5 19" />
          </svg>
        </button>

        <div className="galeria">
          <Imagen carro={carro} galeria />
          {carro.fotos.length === 0 && <p className="nota">Dibujo de referencia. Pide las fotos al predio.</p>}
        </div>

        <div className="detalle">
          <h2 id="titulo-carro">
            {carro.marca} {carro.modelo} {carro.anio}
          </h2>
          <p className="precio">{fmtPrecio(carro.precio)}</p>
          {carro.descripcion && <p>{carro.descripcion}</p>}
          <dl>
            {datos.map(([nombre, valor]) => (
              <div key={nombre}>
                <dt>{nombre}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
          {carro.vendido ? (
            <p className="nota">Este carro ya se vendió.</p>
          ) : (
            predio.whatsapp && (
              <a className="boton" href={enlaceWhatsapp(predio.whatsapp, mensajeDe(carro, window.location.origin))} target="_blank" rel="noopener noreferrer">
                Preguntar por WhatsApp
              </a>
            )
          )}
        </div>

        {!carro.vendido && <Cuotas precio={carro.precio} tasa={predio.tasa} />}
      </div>
    </dialog>
  )
}
