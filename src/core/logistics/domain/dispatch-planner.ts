import { ShipmentClass, VehicleClass } from './logistics.enums';

export type Point = [number, number];
export const deliveryMethods = ['platform_express', 'platform_shared', 'platform_weekly', 'platform_logistics'] as const;
export type DispatchMethod = typeof deliveryMethods[number];
export interface Load {
  id: string; method: DispatchMethod; pickup: Point; delivery: Point;
  pickupProvince: string; deliveryProvince: string; pickupCity?: string; deliveryCity?: string;
  weightKg: number; volumeM3: number; shipmentClass: ShipmentClass; requiresRefrigeration: boolean;
  temperatureMinC?: number; temperatureMaxC?: number; readyAt: Date;
}
export interface Capacity {
  capacityKg: number; capacityM3: number; refrigerated: boolean;
  temperatureMinC?: number; temperatureMaxC?: number; classes: ShipmentClass[]; provinces: string[]; cities?: string[];
}
export const vehicleClasses: Record<string, VehicleClass> = {
  motorcycle: VehicleClass.MOTORCYCLE, car: VehicleClass.CAR, pickup: VehicleClass.PICKUP, van: VehicleClass.VAN,
  refrigerated_van: VehicleClass.REFRIGERATED_VAN, light_truck: VehicleClass.TRUCK, truck: VehicleClass.TRUCK,
  semi_trailer: VehicleClass.TRACTOR_TRAILER, refrigerated_truck: VehicleClass.REFRIGERATED_TRUCK,
};
const legacyVehicleTypes: Record<string,string> = {
  sedan: 'car', 'refrigerated-truck': 'refrigerated_truck', tractor_trailer: 'semi_trailer',
};
// The permit and dispatch board share this classification. Never infer a class for "other".
export function normalizeVehicleType(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const code = value.trim().toLowerCase();
  const canonical = Object.hasOwn(legacyVehicleTypes, code) ? legacyVehicleTypes[code] : code;
  return Object.hasOwn(vehicleClasses, canonical) ? canonical : undefined;
}
export const allowedClasses: Record<VehicleClass, ShipmentClass[]> = {
  motorcycle: [ShipmentClass.SMALL_PARCEL], car: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE],
  pickup: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.PERISHABLE, ShipmentClass.BULK],
  van: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.PERISHABLE, ShipmentClass.BULK],
  refrigerated_van: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.PERISHABLE],
  truck: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.BULK, ShipmentClass.HEAVY],
  refrigerated_truck: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.PERISHABLE, ShipmentClass.BULK],
  tractor_trailer: [ShipmentClass.SMALL_PARCEL, ShipmentClass.PRODUCE, ShipmentClass.BULK, ShipmentClass.HEAVY],
};
export function validPoint(p: unknown): p is Point {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90 && !(p[0] === 0 && p[1] === 0);
}
export function km(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[1]-a[1])*rad/2)**2 + Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((b[0]-a[0])*rad/2)**2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function fits(load: Load, cap: Capacity) {
  return validPoint(load.pickup) && validPoint(load.delivery) &&
    load.weightKg > 0 && load.volumeM3 > 0 && load.weightKg <= cap.capacityKg && load.volumeM3 <= cap.capacityM3 &&
    cap.classes.includes(load.shipmentClass) &&
    cap.provinces.includes(load.pickupProvince) && cap.provinces.includes(load.deliveryProvince) &&
    (!cap.cities?.length || (!!load.pickupCity && !!load.deliveryCity && cap.cities.includes(load.pickupCity) && cap.cities.includes(load.deliveryCity))) &&
    (!load.requiresRefrigeration || (cap.refrigerated &&
      (load.temperatureMinC == null || (cap.temperatureMinC != null && cap.temperatureMinC <= load.temperatureMinC)) &&
      (load.temperatureMaxC == null || (cap.temperatureMaxC != null && cap.temperatureMaxC >= load.temperatureMaxC))));
}
export type Stop = { id: string; kind: 'pickup' | 'delivery'; point: Point };
export function planRoute(loads: Load[], start: Point) {
  const stops: Stop[] = [];
  let distanceKm = 0, current = start;
  // All pickups before deliveries: conservative simultaneous peak load.
  for (const kind of ['pickup','delivery'] as const) {
    const pending = loads.map(l => ({ id:l.id, kind, point:l[kind] }));
    while (pending.length) {
      pending.sort((a,b) => km(current,a.point)-km(current,b.point) || a.id.localeCompare(b.id));
      const next = pending.shift()!;
      distanceKm += km(current,next.point); current = next.point; stops.push(next);
    }
  }
  return { stops, distanceKm: Math.round(distanceKm*10)/10 };
}
export function compatible(loads: Load[], cap: Capacity, start: Point) {
  if (!loads.length || loads.length > 6 || loads.some(l => !fits(l, cap))) return false;
  const method = loads[0].method;
  if (loads.some(l => l.method !== method) || (loads.length > 1 && !['platform_shared','platform_weekly'].includes(method))) return false;
  if (loads.reduce((s,l)=>s+l.weightKg,0)>cap.capacityKg || loads.reduce((s,l)=>s+l.volumeM3,0)>cap.capacityM3) return false;
  // Avoid mixed temperature requirements and scattered pickup/delivery routes.
  if (loads.some(l => l.requiresRefrigeration !== loads[0].requiresRefrigeration)) return false;
  const low = Math.max(...loads.map(l=>l.temperatureMinC ?? -Infinity));
  const high = Math.min(...loads.map(l=>l.temperatureMaxC ?? Infinity));
  if (low > high) return false;
  if (loads.length > 1) {
    const radius = method === 'platform_weekly' ? 50 : 25;
    if (loads.some(a => loads.some(b => km(a.pickup,b.pickup)>radius || km(a.delivery,b.delivery)>radius))) return false;
    const solo = loads.reduce((s,l)=>s+planRoute([l],start).distanceKm,0);
    if (planRoute(loads,start).distanceKm >= solo*0.9) return false;
  }
  return true;
}
export function suggest(loads: Load[], cap: Capacity, start: Point) {
  const eligible = loads.filter(l=>fits(l,cap)).sort((a,b)=>
    km(start,a.pickup)-km(start,b.pickup) || a.readyAt.getTime()-b.readyAt.getTime() || a.id.localeCompare(b.id));
  const suggestions = [];
  const remaining = [...eligible];
  for (let i=0; remaining.length && i<12; i++) {
    const group = [remaining.shift()!];
    for (const next of [...remaining]) {
      if (group.length>=6) break;
      if (compatible([...group,next],cap,start)) { group.push(next); remaining.splice(remaining.indexOf(next),1); }
    }
    const route = planRoute(group,start);
    const solo = group.reduce((s,l)=>s+planRoute([l],start).distanceKm,0);
    suggestions.push({ requestIds:group.map(l=>l.id), ...route, savingsKm:Math.max(0,Math.round((solo-route.distanceKm)*10)/10),
      weightKg:group.reduce((s,l)=>s+l.weightKg,0),volumeM3:group.reduce((s,l)=>s+l.volumeM3,0) });
  }
  return {eligible,suggestions};
}
