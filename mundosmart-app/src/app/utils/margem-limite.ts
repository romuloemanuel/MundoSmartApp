/** Piso de venda: 10% acima do que a loja pagou. Entrou a 3000, o mínimo é 3300. */
export const MARGEM_LIMITE_PERCENTUAL = 10;

export function precoMargemLimite(valorPago?: number | null, percentual = MARGEM_LIMITE_PERCENTUAL): number | null {
  const pago = Number(valorPago);
  if (!(pago > 0) || !Number.isFinite(pago)) return null;
  const taxa = Math.max(0, Number(percentual) || 0) / 100;
  return Math.round(pago * (1 + taxa) * 100) / 100;
}
