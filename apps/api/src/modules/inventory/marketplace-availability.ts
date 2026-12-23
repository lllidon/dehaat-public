// Shared rules for the website feed and the panel's availability display.
export function retailMarketplacePrice(product: any, now = new Date()) {
  if (String(product.currencyCode || '').toUpperCase() !== 'IRR') return undefined;
  return (product.prices ?? []).filter((price: any) =>
    price.tierCode === 'retail' && Number.isSafeInteger(Number(price.amountMinor)) && Number(price.amountMinor) > 0 &&
    !price.customerId && !price.warehouseId && Number(price.minQuantity ?? 0) <= 1 &&
    (price.maxQuantity == null || Number(price.maxQuantity) >= 1) &&
    (!price.effectiveFrom || new Date(price.effectiveFrom) <= now) &&
    (!price.effectiveTo || new Date(price.effectiveTo) > now))
    .sort((a: any, b: any) => Number(b.priority ?? 0) - Number(a.priority ?? 0) ||
      Number(b.minQuantity ?? 0) - Number(a.minQuantity ?? 0))[0];
}

export function marketplaceAvailability(product: any, availableStock: number, now = new Date()) {
  if (product.isActive !== true || product.archivedAt) return { status: 'disabled', reason: 'کالا غیرفعال است.' };
  if (!product.coreProductId || !['1', '2', '3', '4'].includes(String(product.coreQualityCode))) {
    return { status: 'unmatched', reason: 'تطابق کالا و کیفیت دهات را ثبت کنید.' };
  }
  if (!retailMarketplacePrice(product, now)) return { status: 'no_price', reason: 'قیمت خرده‌فروشی معتبر ریالی تعریف نشده است.' };
  if (!Number.isFinite(availableStock) || availableStock <= 0) return { status: 'no_stock', reason: 'موجودی قابل فروش در انبار فعال وجود ندارد.' };
  return { status: 'available', reason: null };
}
