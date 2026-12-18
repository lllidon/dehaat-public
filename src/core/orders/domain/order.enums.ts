export enum OrderChannel {
  B2C = 'b2c',
  BUSINESS = 'business',
  TRADE = 'trade',
}

export enum OrderSourceSystem {
  B2C = 'dehaat-b2c',
  BUSINESS = 'dehaat-business',
  TRADE = 'dehaat-trade',
  CORE_PANEL = 'core-panel',
  LOGISTICS = 'dehaat-logistics',
  SERVICE_PROVIDER = 'dehaat-service',
}

export enum OrderPaymentMethod {
  ONLINE = 'online',
  WALLET = 'wallet',
  PAY_ON_DELIVERY = 'pay_on_delivery',
  BANK_TRANSFER = 'bank_transfer',
  CREDIT = 'credit',
  MIXED = 'mixed',
  OTHER = 'other',
}

export enum OrderPaymentTerms {
  PREPAID = 'prepaid',
  PAY_ON_DELIVERY = 'pay_on_delivery',
  AFTER_DELIVERY = 'after_delivery',
  CREDIT_TERMS = 'credit_terms',
}

export enum OrderFulfillmentMode {
  DELIVERY = 'delivery',
  PICKUP = 'pickup',
  DIGITAL = 'digital',
  SERVICE = 'service',
}

export enum OrderShippingMethod {
  // Legacy value retained for existing orders and integrations.
  PLATFORM_LOGISTICS = 'platform_logistics',
  PLATFORM_EXPRESS = 'platform_express',
  PLATFORM_SHARED = 'platform_shared',
  PLATFORM_WEEKLY = 'platform_weekly',
  SELLER_DELIVERY = 'seller_delivery',
  CUSTOMER_PICKUP = 'customer_pickup',
  THIRD_PARTY = 'third_party',
}

export enum OrderItemStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  PREPARING = 'preparing',
  READY = 'ready',
  PARTIALLY_FULFILLED = 'partially_fulfilled',
  FULFILLED = 'fulfilled',
  CANCELLED = 'cancelled',
  RETURNED = 'returned',
}

export enum OrderBuyerType {
  CUSTOMER = 'customer',
  ORGANIZATION = 'organization',
  GUEST = 'guest',
}

export enum OrderCreationStatus {
  CREATING = 'creating',
  READY = 'ready',
  FAILED = 'failed',
}

export enum OrderCreationJobStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
}

export enum OrderMetaRecordType {
  STATE = 'state',
  EVENT = 'event',
}

export enum OrderMetaScope {
  ORDER = 'order',
  PAYMENT = 'payment',
  FULFILLMENT = 'fulfillment',
  SHIPMENT = 'shipment',
  REFUND = 'refund',
}

export enum OrderMetaProcessingStatus {
  PENDING = 'pending',
  APPLIED = 'applied',
  REJECTED = 'rejected',
}

export enum OrderStatus {
  PENDING_ACCEPTANCE = 'pending_acceptance',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  PREPARING = 'preparing',
  READY_FOR_DISPATCH = 'ready_for_dispatch',
  IN_FULFILLMENT = 'in_fulfillment',
  PARTIALLY_DELIVERED = 'partially_delivered',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  RETURN_REQUESTED = 'return_requested',
  RETURNED = 'returned',
  CLOSED = 'closed',
}

export enum OrderPaymentStatus {
  PENDING = 'pending',
  AUTHORIZED = 'authorized',
  PARTIALLY_PAID = 'partially_paid',
  PAID = 'paid',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  PARTIALLY_REFUNDED = 'partially_refunded',
  REFUNDED = 'refunded',
}

export enum OrderFulfillmentStatus {
  NOT_STARTED = 'not_started',
  ACCEPTED = 'accepted',
  PREPARING = 'preparing',
  READY = 'ready',
  PARTIALLY_FULFILLED = 'partially_fulfilled',
  FULFILLED = 'fulfilled',
}

export enum OrderShipmentStatus {
  NOT_READY = 'not_ready',
  READY = 'ready',
  ASSIGNED = 'assigned',
  PICKED_UP = 'picked_up',
  IN_TRANSIT = 'in_transit',
  PARTIALLY_DELIVERED = 'partially_delivered',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  RETURNED = 'returned',
}

export enum OrderRefundStatus {
  NOT_REQUESTED = 'not_requested',
  REQUESTED = 'requested',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PROCESSING = 'processing',
  PARTIALLY_REFUNDED = 'partially_refunded',
  REFUNDED = 'refunded',
  FAILED = 'failed',
}
