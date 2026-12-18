import { OrderItemStatus } from '../orders/domain/order.enums';
import { isReviewableOrderLine, resolveReviewSellerSnapshot } from './product-review.service';

describe('product review purchase ownership', () => {
  it('allows a delivered line that has not been fully returned', () => {
    expect(isReviewableOrderLine('delivered', {
      quantityMilli: 2000, deliveredQuantityMilli: 2000, returnedQuantityMilli: 0, lineStatus: OrderItemStatus.FULFILLED,
    })).toBe(true);
  });

  it('does not allow cancelled or fully returned lines', () => {
    expect(isReviewableOrderLine('delivered', {
      quantityMilli: 1000, deliveredQuantityMilli: 1000, returnedQuantityMilli: 1000, lineStatus: OrderItemStatus.RETURNED,
    })).toBe(false);
    expect(isReviewableOrderLine('delivered', {
      quantityMilli: 1000, deliveredQuantityMilli: 0, returnedQuantityMilli: 0, lineStatus: OrderItemStatus.CANCELLED,
    })).toBe(false);
  });

  it('requires delivered quantity for a partially delivered order', () => {
    expect(isReviewableOrderLine('partially_delivered', {
      quantityMilli: 2000, deliveredQuantityMilli: 1000, returnedQuantityMilli: 0, lineStatus: OrderItemStatus.PARTIALLY_FULFILLED,
    })).toBe(true);
    expect(isReviewableOrderLine('partially_delivered', {
      quantityMilli: 2000, deliveredQuantityMilli: 0, returnedQuantityMilli: 0, lineStatus: OrderItemStatus.PENDING,
    })).toBe(false);
  });

  it('takes the seller identity from the immutable order snapshot', () => {
    expect(resolveReviewSellerSnapshot({
      type: 'producer', id: '507f1f77bcf86cd799439011', name: 'تولیدکننده الف',
    })).toEqual({
      sellerType: 'producer', sellerId: '507f1f77bcf86cd799439011', sellerName: 'تولیدکننده الف',
    });
  });

  it('does not guess the seller type for an ambiguous legacy order', () => {
    expect(resolveReviewSellerSnapshot({
      id: '507f1f77bcf86cd799439011', name: 'فروشنده',
    })).toBeNull();
  });
});
