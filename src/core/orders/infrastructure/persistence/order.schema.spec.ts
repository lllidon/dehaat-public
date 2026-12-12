import {
  OrderCreationJobSchema,
  OrderCounterSchema,
  OrderItemSchema,
  OrderMetaSchema,
  OrderSchema,
} from './order.schema';

describe('Marketplace order persistence contracts', () => {
  it('keeps order headers, line items and metadata in separate collections', () => {
    expect(OrderSchema.options.collection).toBe('orders');
    expect(OrderItemSchema.options.collection).toBe('order_items');
    expect(OrderMetaSchema.options.collection).toBe('orderMeta');
    expect(OrderCounterSchema.options.collection).toBe('order_counters');
    expect(OrderCreationJobSchema.options.collection).toBe('order_creation_jobs');
  });

  it('enforces a globally unique Dehaat order code and idempotency key', () => {
    const indexes = OrderSchema.indexes();
    expect(indexes.some(([keys, options]) => keys.orderCode === 1 && options?.unique === true)).toBe(true);
    expect(indexes.some(([keys, options]) => keys.idempotencyKey === 1 && options?.unique === true)).toBe(true);
  });

  it('enforces unique order line numbers by the canonical order code', () => {
    const indexes = OrderItemSchema.indexes();
    expect(indexes.some(([keys, options]) => keys.orderCode === 1 && keys.lineNo === 1 && options?.unique === true)).toBe(true);
  });

  it('scopes Business-local order identifiers to their tenant and idempotency to source system', () => {
    const orderIndexes = OrderSchema.indexes();
    expect(orderIndexes.some(([keys, options]) => keys.sellerTenantId === 1 && keys.businessOrderCode === 1 && options?.unique === true)).toBe(true);
    expect(orderIndexes.some(([keys, options]) => keys.sourceSystem === 1 && keys.sellerTenantId === 1 && keys.sourceOrderId === 1 && options?.unique === true)).toBe(true);
  });

  it('keeps one state snapshot per order and unique idempotent events', () => {
    const indexes = OrderMetaSchema.indexes();
    expect(indexes.some(([keys, options]) => keys.orderCode === 1 && options?.unique === true && options?.partialFilterExpression?.recordType === 'state')).toBe(true);
    expect(indexes.some(([keys, options]) => keys.idempotencyKey === 1 && options?.unique === true && options?.partialFilterExpression?.recordType === 'event')).toBe(true);
  });
});
