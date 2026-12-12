export function multiplyMinorByQuantityMilli(
  unitPriceMinor: number,
  quantityMilli: number,
): number {
  if (!Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 0) {
    throw new Error('Unit price must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(quantityMilli) || quantityMilli < 1) {
    throw new Error('Quantity in milli-units must be a positive safe integer.');
  }

  const result = (BigInt(unitPriceMinor) * BigInt(quantityMilli) + 500n) / 1000n;
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Calculated line amount exceeds the safe integer range.');
  }
  return Number(result);
}

export function sumMinorAmounts(values: number[]): number {
  let total = 0n;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('Monetary values must be non-negative safe integers.');
    }
    total += BigInt(value);
  }
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Calculated order amount exceeds the safe integer range.');
  }
  return Number(total);
}
