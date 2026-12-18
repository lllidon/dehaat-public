import { Capacity, compatible, fits, Load, planRoute, suggest, validPoint, normalizeVehicleType, vehicleClasses } from './dispatch-planner';
import { ShipmentClass, VehicleClass } from './logistics.enums';

const cap:Capacity={capacityKg:100,capacityM3:2,refrigerated:false,classes:[ShipmentClass.PRODUCE],provinces:['21','22']};
const start:[number,number]=[52.3,36.4];
const base:Load={id:'a',method:'platform_shared',pickup:[52.4,36.4],delivery:[52.6,36.5],pickupProvince:'21',deliveryProvince:'22',
 weightKg:40,volumeM3:.8,shipmentClass:ShipmentClass.PRODUCE,requiresRefrigeration:false,readyAt:new Date('2026-01-01')};
const b:Load={...base,id:'b',pickup:[52.41,36.41],delivery:[52.61,36.51]};
describe('driver dispatch planner',()=>{
 it('uses the same vehicle classification for new permits and historical dispatch records',()=>{
   for (const [type, vehicleClass] of Object.entries(vehicleClasses)) {
     expect(normalizeVehicleType(type)).toBe(type);
     expect(vehicleClass).toBeDefined();
   }
   expect(normalizeVehicleType('sedan')).toBe('car');
   expect(normalizeVehicleType(' Refrigerated-Truck ')).toBe('refrigerated_truck');
   expect(normalizeVehicleType('tractor_trailer')).toBe('semi_trailer');
   expect(vehicleClasses[normalizeVehicleType('sedan')!]).toBe(VehicleClass.CAR);
   expect(vehicleClasses[normalizeVehicleType('refrigerated_van')!]).toBe(VehicleClass.REFRIGERATED_VAN);
   for (const type of ['other','unknown','constructor','__proto__','',null,42]) {
     expect(normalizeVehicleType(type)).toBeUndefined();
   }
 });
 it('validates geographic coordinates and coverage',()=>{
   expect(validPoint([0,0])).toBe(false);expect(validPoint([181,20])).toBe(false);
   expect(fits(base,cap)).toBe(true);expect(fits({...base,deliveryProvince:'99'},cap)).toBe(false);
   expect(fits({...base,pickupCity:'1',deliveryCity:'2'},{...cap,cities:['1']})).toBe(false);
 });
 it('does not exceed weight or volume limits',()=>{
   expect(compatible([base,b],cap,start)).toBe(true);
   expect(compatible([base,{...b,weightKg:70}],cap,start)).toBe(false);
   expect(compatible([base,{...b,volumeM3:1.5}],cap,start)).toBe(false);
 });
 it('never combines express or different delivery methods',()=>{
   expect(compatible([{...base,method:'platform_express'},{...b,method:'platform_express'}],cap,start)).toBe(false);
   expect(compatible([base,{...b,method:'platform_weekly'}],cap,start)).toBe(false);
   expect(compatible([{...base,method:'platform_weekly'},{...b,method:'platform_weekly'}],cap,start)).toBe(true);
 });
 it('checks refrigeration and compatible temperatures',()=>{
   expect(fits({...base,requiresRefrigeration:true},cap)).toBe(false);
   const cold={...cap,refrigerated:true,temperatureMinC:-20,temperatureMaxC:15};
   expect(compatible([{...base,requiresRefrigeration:true,temperatureMinC:0,temperatureMaxC:4},
    {...b,requiresRefrigeration:true,temperatureMinC:8,temperatureMaxC:12}],cold,start)).toBe(false);
 });
 it('rejects scattered routes even if they fit',()=>{
   expect(compatible([base,{...b,delivery:[56,36]}],cap,start)).toBe(false);
 });
 it('produces deterministic, nonoverlapping proposals with pickups before delivery and savings',()=>{
   const r=suggest([b,base,{...b,id:'c',weightKg:200}],cap,start);
   expect(r.eligible.map(l=>l.id)).toEqual(['a','b']);
   expect(r.suggestions).toHaveLength(1);
   expect(r.suggestions[0].requestIds).toEqual(['a','b']);
   expect(r.suggestions[0].savingsKm).toBeGreaterThan(0);
   expect(planRoute([base,b],start).stops.map(s=>s.kind)).toEqual(['pickup','pickup','delivery','delivery']);
 });
});
