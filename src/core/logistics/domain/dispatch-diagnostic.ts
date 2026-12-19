import { Capacity, deliveryMethods, validPoint } from './dispatch-planner';

// Diagnostic rows are a deliberately separate, read-only view. Never return the
// original Mongo documents: even in local debug mode customer PII and code secrets
// must stay on the server.
const scalar = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? v : null;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const place = (p: any) => ({provinceCode:scalar(p?.provinceCode),cityCode:scalar(p?.cityCode),province:scalar(p?.province),city:scalar(p?.city)});
export function diagnosticRow(code:string, order:any, state:any, request:any, cap:Capacity|null) {
  const checks = {
    canonical: !!order && order.creationStatus==='ready' && order.channel==='b2c' && order.fulfillmentMode==='delivery' && deliveryMethods.includes(order.shippingMethod),
    payment: !!state && state.paymentStatus==='paid' && !['requested','approved','processing','partially_refunded','refunded'].includes(state.refundStatus),
    readiness: !!state && state.orderStatus==='ready_for_dispatch' && state.shipmentStatus==='ready',
    publication: !!request && !!order && request.status==='ready' && !request.tripId && request.freightPaid===true && !!request.deliveryCodeNonce && !!request.currencyCode && String(order._id)===request.orderId && order.shippingMethod===request.deliveryMethod && order.currencyCode===request.currencyCode,
    territory: cap && request ? cap.provinces.includes(request.pickup?.provinceCode) && cap.provinces.includes(request.delivery?.provinceCode) && (!cap.cities?.length || (!!request.pickup?.cityCode && !!request.delivery?.cityCode && cap.cities.includes(request.pickup.cityCode) && cap.cities.includes(request.delivery.cityCode))) : null,
    capacity: cap && request ? positive(request.weightKg) && positive(request.volumeM3) && request.weightKg<=cap.capacityKg && request.volumeM3<=cap.capacityM3 : null,
    vehicle: cap && request ? cap.classes.includes(request.shipmentClass) && (!request.requiresRefrigeration || (cap.refrigerated && (request.temperatureMinC==null || (cap.temperatureMinC!=null && cap.temperatureMinC<=request.temperatureMinC)) && (request.temperatureMaxC==null || (cap.temperatureMaxC!=null && cap.temperatureMaxC>=request.temperatureMaxC)))) : null,
    coordinates: request ? validPoint(request.pickup?.coordinates) && validPoint(request.delivery?.coordinates) : null,
  };
  return {orderCode:code, orderExists:!!order, stateExists:!!state, requestExists:!!request,
    creationStatus:scalar(order?.creationStatus),channel:scalar(order?.channel),fulfillmentMode:scalar(order?.fulfillmentMode),shippingMethod:scalar(order?.shippingMethod),
    orderStatus:scalar(state?.orderStatus),paymentStatus:scalar(state?.paymentStatus),shipmentStatus:scalar(state?.shipmentStatus),refundStatus:scalar(state?.refundStatus),
    requestStatus:scalar(request?.status),requestMethod:scalar(request?.deliveryMethod),freightPaid:request?request.freightPaid===true:null,assigned:request?!!request.tripId:null,
    requestMetadata:request?{currencyPresent:!!request.currencyCode,deliveryCodePrepared:!!request.deliveryCodeNonce,identityMatches:order?String(order._id)===request.orderId:null}:null,
    pickup:place(request?.pickup),destination:place(request?.delivery),
    orderDestination:place(order?.deliverySnapshot),weightKg:scalar(request?.weightKg),volumeM3:scalar(request?.volumeM3),shipmentClass:scalar(request?.shipmentClass),
    checks};
}
