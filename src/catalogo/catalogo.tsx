import { useEffect, useMemo, useState } from 'react'
import { Adornos, Escena } from './components/escena'
import { Ficha } from './components/ficha'
import { BarraFiltros } from './components/filtros'
import { Tarjeta } from './components/tarjeta'
import { usePublicado } from './hooks/publicado'
import { irA, useRuta } from './hooks/ruta'
import { enlaceWhatsapp, idDeRuta } from './lib/enlaces'
import { filtrar, marcasDe, SIN_FILTROS, topeDePrecio } from './lib/filtros'
import { contarCarros, fmtPrecio } from './lib/formato'

export function Catalogo() {
  const { origen, predio, carros } = usePublicado()
  const [filtros, setFiltros] = useState(SIN_FILTROS)
  const id = idDeRuta(useRuta())
  const tema = predio?.tema ?? 'noche'

  const disponibles = useMemo(() => carros.filter((c) => !c.vendido), [carros])
  const recientes = useMemo(() => filtrar(disponibles, SIN_FILTROS).slice(0, 4), [disponibles])
  const visibles = useMemo(() => filtrar(carros, filtros), [carros, filtros])
  const nuevos = new Set(recientes.slice(0, 3).map((c) => c.id))
  const precios = disponibles.map((c) => c.precio)

  const abierto = id ? carros.find((c) => c.id === id) : undefined
  const titulo = abierto && predio ? `${abierto.marca} ${abierto.modelo} ${abierto.anio} · ${predio.nombre}` : predio?.nombre

  useEffect(() => {
    document.documentElement.dataset.tema = tema
  }, [tema])
  useEffect(() => {
    if (titulo) document.title = titulo
  }, [titulo])

  return (
    <>
      <header className="portada">
        <Adornos noche={tema === 'noche'} />
        <div className="barra">
          <p className="rotulo">{predio?.nombre}</p>
          <p className="horario">
            {predio?.horario}
            <br />
            {predio?.direccion}
          </p>
          {predio?.whatsapp && (
            <a className="boton" href={enlaceWhatsapp(predio.whatsapp, 'Hola, vi su catálogo en línea.')}>
              WhatsApp
            </a>
          )}
        </div>
        <div className="titular">
          <h1>
            {origen === 'cargando'
              ? 'Cargando el inventario…'
              : origen === 'error'
                ? 'Catálogo de carros'
                : `${contarCarros(disponibles.length)} ${disponibles.length === 1 ? 'disponible' : 'disponibles'}`}
          </h1>
          {precios.length > 0 && (
            <p>
              Desde {fmtPrecio(Math.min(...precios))} hasta {fmtPrecio(Math.max(...precios))}. Toca un carro para ver su ficha.
            </p>
          )}
        </div>
        <Escena carros={recientes} />
      </header>

      <main>
        {predio && id && !abierto && (
          <p className="vacio" role="status">
            Ese carro ya no está en el catálogo. Estos son los que hay.
          </p>
        )}
        {origen === 'error' ? (
          <p className="vacio">No se pudo cargar el inventario. Vuelve a intentarlo en unos minutos.</p>
        ) : (
          <>
            {carros.length > 0 && (
              <div className="franja">
                <BarraFiltros filtros={filtros} marcas={marcasDe(carros)} tope={topeDePrecio(carros)} onCambio={setFiltros} />
              </div>
            )}
            <section className="lista" aria-label="Catálogo">
              <p className="conteo" role="status">
                {visibles.length === carros.length ? `${contarCarros(carros.length)} en el predio` : `${visibles.length} de ${contarCarros(carros.length)}`}
                {origen === 'guardado' && ' · Mostrando la última copia guardada'}
              </p>
              {visibles.length > 0 ? (
                <div className="cuadricula">
                  {visibles.map((c) => (
                    <Tarjeta key={c.id} carro={c} nuevo={nuevos.has(c.id)} />
                  ))}
                </div>
              ) : (
                <p className="vacio">
                  {origen === 'cargando'
                    ? ''
                    : carros.length === 0
                      ? 'Todavía no hay carros publicados.'
                      : 'Ningún carro cumple con todo. Sube el precio máximo o quita un filtro.'}
                </p>
              )}
            </section>
          </>
        )}
      </main>

      <footer>
        <div>
          <p className="rotulo">{predio?.nombre}</p>
          <p>
            {predio?.direccion}
            <br />
            {predio?.horario}
          </p>
        </div>
        {predio?.ejemplo && <p className="nota">Demostración: el predio, los carros y los precios son inventados.</p>}
      </footer>

      {abierto && predio && <Ficha key={abierto.id} carro={abierto} predio={predio} onCerrar={() => irA('/')} />}
    </>
  )
}
