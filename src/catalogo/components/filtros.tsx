import { useState } from 'react'
import { hayFiltros, SIN_FILTROS, type Filtros, type Orden } from '../lib/filtros'
import { fmtPrecio, TIPOS } from '../lib/formato'
import type { Caja, Tipo } from '../tipos'

const ORDENES: { valor: Orden; etiqueta: string }[] = [
  { valor: 'recientes', etiqueta: 'Recién ingresados' },
  { valor: 'precio-asc', etiqueta: 'Precio: menor a mayor' },
  { valor: 'precio-desc', etiqueta: 'Precio: mayor a menor' },
  { valor: 'anio', etiqueta: 'Más nuevos' },
  { valor: 'km', etiqueta: 'Menos kilómetros' },
]

interface Props {
  filtros: Filtros
  marcas: string[]
  tope: number
  onCambio: (f: Filtros) => void
}

export function BarraFiltros({ filtros, marcas, tope, onCambio }: Props) {
  const [abierto, setAbierto] = useState(false)
  const cambiar = (parcial: Partial<Filtros>) => onCambio({ ...filtros, ...parcial })
  const limite = filtros.precioMaximo ?? tope

  return (
    <form className="filtros" role="search" aria-label="Filtrar carros" onSubmit={(e) => e.preventDefault()}>
      <label className="buscar">
        <span>Buscar</span>
        <input type="search" placeholder="Marca, modelo o año" value={filtros.texto} onChange={(e) => cambiar({ texto: e.target.value })} />
      </label>
      <button type="button" className="alternar" aria-expanded={abierto} aria-controls="mas-filtros" onClick={() => setAbierto(!abierto)}>
        {abierto ? 'Ocultar filtros' : 'Más filtros'}
      </button>

      <div id="mas-filtros" className={abierto ? 'mas abierto' : 'mas'}>
        <label>
          <span>Tipo</span>
          <select value={filtros.tipo} onChange={(e) => cambiar({ tipo: e.target.value as Tipo | '' })}>
            <option value="">Todos</option>
            {TIPOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Marca</span>
          <select value={filtros.marca} onChange={(e) => cambiar({ marca: e.target.value })}>
            <option value="">Todas</option>
            {marcas.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Caja</span>
          <select value={filtros.caja} onChange={(e) => cambiar({ caja: e.target.value as Caja | '' })}>
            <option value="">Todas</option>
            <option>Mecánica</option>
            <option>Automática</option>
          </select>
        </label>
        <label className="hasta">
          <span>
            Hasta <b>{fmtPrecio(limite)}</b>
          </span>
          <input
            type="range"
            min={Math.min(50_000, tope)}
            max={tope}
            step={5_000}
            value={limite}
            onChange={(e) => cambiar({ precioMaximo: Number(e.target.value) >= tope ? null : Number(e.target.value) })}
          />
        </label>
        <label className="ordenar">
          <span>Ordenar</span>
          <select value={filtros.orden} onChange={(e) => cambiar({ orden: e.target.value as Orden })}>
            {ORDENES.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hayFiltros(filtros) && (
        <button type="button" className="quitar" onClick={() => onCambio({ ...SIN_FILTROS, orden: filtros.orden })}>
          Quitar filtros
        </button>
      )}
    </form>
  )
}
