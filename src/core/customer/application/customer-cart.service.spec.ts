import { CustomerCartService } from './customer-cart.service';

describe('CustomerCartService guest-cart migration', () => {
  const availableProductId = '507f1f77bcf86cd799439011';
  const unavailableProductId = '507f1f77bcf86cd799439012';

  function createService() {
    const products = {
      find: jest.fn().mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue([{
            _id: availableProductId,
            baseUnitCode: 'kg',
            alternativeUnitCodes: ['g'],
          }]),
        }),
      }),
    };
    return new CustomerCartService({} as never, products as never);
  }

  const guestItems = [
    { productId: availableProductId, unitCode: 'kg', quantity: 2, qualityCode: '1' },
    { productId: unavailableProductId, unitCode: 'kg', quantity: 1, qualityCode: '2' },
  ];

  it('keeps strict validation for explicit cart replacement', async () => {
    const service = createService();

    await expect((service as any).normalizeItems(guestItems)).rejects.toThrow(
      'یکی از محصولات سبد دیگر فعال یا قابل عرضه نیست؛ سبد را به‌روزرسانی کنید.',
    );
  });

  it('skips only unavailable products while merging a guest cart', async () => {
    const service = createService();

    const result = await (service as any).normalizeItems(guestItems, { skipUnavailable: true });

    expect(result.skippedUnavailableCount).toBe(1);
    expect(result.items).toHaveLength(1);
    expect(String(result.items[0].productId)).toBe(availableProductId);
    expect(result.items[0].quantity).toBe(2);
  });
});
