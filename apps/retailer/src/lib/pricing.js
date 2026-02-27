// Compute unit price for a product given 24K gold rate per gram.
// If product has selling_price set, use that; else gold value + making charge.
const KARAT_MULT = { '24K': 1, '22K': 0.916, '18K': 0.75, '14K': 0.583 }

export function getUnitPrice(product, goldRate24KPerGm) {
  if (!product) return 0
  const fixed = Number(product.selling_price)
  if (Number.isFinite(fixed) && fixed > 0) return Math.round(fixed)
  if (goldRate24KPerGm == null) return 0
  const mult = KARAT_MULT[product.karat] ?? 0.916
  const metalValue = (Number(product.net_weight_gm) || 0) * goldRate24KPerGm * mult
  const making = Number(product.making_charge) || 0
  return Math.round(metalValue + making)
}
