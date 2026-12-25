import { useId } from 'react'
import { normalizar } from '../lib/formato'
import type { Tipo } from '../tipos'
/**
 * Siluetas de perfil para los carros que todavía no tienen fotos.
 * Son genéricas a propósito: dicen el tipo y el color, no un modelo en particular.
 */
interface Silueta {
  carroceria: string
  vidrios: string[]
  lineas: string[]
  manijas: [number, number][]
  silvin: string
  stop: string
  espejo: [number, number]
  ruedas: [number, number]
  radio: number
  faldon?: string
}

const SILUETAS: Record<Tipo, Silueta> = {
  Sedán: {
    carroceria:
      'M13 97C11 88 12 79 16 72L21 62C36 57 54 55 70 54C86 43 102 34 124 31.5C148 29 172 29.5 187 33.5C205 40 219 49 233 58C260 60 285 65 298 73C305 78 307 85 307 92L306 99C305 103 301 104 297 104L271 104A25 25 0 0 0 221 104L97 104A25 25 0 0 0 47 104L22 104C16 104 14 101 13 97Z',
    vidrios: ['M84 55C97 45 108 38.5 127 36.5L150 35L150 56.5Z', 'M155.5 34.8C170 34.4 179 35.4 187 38.4C199 44 209 50.5 219 58L155.5 56.6Z'],
    lineas: ['M152.8 57V97', 'M99 57C97 70 98 84 104 95', 'M215 59L212 97', 'M20 71C100 66 210 69 297 80'],
    manijas: [
      [128, 65],
      [186, 66],
    ],
    silvin: 'M279 70C291 71 300 75 304 82L289 81C283 79 279 75 279 70Z',
    stop: 'M16.5 70L33 65L32 76L14 81Z',
    espejo: [209, 55],
    ruedas: [72, 246],
    radio: 20.5,
  },
  Hatchback: {
    carroceria:
      'M35 95C32 82 35 67 42 56C50 42 62 32.5 84 29.5C116 24.5 150 25.5 170 30.5C190 37 206 48 221 57.5C245 59.5 265 63.5 277 71.5C284 77 286 85 286 93C286 100 282 103.5 276 103.5L265 103.5A24.5 24.5 0 0 0 216 103.5L109 103.5A24.5 24.5 0 0 0 60 103.5L44 103.5C39 103.5 36 100 35 95Z',
    vidrios: ['M57 55C64 43 72 37.5 87 35.5L119 33L119 56.5Z', 'M124.5 32.8C146 31.5 159 32.5 169 36C185 42.5 197 50.5 207 58.5L124.5 56.6Z'],
    lineas: ['M121.8 57V97', 'M203 59L200 97', 'M40 70C110 65 200 68 280 79'],
    manijas: [
      [96, 66],
      [176, 66],
    ],
    silvin: 'M257 67C269 68 279 72 283 80L268 79C261 77 257 73 257 67Z',
    stop: 'M41 58L53 57L50 74L37 77C36 70 38 63 41 58Z',
    espejo: [197, 55],
    ruedas: [84.5, 240.5],
    radio: 20,
  },
  SUV: {
    carroceria:
      'M15 94C12 80 13 62 19 46C23 35 31 27.5 44 25C80 20 141 19 169 22.5C187 26.5 207 42 221 53C251 55 283 59 299 67C307 72 309 82 309 91C309 98 306 101 300 101L277 101A27.5 27.5 0 0 0 222 101L98 101A27.5 27.5 0 0 0 43 101L24 101C18 101 16 98 15 94Z',
    vidrios: [
      'M35 50C38 40 43 34 52 32L84 29.5L84 51Z',
      'M89.5 29.2L133 28L133 52L89.5 51.2Z',
      'M138.5 28C157 27.5 165 28.5 171 31.5C185 38.5 197 46.5 207 54.5L138.5 52.2Z',
    ],
    lineas: ['M136 53V94', 'M87 52C85 66 88 80 95 92', 'M206 55L204 94', 'M18 64C100 60 210 63 300 74'],
    manijas: [
      [113, 61],
      [178, 62],
    ],
    silvin: 'M281 63.5C293 65 303 69 306 77L291 76C284 74 281 70 281 63.5Z',
    stop: 'M18.5 50L31 49L28 66L14 68C14.5 61 16 55 18.5 50Z',
    espejo: [197, 51],
    ruedas: [70.5, 249.5],
    radio: 23,
    faldon: 'M14 88L309 88C309 98 306 101 300 101L24 101C17 101 15 96 14 88Z',
  },
  Pickup: {
    carroceria:
      'M9 92L9 59C9 56 11 54 14 54L103 54L107 27C108 23 111 21 115 20.5C145 17.5 178 18 193 22.5C206 29.5 217 41.5 225 51.5C255 52.5 285 56.5 301 62.5C308 66.5 310 76 310 89C310 97 307 100 301 100L282 100A28.5 28.5 0 0 0 225 100L96 100A28.5 28.5 0 0 0 39 100L15 100C11 100 9 97 9 92Z',
    vidrios: [
      'M112.5 50.5L115.5 30C116 28 117.5 27 119.5 26.7L155 24.8L155 50.5Z',
      'M161 24.6C178 24.3 187 25.3 192 28.3C203 36 209.5 43 215.5 50.8L161 50.5Z',
    ],
    lineas: ['M104.5 54V93', 'M158 51V93', 'M214 52L212 93', 'M13 61H101', 'M12 76C110 73 220 73 305 80'],
    manijas: [
      [133, 60],
      [188, 60],
    ],
    silvin: 'M283 59.5C295 61 304 65 307 74L292 73C286 71 283 66 283 59.5Z',
    stop: 'M9 60H20V80H9Z',
    espejo: [207, 48.5],
    ruedas: [67.5, 253.5],
    radio: 24,
    faldon: 'M9 90L310 90C310 97 307 100 301 100L15 100C11 100 9 96 9 90Z',
  },
  Microbús: {
    carroceria:
      'M13 94L13 27C13 19 18 14.5 28 14L214 12.5C232 12.5 246 18 257 30C268 45 280 56 292 62.5C302 68 307 76 307 87L307 95C307 100 304 103 298 103L279 103A26 26 0 0 0 227 103L100 103A26 26 0 0 0 48 103L22 103C16 103 13 100 13 94Z',
    vidrios: ['M28 26H76V52H28Z', 'M82 26H132V52H82Z', 'M138 26H188V52H138Z', 'M196 26L225 26C238 27.5 246 33.5 254 44.5L261 55L196 55Z'],
    lineas: ['M135 20V95', 'M192 20V95', 'M247 56L240 74', 'M15 66C110 64 210 66 304 78'],
    manijas: [
      [126, 61],
      [200, 63],
    ],
    silvin: 'M287 66C297 69 303 75 305 83L292 82C287 78 286 72 287 66Z',
    stop: 'M13 56H21V78H13Z',
    espejo: [252, 47],
    ruedas: [74, 253],
    radio: 20.5,
  },
}
const PINTURAS: Record<string, string> = {
  blanco: '#f4f5f2',
  gris: '#8b949b',
  plateado: '#c3cacf',
  negro: '#2a2d31',
  rojo: '#d5322b',
  azul: '#2467b3',
  verde: '#3f7d5b',
  amarillo: '#f3bf23',
  vino: '#7c2338',
  beige: '#cdbb98',
  anaranjado: '#e8742a',
  naranja: '#e8742a',
  cafe: '#6d4a34',
}
interface Props {
  tipo: Tipo
  color: string
  /** Hand-painted price on the vidrios, like the windshields at a real lot. */
  pintado?: string
}

export function Dibujo({ tipo, color, pintado }: Props) {
  const id = useId()
  const s = SILUETAS[tipo]
  const pintura = PINTURAS[normalizar(color).split(' ')[0]] ?? PINTURAS.gris
  const eje = 118 - s.radio
  return (
    <svg viewBox="0 0 320 126" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${id}carroceria`}>
          <path d={s.carroceria} />
        </clipPath>
        <linearGradient id={`${id}vidrios`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#5d7f90" />
          <stop offset="1" stopColor="#1d2d38" />
        </linearGradient>
        <linearGradient id={`${id}brillo`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.62" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.38" />
        </linearGradient>
      </defs>

      <ellipse cx="160" cy="118" rx="150" ry="6" fill="#0c1218" opacity="0.32" />
      {s.ruedas.map((x) => (
        <circle key={x} cx={x} cy={eje} r={s.radio + 3} fill="#14171a" />
      ))}

      <path d={s.carroceria} fill={pintura} />
      <g clipPath={`url(#${id}carroceria)`}>
        {s.faldon && <path d={s.faldon} fill="#25292d" />}
        <rect x="0" y="10" width="320" height="96" fill={`url(#${id}brillo)`} />
        {s.lineas.map((d) => (
          <path key={d} d={d} fill="none" stroke="#0c1218" strokeOpacity="0.3" strokeWidth="1.1" />
        ))}
        <path className="silvin" d={s.silvin} fill="#eef6f9" stroke="#0c1218" strokeOpacity="0.35" />
        <path d={s.stop} fill="#b3201a" stroke="#0c1218" strokeOpacity="0.25" />
      </g>
      <path d={s.carroceria} fill="none" stroke="#0c1218" strokeOpacity="0.28" strokeWidth="1.2" />

      {s.vidrios.map((d) => (
        <path key={d} d={d} fill={`url(#${id}vidrios)`} stroke="#0c1218" strokeOpacity="0.55" strokeWidth="1.4" strokeLinejoin="round" />
      ))}
      {s.manijas.map(([x, y]) => (
        <rect key={x} x={x} y={y} width="13" height="2.6" rx="1.3" fill="#0c1218" opacity="0.45" />
      ))}
      <path d={`M${s.espejo[0]} ${s.espejo[1]}q8 -7 13 -3v7h-10z`} fill={pintura} stroke="#0c1218" strokeOpacity="0.4" />

      {s.ruedas.map((x) => (
        <g key={x} transform={`translate(${x} ${eje})`}>
          <circle r={s.radio} fill="#1b1e21" />
          <circle r={s.radio * 0.66} fill="#cfd5d9" />
          <circle r={s.radio * 0.56} fill="#7d868d" />
          {[0, 72, 144, 216, 288].map((angulo) => (
            <path key={angulo} transform={`rotate(${angulo})`} d={`M-2.6 0L-3.8 ${-s.radio * 0.6}H3.8L2.6 0Z`} fill="#dfe4e7" />
          ))}
          <circle r={s.radio * 0.16} fill="#3a4046" />
        </g>
      ))}

      {pintado && (
        <text
          className="pintado"
          x={PRECIO_EN[tipo][0]}
          y={PRECIO_EN[tipo][1]}
          textAnchor="middle"
          transform={`rotate(-3 ${PRECIO_EN[tipo][0]} ${PRECIO_EN[tipo][1]})`}
        >
          {pintado}
        </text>
      )}
    </svg>
  )
}

const PRECIO_EN: Record<Tipo, [number, number]> = {
  Sedán: [152, 55],
  Hatchback: [130, 55],
  SUV: [120, 50],
  Pickup: [162, 49],
  Microbús: [132, 48],
}
