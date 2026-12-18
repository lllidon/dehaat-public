import type { PipelineStage } from 'mongoose';
import { Types } from 'mongoose';
import { OrderBuyerType, OrderCreationStatus, OrderMetaRecordType } from '../../../orders/domain/order.enums';

export const orderGroups = ['active','completed','cancelled','returned'] as const;
export type OrderGroup = typeof orderGroups[number];

export function customerOrderPipeline(buyerId: Types.ObjectId, group: OrderGroup | undefined, page: number, pageSize: number): PipelineStage[] {
  return [
    { $match: { buyerId, buyerType: OrderBuyerType.CUSTOMER, creationStatus: OrderCreationStatus.READY } },
    { $sort: { placedAt: -1, _id: -1 } },
    { $lookup: {
      from: 'orderMeta', let: { code:'$orderCode' },
      pipeline: [
        { $match: { recordType: OrderMetaRecordType.STATE, $expr:{ $eq:['$orderCode','$$code'] } } },
        { $project: { _id:0, orderCode:1, orderStatus:1, paymentStatus:1, fulfillmentStatus:1, shipmentStatus:1, refundStatus:1, occurredAt:1 } },
        { $limit: 1 },
      ], as: 'states',
    } },
    { $set: { meta: { $ifNull: [{ $arrayElemAt: ['$states',0] }, null] } } },
    { $project: { orderCode:1, channel:1, currencyCode:1, itemsCount:1, grandTotalMinor:1, placedAt:1, paymentMethod:1, paymentTerms:1, shippingMethod:1, meta:1 } },
    { $set: { group: { $switch: {
      branches: [
        { case: { $or:[{ $in:['$meta.orderStatus',['return_requested','returned']] },{ $eq:['$meta.shipmentStatus','returned'] }] }, then:'returned' },
        { case: { $in:['$meta.orderStatus',['cancelled','rejected']] }, then:'cancelled' },
        { case: { $in:['$meta.orderStatus',['delivered','closed']] }, then:'completed' },
      ], default:'active',
    } } } },
    { $facet: {
      items: [...(group ? [{ $match: { group } }] : []), { $skip:(page-1)*pageSize }, { $limit:pageSize }, { $project:{_id:0} }],
      counts: [{ $group: { _id:'$group', count:{ $sum:1 } } }],
    } },
  ];
}
