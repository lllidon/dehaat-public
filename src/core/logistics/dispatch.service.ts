import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Connection, Model, Types } from 'mongoose';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { hash } from 'bcryptjs';
import { OrderMetaScope, OrderSourceSystem } from '../orders/domain/order.enums';
import { OrderService } from '../orders/order.service';
import { MemberPrincipal } from '../identity/application/member-identity.service';
import { LogisticsService } from './logistics.service';
import { LogisticsDriverRecord, LogisticsVehicleRecord, LogisticsRequestRecord, LogisticsTripRecord } from './infrastructure/persistence/logistics.schema';
import { LogisticsDriverStatus, LogisticsRequestStatus, LogisticsTripStatus, ShipmentClass, VehicleClass } from './domain/logistics.enums';
import { diagnosticRow } from './domain/dispatch-diagnostic';
import { allowedClasses, Capacity, compatible, deliveryMethods, DispatchMethod, fits, km, Load, planRoute, Point, suggest, validPoint, vehicleClasses, normalizeVehicleType } from './domain/dispatch-planner';

const active = [LogisticsTripStatus.PLANNED,LogisticsTripStatus.ACCEPTED,LogisticsTripStatus.LOADING,LogisticsTripStatus.IN_TRANSIT];
const normalizeGeo = (value: unknown) => String(value??'').normalize('NFKC').trim().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const future = (v: unknown) => typeof v === 'string' || v instanceof Date ? new Date(v).getTime() > Date.now() : false;
const blockedRefunds = ['requested','approved','processing','partially_refunded','refunded'];
const paidPlatformOrder = (d: any) => d.order?.creationStatus === 'ready' && d.order?.channel === 'b2c' &&
  d.order?.fulfillmentMode === 'delivery' && deliveryMethods.includes(d.order?.shippingMethod) &&
  d.meta?.paymentStatus === 'paid' && !blockedRefunds.includes(d.meta?.refundStatus);
const ready = (d: any) => paidPlatformOrder(d) && d.meta?.orderStatus === 'ready_for_dispatch' && d.meta?.shipmentStatus === 'ready';
const missingPublication = { $or:[{dispatch:{$size:0}},{dispatch:{$elemMatch:{status:'ready',tripId:null,$or:[{deliveryMethod:{$in:[null,'']}},{currencyCode:{$in:[null,'']}},{deliveryCodeNonce:{$in:[null,'']}}]}}}] };
const regionalOrders = (provinces?:string[]) => [
  {$lookup:{from:'orders',localField:'orderCode',foreignField:'orderCode',as:'canonical'}},
  {$unwind:'$canonical'},
  {$match:{'canonical.creationStatus':'ready','canonical.channel':'b2c','canonical.fulfillmentMode':'delivery','canonical.shippingMethod':{$in:deliveryMethods},...(provinces?{'canonical.deliverySnapshot.provinceCode':{$in:provinces}}:{})}},
];
const approx = (p: number[]) => p.map(n => Math.round(n*100)/100);
const id = (v: string) => {
  if (!Types.ObjectId.isValid(v)) throw new BadRequestException('شناسه معتبر نیست.');
  return new Types.ObjectId(v);
};
export interface DeclaredLoad { weightKg: number; volumeM3: number; pickupIndex: number; requiresRefrigeration: boolean; }

@Injectable()
export class DispatchService {
  private readonly logger=new Logger(DispatchService.name);
  constructor(
    @InjectConnection() private readonly db: Connection,
    @InjectModel(LogisticsDriverRecord.name) private readonly drivers: Model<LogisticsDriverRecord>,
    @InjectModel(LogisticsVehicleRecord.name) private readonly vehicles: Model<LogisticsVehicleRecord>,
    @InjectModel(LogisticsRequestRecord.name) private readonly requests: Model<LogisticsRequestRecord>,
    @InjectModel(LogisticsTripRecord.name) private readonly trips: Model<LogisticsTripRecord>,
    private readonly orders: OrderService, private readonly logistics: LogisticsService, private readonly config: ConfigService,
  ) {}
  private async grant(memberId: Types.ObjectId, capability: string, organizationId: Types.ObjectId | null = null) {
    const now = new Date();
    return this.db.collection('capability_grants').findOne({ subjectId:memberId, capability, organizationId,
      scopeType:organizationId?'organization':'global', status:'active', validFrom:{$lte:now},
      $or:[{validUntil:null},{validUntil:{$gt:now}}] });
  }
  // Legacy dossiers stored province names. Resolve only exact, unambiguous active geography entries;
  // never infer new permissions from the driver's GPS or current city.
  private async approvedCoverage(values: unknown, collection: 'provinces'|'cities', provinces?: string[]) {
    if (!Array.isArray(values)) return [];
    const requested=[...new Set(values.map(normalizeGeo).filter(Boolean))];
    if(!requested.length) return [];
    if(requested.every(code=>/^\d{1,10}$/.test(code))) return requested;
    const entries=await this.db.collection(collection).find({isActive:{$ne:false},...(provinces?{provinceCode:{$in:provinces}}:{})},{projection:{code:1,name:1}}).toArray();
    const resolved=requested.map(value=>{
      const matches=entries.filter(row=>normalizeGeo(row.code)===value || normalizeGeo(row.name)===value);
      if(matches.length!==1) throw new ConflictException('محدوده فعالیت پرونده قدیمی قابل تطبیق نیست؛ استان‌ها و شهرهای مجاز را در مجوز راننده اصلاح کنید.');
      return String(matches[0].code);
    });
    return [...new Set(resolved)];
  }
  private async driverContext(member: MemberPrincipal) {
    const memberId = id(member.sub);
    if (member.audience !== 'dehaat-service-api' || !await this.grant(memberId,'service.driver.access'))
      throw new ForbiddenException('دسترسی فعال راننده لازم است.');
    const approved = await this.db.collection('account_upgrade_requests').findOne(
      {memberId,requestedRoles:'driver',status:'approved'},{sort:{version:-1,reviewedAt:-1}});
    if (!approved) throw new ForbiddenException('پرونده راننده هنوز تأیید نشده است.');
    const d = approved.details ?? {};
    const vehicleType = normalizeVehicleType(d.vehicleType);
    const vehicleClass = vehicleType ? vehicleClasses[vehicleType] : undefined;
    const provinces=await this.approvedCoverage(d.serviceProvinceCodes,'provinces');
    const cities=await this.approvedCoverage(d.serviceCityCodes,'cities',provinces);
    const registeredPoint=[d.longitude,d.latitude];
    const point=validPoint(registeredPoint)?registeredPoint:null;
    const issues:string[]=[];
    if(!vehicleClass) issues.push(String(d.vehicleType).trim().toLowerCase()==='other'?'رده‌بندی دقیق خودرو (در پرونده «سایر» ثبت شده)':'نوع خودرو؛ مقدار ثبت‌شده با طبقه‌بندی حمل یکسان نیست');
    if(!positive(d.capacityKg)||!positive(d.cargoVolumeM3)) issues.push('ظرفیت وزنی و حجمی خودرو');
    if(!provinces.length) issues.push('استان‌های مجاز فعالیت');
    if(!future(d.driverLicenseExpiresAt)||!d.driverLicenseNumber) issues.push('اعتبار یا شماره گواهینامه');
    if(!future(d.insuranceExpiresAt)) issues.push('اعتبار بیمه شخص ثالث');
    if(d.technicalInspectionExpiresAt&&!future(d.technicalInspectionExpiresAt)) issues.push('اعتبار معاینه فنی');
    if(!d.plateNumber) issues.push('شماره پلاک');
    if(!member.phone) issues.push('شماره تماس حساب مرکزی');
    if(issues.length || !vehicleClass || !vehicleType) throw new ConflictException('اطلاعات مجوز راننده ناقص یا منقضی است: '+issues.join('، ')+'. مجوز حساب مرکزی را اصلاح کنید.');
    const registry=await this.drivers.findOne({userId:memberId}).lean().exec();
    if(registry&&registry.status!==LogisticsDriverStatus.ACTIVE) throw new ForbiddenException('فعالیت راننده در رجیستری لجستیک متوقف شده است.');
    const cap: Capacity = {capacityKg:d.capacityKg,capacityM3:d.cargoVolumeM3,refrigerated:d.refrigerated===true,
      temperatureMinC:d.minTemperatureC,temperatureMaxC:d.maxTemperatureC,classes:allowedClasses[vehicleClass],provinces,cities};
    return {memberId, d, cap, point, vehicleClass, vehicleType};
  }
  private code(orderId: string, nonce: string) {
    const key = this.config.get<string>('LOGISTICS_DELIVERY_SECRET') || this.config.getOrThrow<string>('JWT_SECRET');
    return String(createHmac('sha256',key).update('dehaat-delivery-v1:'+orderId+':'+nonce).digest().readUInt32BE(0)%1000000).padStart(6,'0');
  }
  private async pickupOptions(detail: any) {
    const order = detail.order;
    const org = order.sellerOrganizationId && await this.db.collection('organizations').findOne({_id:order.sellerOrganizationId});
    if (!org || org.status !== 'approved') return [];
    const approvals = await this.db.collection('account_upgrade_requests').find(
      {organizationId:org._id,requestedRoles:'producer',status:'approved'}).sort({version:-1}).limit(1).toArray();
    const sites = approvals[0]?.details?.productionSites ?? approvals[0]?.details?.sites ?? [];
    const addresses = [...(Array.isArray(sites)?sites:[]),...(org.addresses??[])];
    const opts = addresses.filter((a:any)=>validPoint([a.longitude,a.latitude])&&a.provinceCode).map((a:any)=>({
      label:String(order.sellerSnapshot?.name||org.name||'تولیدکننده').slice(0,160),
      address:String(a.address||a.title||a.name||'موقعیت ثبت‌شده تولیدکننده').slice(0,500),
      provinceCode:String(a.provinceCode),cityCode:a.cityCode?String(a.cityCode):undefined,
      province:a.province,city:a.city,coordinates:[a.longitude,a.latitude] as Point,
    }));
    return opts.filter((a:any,i:number)=>opts.findIndex((b:any)=>km(a.coordinates,b.coordinates)<0.05)===i);
  }
  private async loadFromCatalog(items: any[]) {
    const rows = await this.db.collection('products').find({_id:{$in:items.map(i=>i.productId).filter(Boolean)}},{projection:{physical:1}}).toArray();
    const byId = new Map(rows.map(r=>[String(r._id),r.physical??{}]));
    let weightKg=0,volumeM3=0,complete=items.length>0, cold=false, low:number|undefined, high:number|undefined;
    for (const i of items) {
      const p=byId.get(String(i.productId));
      if (!p) {complete=false;continue;}
      const q = i.quantityMilli/1000*(i.unitConversionNumerator??1)/(i.unitConversionDenominator??1);
      const grams:Record<string,number>={G:1,KG:1000,TON:1000000};
      const weight = q*(grams[String(i.baseUnitCode).toUpperCase()]??p.shippingWeightG)/1000;
      const dims=p.shippingDimensions;
      const volume = dims ? q*dims.lengthMm*dims.widthMm*dims.heightMm/1e9 : weight/p.standardDensityKgM3;
      if (!positive(weight)||!positive(volume)) complete=false;
      else {weightKg+=weight;volumeM3+=volume;}
      cold ||= p.requiresRefrigeration===true || p.temperatureMinC!=null || p.temperatureMaxC!=null;
      if (p.temperatureMinC!=null) low=Math.max(low??-Infinity,p.temperatureMinC);
      if (p.temperatureMaxC!=null) high=Math.min(high??Infinity,p.temperatureMaxC);
    }
    return {weightKg,volumeM3,complete,cold,low,high};
  }
  private async publication(detail: any, declared?: DeclaredLoad) {
    const order = detail.order;
    const existing = await this.requests.findOne({orderCode:order.orderCode}).select('+deliveryCodeNonce').lean().exec();
    if (existing) {
      // A projection from the old integration endpoint lacks marketplace metadata and the
      // central delivery-code nonce. Recover only the same paid, ready, unassigned order.
      if (existing.status !== LogisticsRequestStatus.READY || existing.tripId) return {request:existing,reason:null,pickupOptions:[]};
      if (!ready(detail)) return {request:null,reason:'وضعیت سفارش یا حمل هنوز آماده پذیرش راننده نیست.',pickupOptions:[]};
      const snap=order.deliverySnapshot??{};
      if (existing.orderId !== String(order._id) || existing.delivery.provinceCode !== String(snap.provinceCode) ||
          !validPoint(snap.location?.coordinates) || !validPoint(existing.delivery.coordinates) || km(existing.delivery.coordinates,snap.location.coordinates)>0.1) {
        return {request:null,reason:'اطلاعات بار قدیمی با سفارش مرکزی منطبق نیست؛ از مدیریت لجستیک پیگیری کنید.',pickupOptions:[]};
      }
      if ((existing.deliveryMethod && existing.deliveryMethod!==order.shippingMethod) || (existing.currencyCode&&existing.currencyCode!==order.currencyCode) || !existing.freightPaid) {
        return {request:null,reason:'روش حمل یا وضعیت مالی بار قدیمی با سفارش مرکزی منطبق نیست؛ از مدیریت پیگیری کنید.',pickupOptions:[]};
      }
      if (!existing.deliveryMethod || !existing.currencyCode || !existing.deliveryCodeNonce) {
        const nonce=existing.deliveryCodeNonce||'platform-order-v1';
        const filter={_id:existing._id,status:LogisticsRequestStatus.READY,tripId:null,orderId:String(order._id),freightPaid:true,
          deliveryMethod:existing.deliveryMethod??null,currencyCode:existing.currencyCode??null,deliveryCodeNonce:existing.deliveryCodeNonce??null};
        await this.requests.updateOne(filter,{$set:{deliveryMethod:order.shippingMethod,currencyCode:order.currencyCode,customerFreightMinor:order.shippingMinor??0,
          deliveryCodeNonce:nonce,...(!existing.deliveryCodeNonce?{deliveryCodeHash:await hash(this.code(String(order._id),nonce),10)}:{})}},{runValidators:true}).exec();
      }
      const current=await this.requests.findOne({orderId:String(order._id)}).select('+deliveryCodeNonce').lean().exec();
      if (!current || (current.status===LogisticsRequestStatus.READY && (!current.deliveryMethod||!current.currencyCode||!current.deliveryCodeNonce)))
        return {request:null,reason:'انتشار بار قدیمی هنوز تکمیل نشده است؛ دوباره بررسی کنید.',pickupOptions:[]};
      return {request:current,reason:null,pickupOptions:[]};
    }
    if (!ready(detail)) return {request:null,reason:paidPlatformOrder(detail)&&detail.meta?.orderStatus==='ready_for_dispatch'?'وضعیت حمل هنوز آماده نشده است؛ تولیدکننده باید ثبت آمادگی تحویل را دوباره تکمیل کند.':'سفارش هنوز پرداخت‌شده و آماده حمل دهات نیست.',pickupOptions:[]};
    const options = await this.pickupOptions(detail);
    const snap=order.deliverySnapshot??{};
    const target=snap.location?.coordinates;
    if (!validPoint(target)||!snap.provinceCode||!snap.fullAddress) return {request:null,reason:'موقعیت یا نشانی مقصد ثبت نشده است.',pickupOptions:options};
    const origins = (Array.isArray(snap.origins)?snap.origins:[]).filter(validPoint);
    const matches=options.filter((o:any)=>origins.some((p:Point)=>km(o.coordinates,p)<0.1));
    const pickup = declared ? options[declared.pickupIndex] : matches.length===1 && origins.every((p:Point)=>km(matches[0].coordinates,p)<0.1) ? matches[0] : (!Array.isArray(snap.origins)||snap.origins.length===0)&&options.length===1 ? options[0] : null;
    const physical = await this.loadFromCatalog(detail.items);
    if (!pickup) return {request:null,reason:options.length?'مبدأ دقیق بارگیری را تولیدکننده باید مشخص کند.':'هیچ محل بارگیری دارای مختصات و استان معتبر برای تولیدکننده ثبت نشده است؛ مجوز و محل تولید را تکمیل کنید.',pickupOptions:options};
    if (!declared && !physical.complete) return {request:null,reason:'وزن یا حجم بسته‌بندی بار باید توسط تولیدکننده ثبت شود.',pickupOptions:options};
    const weightKg=Math.max(declared?.weightKg??0,physical.weightKg);
    const volumeM3=Math.max(declared?.volumeM3??0,physical.volumeM3);
    if (!positive(weightKg)||!positive(volumeM3)||weightKg>100000||volumeM3>10000||volumeM3<0.001||weightKg<0.01)
      return {request:null,reason:'وزن و حجم بار معتبر نیست.',pickupOptions:options};
    const cold=physical.cold||declared?.requiresRefrigeration===true;
    if (physical.low!=null&&physical.high!=null&&physical.low>physical.high)
      return {request:null,reason:'محدوده دمای اقلام ناسازگار است؛ بار باید جدا شود.',pickupOptions:options};
    const nonce='platform-order-v1';
    const orderId=String(order._id);
    const fields = {orderId,orderCode:order.orderCode,pickup,delivery:{label:'مقصد مشتری',address:String(snap.fullAddress).slice(0,500),
      provinceCode:String(snap.provinceCode),cityCode:snap.cityCode?String(snap.cityCode):undefined,province:snap.province,city:snap.city,coordinates:target},
      shipmentClass:cold?ShipmentClass.PERISHABLE:weightKg<=15&&volumeM3<=0.06?ShipmentClass.SMALL_PARCEL:weightKg>3000?ShipmentClass.HEAVY:weightKg>500?ShipmentClass.BULK:ShipmentClass.PRODUCE,
      weightKg,volumeM3,requiresRefrigeration:cold,temperatureMinC:physical.low,temperatureMaxC:physical.high,
      deliveryMethod:order.shippingMethod,currencyCode:order.currencyCode,customerFreightMinor:order.shippingMinor??0,
      customerFreightKarsas:0,freightPaid:true,organizationId:order.sellerOrganizationId,status:LogisticsRequestStatus.READY,driverSettlementStatus:'pending',
      deliveryCodeNonce:nonce,deliveryCodeHash:await hash(this.code(orderId,nonce),10)};
    try { await this.requests.updateOne({orderId},{$setOnInsert:fields},{upsert:true,runValidators:true}).exec(); }
    catch (e:any) { if(e?.code!==11000) throw e; }
    return {request:await this.requests.findOne({orderId}).lean().exec(),reason:null,pickupOptions:options};
  }
  private asLoad(r:any):Load {
    return {id:String(r._id),method:r.deliveryMethod as DispatchMethod,pickup:r.pickup.coordinates,delivery:r.delivery.coordinates,
      pickupProvince:r.pickup.provinceCode,deliveryProvince:r.delivery.provinceCode,pickupCity:r.pickup.cityCode,deliveryCity:r.delivery.cityCode,
      weightKg:r.weightKg,volumeM3:r.volumeM3,shipmentClass:r.shipmentClass,requiresRefrigeration:r.requiresRefrigeration,
      temperatureMinC:r.temperatureMinC,temperatureMaxC:r.temperatureMaxC,readyAt:r.createdAt};
  }
  private async reconcile(provinces?:string[]) {
    // Existing ready orders are recovered without requiring the seller to repeat the transition.
    const cutoff=new Date(Date.now()-10*60*1000);
    // Previous process may have crashed after reserving but before creating a trip.
    const orphaned=await this.db.collection('logistics_requests').aggregate([
      {$match:{status:'assigned',updatedAt:{$lt:cutoff},tripId:{$ne:null}}},
      {$lookup:{from:'logistics_trips',localField:'tripId',foreignField:'_id',as:'trip'}},
      {$match:{trip:{$size:0}}},{$project:{_id:1,tripId:1}},{$limit:100}
    ]).toArray();
    for(const r of orphaned) await this.requests.updateOne({_id:r._id,tripId:r.tripId,status:LogisticsRequestStatus.ASSIGNED,updatedAt:{$lt:cutoff}},{$set:{status:LogisticsRequestStatus.READY,tripId:null}}).exec();
    const states=await this.db.collection('orderMeta').aggregate([
      {$match:{recordType:'state',orderStatus:'ready_for_dispatch',shipmentStatus:'ready',paymentStatus:'paid',refundStatus:{$nin:blockedRefunds}}},
      {$lookup:{from:'logistics_requests',localField:'orderCode',foreignField:'orderCode',as:'dispatch'}},
      {$match:missingPublication},
      {$lookup:{from:'logistics_publication_retries',localField:'orderCode',foreignField:'_id',as:'retry'}},
      {$match:{'retry.retryAt':{$not:{$gt:new Date()}}}},
      ...regionalOrders(provinces),
      {$sort:{updatedAt:1,_id:1}},{$limit:24},{$project:{orderCode:1}},
    ]).toArray();
    // Bound lazy recovery per read; missing physical data remains visible to the seller.
    for (let i=0;i<states.length;i+=8)
      await Promise.all(states.slice(i,i+8).map(async s=>{
        try {
          const outcome=await this.publication(await this.orders.getOrderDetail(s.orderCode));
          if(!outcome.request) await this.db.collection<{_id:string;retryAt:Date}>('logistics_publication_retries').updateOne({_id:s.orderCode},{$set:{retryAt:new Date(Date.now()+15*60*1000)}},{upsert:true});
        }
        catch (e) {
          // One malformed historical order must not hide every other ready load from a driver.
          this.logger.warn('Publication deferred for '+s.orderCode+': '+(e instanceof Error?e.message:'unknown error'));
          await this.db.collection<{_id:string;retryAt:Date}>('logistics_publication_retries').updateOne({_id:s.orderCode},{$set:{retryAt:new Date(Date.now()+15*60*1000)}},{upsert:true});
        }
      }));
    return states.length===24;
  }
  private async canonicalReady(r:any) {
    const d=await this.orders.getOrderDetail(r.orderCode);
    return ready(d) && String(d.order._id)===r.orderId && d.order.shippingMethod===r.deliveryMethod && d.order.currencyCode===r.currencyCode;
  }
  private async ownedTrips(memberId:Types.ObjectId) {
    const driver=await this.drivers.findOne({userId:memberId}).lean().exec();
    if (!driver) return [];
    const trips=await this.trips.find({driverId:driver._id}).sort({createdAt:-1}).limit(30).lean().exec();
    return Promise.all(trips.map(async t=>{
      const shipments=await this.requests.find({tripId:t._id}).lean().exec();
      if(['planned','accepted','loading'].includes(t.status)) for(const r of shipments)
        await this.logistics.repairAssignment(r.orderCode,String(t._id));
      const requests=await Promise.all(shipments.map(async r=>{
        const order=await this.orders.getOrderDetail(r.orderCode);
        const org=order.order.sellerOrganizationId && await this.db.collection('organizations').findOne({_id:order.order.sellerOrganizationId},{projection:{contact:1,ownerUserId:1}});
        const owner=org?.ownerUserId && await this.db.collection('member_accounts').findOne({_id:org.ownerUserId},{projection:{phone:1}});
        const snap=order.order.deliverySnapshot as any;
        if(!active.includes(t.status)) return {...r,delivery:{...r.delivery,address:'—',coordinates:approx(r.delivery.coordinates)}};
        return {...r, sellerPhone:org?.contact?.phone||owner?.phone, recipientName:snap?.recipientName,recipientPhone:snap?.recipientMobile};
      }));
      return {...t,requests};
    }));
  }
  // This route deliberately starts from the canonical order collection, not the
  // dispatch board. The diagnostic view never publishes, assigns or changes an order.
  async diagnostic(member:MemberPrincipal, orderCode?:string) {
    const memberId=id(member.sub);
    if(member.audience!=='dehaat-service-api'||!await this.grant(memberId,'service.driver.access'))
      throw new ForbiddenException('دسترسی فعال راننده لازم است.');
    if(orderCode!==undefined && (typeof orderCode!=='string'||!/^D\d{10}$/.test(orderCode)))
      throw new BadRequestException('کد سفارش معتبر نیست.');
    const unscoped=this.config.get<string>('LOGISTICS_DIAGNOSTICS')==='true' &&
      String(this.config.get<string>('NODE_ENV')??'').trim().toLowerCase()!=='production';
    const filter:Record<string,unknown>=orderCode?{orderCode}:{};
    if(!unscoped) {
      // In normal environments only the driver's own authorized producer organizations
      // are inspectable. Other order existence is not disclosed.
      const memberships=await this.db.collection('organization_memberships').find({userId:memberId,status:'active',
        $or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}]},{projection:{organizationId:1}}).toArray();
      const orgIds=memberships.map(m=>m.organizationId).filter(Boolean);
      const now=new Date();
      const grants=await this.db.collection('capability_grants').find({subjectId:memberId,capability:'service.listing.manage',scopeType:'organization',status:'active',
        organizationId:{$in:orgIds},validFrom:{$lte:now},$or:[{validUntil:null},{validUntil:{$gt:now}}]},{projection:{organizationId:1}}).toArray();
      filter.sellerOrganizationId={$in:grants.map(g=>g.organizationId)};
    }
    const orders=await this.db.collection('orders').find(filter,{projection:{orderCode:1,creationStatus:1,channel:1,fulfillmentMode:1,shippingMethod:1,currencyCode:1,
      'deliverySnapshot.provinceCode':1,'deliverySnapshot.cityCode':1,'deliverySnapshot.province':1,'deliverySnapshot.city':1}}).sort({createdAt:-1,_id:-1}).limit(50).toArray();
    const codes=orders.map(o=>String(o.orderCode));
    // In explicitly enabled local diagnostics, exact search can also detect orphaned
    // state/transport records even when the canonical order is missing.
    if(unscoped&&orderCode&&!codes.includes(orderCode)) codes.push(orderCode);
    const [states,rows]=await Promise.all([
      this.db.collection('orderMeta').find({recordType:'state',orderCode:{$in:codes}},{projection:{orderCode:1,orderStatus:1,shipmentStatus:1,paymentStatus:1,refundStatus:1}}).toArray(),
      this.db.collection('logistics_requests').find({orderCode:{$in:codes}},{projection:{orderCode:1,orderId:1,status:1,tripId:1,freightPaid:1,deliveryMethod:1,currencyCode:1,deliveryCodeNonce:1,
        'pickup.provinceCode':1,'pickup.cityCode':1,'pickup.province':1,'pickup.city':1,'pickup.coordinates':1,
        'delivery.provinceCode':1,'delivery.cityCode':1,'delivery.province':1,'delivery.city':1,'delivery.coordinates':1,
        weightKg:1,volumeM3:1,shipmentClass:1,requiresRefrigeration:1,temperatureMinC:1,temperatureMaxC:1}}).toArray(),
    ]);
    let cap:Capacity|null=null;
    try {cap=(await this.driverContext(member)).cap;} catch(e) {if(!(e instanceof ForbiddenException || e instanceof ConflictException)) throw e;}
    const orderByCode=new Map(orders.map(o=>[String(o.orderCode),o]));
    const stateByCode=new Map(states.map(o=>[String(o.orderCode),o]));
    const requestByCode=new Map(rows.map(o=>[String(o.orderCode),o]));
    return {scope:unscoped?'all':'own',limit:50,criteriaAvailable:!!cap,orders:codes.filter(code=>orderByCode.has(code)||stateByCode.has(code)||requestByCode.has(code))
      .map(code=>diagnosticRow(code,orderByCode.get(code),stateByCode.get(code),requestByCode.get(code),cap))};
  }
  async board(member: MemberPrincipal, start?:Point) {
    const ctx=await this.driverContext(member);
    if (start&&!validPoint(start)) throw new BadRequestException('موقعیت معتبر نیست.');
    const origin=start??ctx.point;
    const backlog=await this.reconcile(ctx.cap.provinces);
    const candidates=await this.requests.find({status:LogisticsRequestStatus.READY,tripId:null,freightPaid:true,
      deliveryMethod:{$in:deliveryMethods},currencyCode:{$type:'string' as const,$ne:''},deliveryCodeNonce:{$type:'string' as const,$ne:''},
      'pickup.provinceCode':{$in:ctx.cap.provinces},'delivery.provinceCode':{$in:ctx.cap.provinces},
      weightKg:{$lte:ctx.cap.capacityKg},volumeM3:{$lte:ctx.cap.capacityM3}}).sort({createdAt:1}).limit(300).lean().exec();
    const codes=candidates.map(r=>r.orderCode);
    const [headers,states]=await Promise.all([
      this.db.collection('orders').find({orderCode:{$in:codes}},{projection:{orderCode:1,creationStatus:1,channel:1,fulfillmentMode:1,shippingMethod:1,currencyCode:1}}).toArray(),
      this.db.collection('orderMeta').find({orderCode:{$in:codes},recordType:'state'},{projection:{orderCode:1,orderStatus:1,shipmentStatus:1,paymentStatus:1,refundStatus:1}}).toArray(),
    ]);
    const headerByCode=new Map(headers.map(o=>[o.orderCode,o])),stateByCode=new Map(states.map(o=>[o.orderCode,o]));
    const byId=new Map(candidates.filter(r=>fits(this.asLoad(r),ctx.cap)&&ready({order:headerByCode.get(r.orderCode),meta:stateByCode.get(r.orderCode)})&&
      String(headerByCode.get(r.orderCode)?._id)===r.orderId&&headerByCode.get(r.orderCode)?.shippingMethod===r.deliveryMethod&&headerByCode.get(r.orderCode)?.currencyCode===r.currencyCode).map(r=>[String(r._id),r]));
    const loads=[...byId.values()].map(r=>this.asLoad(r));
    // Legacy profiles without a map pin can browse compatible loads. Do not invent a driver location.
    const result=origin?suggest(loads,ctx.cap,origin):{eligible:loads,suggestions:[]};
    const regionFilter={status:LogisticsRequestStatus.READY,tripId:null,freightPaid:true,deliveryMethod:{$in:deliveryMethods},currencyCode:{$type:'string' as const,$ne:''},deliveryCodeNonce:{$type:'string' as const,$ne:''},'delivery.provinceCode':{$in:ctx.cap.provinces}};
    const [publishedInRegion,regional,coverage,blocked]=await Promise.all([
      this.requests.countDocuments(regionFilter).exec(),
      this.db.collection('orderMeta').aggregate([
        {$match:{recordType:'state',orderStatus:{$in:['accepted','preparing','ready_for_dispatch']},paymentStatus:'paid',refundStatus:{$nin:blockedRefunds}}},
        ...regionalOrders(ctx.cap.provinces),
        {$lookup:{from:'logistics_requests',localField:'orderCode',foreignField:'orderCode',as:'dispatch'}},
        {$facet:{
          preparing:[{$match:{orderStatus:{$in:['accepted','preparing']}}},{$count:'count'}],
          shipmentNotReady:[{$match:{orderStatus:'ready_for_dispatch',shipmentStatus:'not_ready'}},{$count:'count'}],
          pending:[{$match:{orderStatus:'ready_for_dispatch',shipmentStatus:'ready'}},{$match:missingPublication},{$count:'count'}],
        }},
      ]).toArray(),
      this.db.collection('provinces').find({code:{$in:ctx.cap.provinces}},{projection:{code:1,name:1}}).toArray(),
      // Only aggregate counts in approved destination provinces. No incompatible order codes or addresses.
      this.requests.aggregate([{$match:regionFilter},{$facet:{
        pickup:[{$match:{'pickup.provinceCode':{$nin:ctx.cap.provinces}}},{$count:'count'}],
        city:[{$match:ctx.cap.cities?.length?{$or:[{'pickup.cityCode':{$nin:ctx.cap.cities}},{'delivery.cityCode':{$nin:ctx.cap.cities}}]}:{_id:{$exists:false}}},{$count:'count'}],
        capacity:[{$match:{$or:[{weightKg:{$gt:ctx.cap.capacityKg}},{volumeM3:{$gt:ctx.cap.capacityM3}}]}},{$count:'count'}],
        vehicle:[{$match:{shipmentClass:{$nin:ctx.cap.classes}}},{$count:'count'}],
        cold:[{$match:{requiresRefrigeration:true,...(!ctx.cap.refrigerated?{}:{$or:[{temperatureMinC:{$ne:null,...(ctx.cap.temperatureMinC==null?{}:{$lt:ctx.cap.temperatureMinC})}},{temperatureMaxC:{$ne:null,...(ctx.cap.temperatureMaxC==null?{}:{$gt:ctx.cap.temperatureMaxC})}}]})}},{$count:'count'}],
      }}]).exec(),
    ]);
    const count=(rows:any,field:string)=>rows[0]?.[field]?.[0]?.count??0;
    return {vehicle:{type:ctx.vehicleType,plate:ctx.d.plateNumber,...ctx.cap},origin,locationRequired:!origin,backlog:backlog||candidates.length===300,
      coverage:ctx.cap.provinces.map(code=>({code,name:coverage.find(row=>String(row.code)===code)?.name??code})),
      availability:{publishedInRegion,pendingPublication:count(regional,'pending'),compatible:result.eligible.length,
        preparing:count(regional,'preparing'),shipmentNotReady:count(regional,'shipmentNotReady'),
        blocked:{pickup:count(blocked,'pickup'),city:count(blocked,'city'),capacity:count(blocked,'capacity'),vehicle:count(blocked,'vehicle'),cold:count(blocked,'cold')}},
      requests:result.eligible.map(l=>{
        const r=byId.get(l.id)!;
        return {id:l.id,orderCode:r.orderCode,method:l.method,weightKg:l.weightKg,volumeM3:l.volumeM3,requiresRefrigeration:l.requiresRefrigeration,
          customerFreightMinor:r.customerFreightMinor ?? null,currencyCode:r.currencyCode ?? null,driverSettlementStatus:r.driverSettlementStatus ?? null,
          pickup:{label:r.pickup.label,city:r.pickup.city,coordinates:r.pickup.coordinates},
          delivery:{city:r.delivery.city,coordinates:approx(r.delivery.coordinates)},distanceKm:origin?Math.round(km(origin,l.pickup)*10)/10:null,readyAt:l.readyAt};
      }),
      suggestions:result.suggestions.map(s=>({...s,stops:s.stops.map(stop=>({...stop,point:stop.kind==='delivery'?approx(stop.point):stop.point}))})),
      trips:await this.ownedTrips(ctx.memberId)};
  }
  async accept(member: MemberPrincipal, requestIds:string[], start?:Point) {
    const ctx=await this.driverContext(member);
    if (!Array.isArray(requestIds)||!requestIds.length||requestIds.length>6||new Set(requestIds).size!==requestIds.length)
      throw new BadRequestException('حداکثر شش سفارش یکتا انتخاب کنید.');
    if (start&&!validPoint(start)) throw new BadRequestException('موقعیت معتبر نیست.');
    const driverOrigin=start??ctx.point;
    const rows=await this.requests.find({_id:{$in:requestIds.map(id)},status:LogisticsRequestStatus.READY,tripId:null,freightPaid:true,deliveryMethod:{$in:deliveryMethods},currencyCode:{$type:'string' as const,$ne:''},deliveryCodeNonce:{$type:'string' as const,$ne:''}}).lean().exec();
    if (rows.length!==requestIds.length||!(await Promise.all(rows.map(r=>this.canonicalReady(r)))).every(Boolean))
      throw new ConflictException('یک یا چند سفارش دیگر آماده تخصیص نیست؛ فهرست را تازه‌سازی کنید.');
    const loads=rows.map(r=>this.asLoad(r));
    if(!driverOrigin&&loads.length>1) throw new ConflictException('برای پذیرش سفر ترکیبی ابتدا موقعیت خود را ثبت کنید.');
    const origin=driverOrigin??loads[0].pickup;
    if(!compatible(loads,ctx.cap,origin)) throw new ConflictException('بار با ظرفیت، محدوده، نوع ارسال یا مسیر خودرو سازگار نیست.');
    const d=ctx.d;
    await this.logistics.ensureAllocationIndexes();
    // Approved qualification is authoritative; never reactivate a suspended registry entry.
    const driver=await this.drivers.findOneAndUpdate({userId:ctx.memberId},{$setOnInsert:{userId:ctx.memberId,status:LogisticsDriverStatus.ACTIVE},
      $set:{displayName:member.name||'راننده',mobile:member.phone,licenseNumber:d.driverLicenseNumber,
        licenseExpiresAt:new Date(d.driverLicenseExpiresAt),qualifiedVehicleClasses:[ctx.vehicleClass]}},{upsert:true,returnDocument: 'after',runValidators:true}).exec();
    if(driver.status!==LogisticsDriverStatus.ACTIVE) throw new ForbiddenException('راننده در رجیستری حمل فعال نیست.');
    const plate=String(d.plateNumber).trim();
    const plateKey=plate.normalize('NFKC').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[\s\-·]/g,'').replace(/ي/g,'ی').replace(/ك/g,'ک').toUpperCase();
    let vehicle=await this.vehicles.findOne({$or:[{plateNumber:plate},{plateKey}]}).exec();
    if(vehicle && String((vehicle as any).assignedDriverId??'')!==String(driver._id)) throw new ConflictException('این پلاک قبلاً ثبت شده؛ مدیر لجستیک باید مالکیت را تطبیق دهد.');
    try {
      vehicle=await this.vehicles.findOneAndUpdate(vehicle?{_id:vehicle._id,assignedDriverId:driver._id}:{plateKey,assignedDriverId:driver._id},
        {$setOnInsert:{plateNumber:plate,assignedDriverId:driver._id,isActive:true},$set:{plateKey,vehicleClass:ctx.vehicleClass,
          supportedShipmentClasses:ctx.cap.classes,capacityKg:ctx.cap.capacityKg,capacityM3:ctx.cap.capacityM3,refrigerated:ctx.cap.refrigerated,
          temperatureMinC:ctx.cap.temperatureMinC,temperatureMaxC:ctx.cap.temperatureMaxC}},
        {upsert:true,returnDocument: 'after',runValidators:true}).exec();
    } catch(e:any) {if(e?.code===11000) throw new ConflictException('پلاک خودرو به راننده دیگری تعلق دارد.');throw e;}
    if(!vehicle.isActive) throw new ForbiddenException('خودرو غیرفعال است.');
    if(await this.trips.exists({status:{$in:active},$or:[{driverId:driver._id},{vehicleId:vehicle._id}]}))
      throw new ConflictException('ابتدا سفر فعال فعلی را تکمیل یا لغو کنید.');
    const trip=await this.logistics.aggregate({driverId:String(driver._id),vehicleId:String(vehicle._id),requestIds,carrierCostKarsas:0},member.sub,{routePlan:{...planRoute(loads,origin),start:driverOrigin,startsAtPickup:!driverOrigin}});
    return {tripId:String(trip._id)};
  }
  private async ownTrip(member:MemberPrincipal,tripId:string) {
    if(member.audience!=='dehaat-service-api'||!await this.grant(id(member.sub),'service.driver.access')) throw new ForbiddenException('دسترسی راننده لازم است.');
    const driver=await this.drivers.findOne({userId:id(member.sub)}).lean().exec();
    const trip=driver&&await this.trips.findOne({_id:id(tripId),driverId:driver._id}).lean().exec();
    if(!trip) throw new NotFoundException('سفر یافت نشد.');
    return trip;
  }
  async transition(member:MemberPrincipal,tripId:string,status:LogisticsTripStatus) {
    const trip=await this.ownTrip(member,tripId);
    if(status===LogisticsTripStatus.IN_TRANSIT) {
      const rows=await this.requests.find({tripId:trip._id}).lean().exec();
      for(const row of rows) {
        const d=await this.orders.getOrderDetail(row.orderCode);
        if(d.meta?.paymentStatus!=='paid'||!['ready_for_dispatch','in_fulfillment'].includes(d.meta?.orderStatus??'')||
          ['requested','approved','processing','partially_refunded','refunded'].includes(d.meta?.refundStatus??''))
          throw new ConflictException('وضعیت پرداخت یا سفارش تغییر کرده؛ با مدیریت هماهنگ کنید.');
      }
    }
    if(status!==LogisticsTripStatus.CANCELLED) await this.driverContext(member);
    return this.logistics.transitionTrip(tripId,status);
  }
  async confirm(member:MemberPrincipal,tripId:string,orderId:string,code:string) {
    await this.ownTrip(member,tripId);
    const r=await this.requests.findOne({tripId:id(tripId),orderId}).lean().exec();
    if(!r) throw new NotFoundException('بار یافت نشد.');
    return this.logistics.confirmDelivery(tripId,orderId,code);
  }
  private async sellerOrder(member:MemberPrincipal,organizationId:string,orderCode:string) {
    const orgId=id(organizationId), memberId=id(member.sub);
    if(member.audience!=='dehaat-service-api'||!await this.grant(memberId,'service.listing.manage',orgId)||
      !await this.db.collection('organization_memberships').findOne({organizationId:orgId,userId:memberId,status:'active',$or:[{expiresAt:null},{expiresAt:{$gt:new Date()}}]}))
      throw new ForbiddenException('دسترسی تولیدکننده لازم است.');
    const d=await this.orders.getSellerOrderDetail(orderCode,organizationId);
    if(String(d.order.sellerOrganizationId)!==organizationId) throw new ForbiddenException('سفارش متعلق به این تولیدکننده نیست.');
    return d;
  }
  async seller(member:MemberPrincipal,organizationId:string,orderCode:string,declared?:DeclaredLoad) {
    const d=await this.sellerOrder(member,organizationId,orderCode);
    const p=await this.publication(d,declared);
    if(declared&&!p.request) throw new BadRequestException(p.reason??'ثبت بار ناموفق بود.');
    const r=p.request;
    const trip=r?.tripId&&await this.trips.findById(r.tripId).lean().exec();
    const driver=trip&&await this.drivers.findById(trip.driverId).select('displayName mobile').lean().exec();
    const vehicle=trip&&await this.vehicles.findById(trip.vehicleId).select('plateNumber vehicleClass').lean().exec();
    return {reason:p.reason,pickupOptions:p.pickupOptions,shipmentNotReady:paidPlatformOrder(d)&&d.meta?.orderStatus==='ready_for_dispatch'&&d.meta?.shipmentStatus==='not_ready',request:r?{status:r.status,weightKg:r.weightKg,volumeM3:r.volumeM3,pickup:r.pickup,delivery:{provinceCode:r.delivery.provinceCode,cityCode:r.delivery.cityCode,province:r.delivery.province,city:r.delivery.city}}:null,
      trip:trip?{status:trip.status,driver,vehicle}:null};
  }
  private pickupOrder(detail: Pick<Awaited<ReturnType<OrderService['getOrderDetail']>>, 'order' | 'meta'>) {
    return detail.order.channel === 'b2c' && detail.order.fulfillmentMode === 'pickup'
      && detail.order.shippingMethod === 'customer_pickup' && detail.meta?.paymentStatus === 'paid'
      && !blockedRefunds.includes(detail.meta?.refundStatus ?? '');
  }

  async confirmPickup(member: MemberPrincipal, organizationId: string, orderCode: string, code: string) {
    const detail = await this.sellerOrder(member, organizationId, orderCode);
    const status = detail.meta?.orderStatus ?? '';
    if (!this.pickupOrder(detail)) throw new ConflictException('سفارش برای تحویل حضوری معتبر نیست.');
    if (status === 'delivered') return { success: true, alreadyDelivered: true };
    if (!['ready_for_dispatch', 'in_fulfillment'].includes(status)
        || !['ready', 'fulfilled'].includes(detail.meta?.fulfillmentStatus ?? '')) {
      throw new ConflictException('سفارش آماده تحویل حضوری نیست.');
    }

    const orderId = detail.order._id;
    const attempts = this.db.collection<{ _id: Types.ObjectId; window: Date; count: number }>('pickup_delivery_attempts');
    const now = new Date();
    try {
      await attempts.updateOne({ _id: orderId }, { $setOnInsert: { window: now, count: 0 } }, { upsert: true });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    await attempts.updateOne({ _id: orderId, window: { $lte: new Date(+now - 15 * 60_000) } },
      { $set: { window: now, count: 0 } });
    const attempt = await attempts.updateOne({ _id: orderId, count: { $lt: 8 } }, { $inc: { count: 1 } });
    if (!attempt.modifiedCount) throw new ConflictException('۱۵ دقیقه دیگر دوباره تلاش کنید.');
    const expectedCode = this.code(String(orderId), 'customer-pickup-v1');
    if (!/^\d{6}$/.test(code) || !timingSafeEqual(Buffer.from(code), Buffer.from(expectedCode))) {
      throw new BadRequestException('کد تحویل معتبر نیست.');
    }

    const record = (scope: OrderMetaScope, toStatus: string) => this.orders.applyMetaEvent(orderCode, {
      scope, toStatus, eventType: 'seller_pickup_confirmed',
      idempotencyKey: 'pickup:' + orderId + ':' + toStatus,
      sourceSystem: OrderSourceSystem.SERVICE_PROVIDER,
    }, { actorType: 'service', actorId: member.sub });
    if (status === 'ready_for_dispatch') await record(OrderMetaScope.ORDER, 'in_fulfillment');
    if (detail.meta?.fulfillmentStatus === 'ready') await record(OrderMetaScope.FULFILLMENT, 'fulfilled');
    await record(OrderMetaScope.ORDER, 'delivered');
    return { success: true };
  }

  async customerCode(customerId: string, orderCode: string) {
    const detail = await this.orders.getOrderDetail(orderCode);
    const { order, meta } = detail;
    if (String(order.buyerId) !== customerId || order.buyerType !== 'customer') {
      throw new NotFoundException('سفارش یافت نشد.');
    }
    if (['accepted', 'preparing', 'ready_for_dispatch', 'in_fulfillment'].includes(meta?.orderStatus ?? '')) {
      if (this.pickupOrder(detail)) return { code: this.code(String(order._id), 'customer-pickup-v1') };
      if (paidPlatformOrder(detail)) {
        const request = await this.requests.findOne({ orderId: String(order._id) }).select('+deliveryCodeNonce').lean().exec();
        if (request?.status !== LogisticsRequestStatus.DELIVERED) {
          return { code: this.code(String(order._id), request?.deliveryCodeNonce || 'platform-order-v1') };
        }
      }
    }
    throw new NotFoundException('کد تحویل هنوز در دسترس نیست.');
  }
}



