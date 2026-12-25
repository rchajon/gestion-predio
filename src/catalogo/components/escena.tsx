import { fmtPrecio } from '../lib/formato'
import type { Carro } from '../tipos'
import { Dibujo } from './dibujo'
import { EnlaceCarro } from './enlace'

const ANCHO = 1400
const BANDERINES = ['#e23b2e', '#ffc928', '#ffffff', '#1f5fae']

/** Altura de un cordón que cuelga entre dos postes; t va de 0 a 1. */
const alturaDe = (y: number, caida: number, t: number) => y + caida * 4 * t * (1 - t)

function Cordon({ y, caida, piezas, desfase, noche }: { y: number; caida: number; piezas: number; desfase: number; noche: boolean }) {
  return (
    <g>
      <path
        d={`M0 ${y}Q${ANCHO / 2} ${y + caida * 2} ${ANCHO} ${y}`}
        fill="none"
        stroke={noche ? '#3a4a5c' : '#0c1218'}
        strokeOpacity={noche ? 1 : 0.45}
        strokeWidth="1.5"
      />
      {Array.from({ length: piezas }, (_, i) => {
        const centro = (i + 0.5) / piezas
        if (noche) return <circle key={i} className="foco" cx={centro * ANCHO} cy={alturaDe(y, caida, centro) + 7} r="5" />
        const izq = (i + 0.12) / piezas
        const der = (i + 0.88) / piezas
        return (
          <path
            key={i}
            d={`M${izq * ANCHO} ${alturaDe(y, caida, izq)}L${der * ANCHO} ${alturaDe(y, caida, der)}L${centro * ANCHO + 3} ${alturaDe(y, caida, centro) + 30}Z`}
            fill={BANDERINES[(i + desfase) % BANDERINES.length]}
          />
        )
      })}
    </g>
  )
}

/** Los adornos del predio: banderines de día y focos de noche. */
export function Adornos({ noche }: { noche: boolean }) {
  return (
    <svg className="adornos" viewBox={`0 0 ${ANCHO} 110`} preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <Cordon y={-22} caida={40} piezas={noche ? 22 : 30} desfase={0} noche={noche} />
      <Cordon y={14} caida={24} piezas={noche ? 22 : 30} desfase={2} noche={noche} />
    </svg>
  )
}

/** La primera fila del predio: los recién ingresados, con el precio pintado en el vidrio. */
export function Escena({ carros }: { carros: Carro[] }) {
  return (
    <div className="escena">
      <svg className="paisaje" viewBox="0 0 1400 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path
          className="lejano"
          d="M620 300C770 262 850 138 902 96L922 93C940 118 962 138 984 146C1008 128 1026 104 1040 82L1062 80C1112 146 1200 262 1370 300Z"
        />
        <g className="humo">
          <ellipse cx="1052" cy="66" rx="15" ry="10" />
          <ellipse cx="1072" cy="50" rx="21" ry="13" />
          <ellipse cx="1102" cy="34" rx="28" ry="15" />
        </g>
        <path className="cercano" d="M-80 300C130 266 262 112 326 62L356 60C420 112 548 262 780 300Z" />
        <path className="cercano-luz" d="M326 62L356 60C366 68 378 79 390 91C360 130 330 210 300 300H-80C130 266 262 112 326 62Z" />
        <path className="colina" d="M0 262C160 226 330 268 520 250C740 228 900 270 1090 246C1220 230 1330 246 1400 256V300H0Z" />
      </svg>
      <div className="suelo" />
      <ul className="primera-fila">
        {carros.map((c) => (
          <li key={c.id}>
            <EnlaceCarro id={c.id}>
              <Dibujo tipo={c.tipo} color={c.color} pintado={fmtPrecio(c.precio)} />
              <span>
                {c.marca} {c.modelo} <b>{c.anio}</b>
              </span>
            </EnlaceCarro>
          </li>
        ))}
      </ul>
    </div>
  )
}
