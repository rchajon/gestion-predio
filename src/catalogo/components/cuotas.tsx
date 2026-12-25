import { useState } from 'react'
import { calcularCuota } from '../lib/cuotas'
import { fmtPrecio } from '../lib/formato'

const PLAZOS = [12, 24, 36, 48, 60]

export function Cuotas({ precio, tasa }: { precio: number; tasa: number }) {
  const [porcentaje, setPorcentaje] = useState(20)
  const [meses, setMeses] = useState(48)
  const { cuota, enganche } = calcularCuota({ precio, enganche: porcentaje / 100, meses, tasa })

  return (
    <section className="cuotas" aria-label="Calculadora de cuotas">
      <p className="cuota">
        <strong>{fmtPrecio(cuota)}</strong> al mes, aproximado
      </p>
      <label>
        <span>
          Enganche de {porcentaje}%: <b>{fmtPrecio(enganche)}</b>
        </span>
        <input type="range" min={0} max={70} step={5} value={porcentaje} onChange={(e) => setPorcentaje(Number(e.target.value))} />
      </label>
      <label>
        <span>Plazo</span>
        <select value={meses} onChange={(e) => setMeses(Number(e.target.value))}>
          {PLAZOS.map((p) => (
            <option key={p} value={p}>
              {p} meses
            </option>
          ))}
        </select>
      </label>
      <p className="nota">Calculado con una tasa de {Math.round(tasa * 1000) / 10}% anual. No incluye seguro ni gastos.</p>
    </section>
  )
}
