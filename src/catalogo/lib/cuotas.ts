export interface Credito {
  precio: number
  /** Parte del precio que se paga al inicio: 0.2 es 20 % */
  enganche: number
  meses: number
  /** Tasa anual: 0.16 es 16 % */
  tasa: number
}

/** Cuota nivelada (sistema francés). Con tasa 0 el saldo se reparte en partes iguales. */
export function calcularCuota({ precio, enganche, meses, tasa }: Credito) {
  const inicial = Math.round(precio * enganche)
  const saldo = precio - inicial
  const mensual = tasa / 12
  const cuota = mensual === 0 ? saldo / meses : (saldo * mensual) / (1 - (1 + mensual) ** -meses)
  return { enganche: inicial, saldo, cuota: Math.round(cuota) }
}
