import { BadRequestException, ConflictException, Controller, Get, Put, Body, Injectable, UseGuards } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, Types } from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import { PlatformRole } from '../identity/domain/platform-role';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../identity/presentation/http/decorators/require-roles.decorator';
import type { CreateWalletCheckoutDto } from './presentation/http/dto/order.dto';

const defaults = { base: 0, km: 0, kg: 0, cubicMeter: 0, unit: 0, coldPercent: 0, fragilePercent: 0, roadPercent: 100 };
type Rates = typeof defaults;
export function validateRates(input: Rates) {
  const rates = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Rates)[]) {
    const n = input?.[key];
    if (!Number.isSafeInteger(n) || n < 0 || n > (key.endsWith('Percent') ? 1000 : 1e10))
      throw new BadRequestException('نرخ یا ضریب حمل معتبر نیست.');
    rates[key] = n;
  }
  if (rates.roadPercent < 100) throw new BadRequestException('ضریب مسیر باید حداقل ۱۰۰ درصد باشد.');
  if (![rates.base, rates.km, rates.kg, rates.cubicMeter, rates.unit].some(value => value > 0))
    throw new BadRequestException('حداقل یکی از نرخ‌های پایه، مسافت، وزن، حجم یا واحد کالا باید بیشتر از صفر باشد.');
  return rates;
}
function hasBillableRate(rates: Rates) {
  return [rates.base, rates.km, rates.kg, rates.cubicMeter, rates.unit].some(value => Number.isSafeInteger(value) && value > 0);
}

type Point = [number, number];
function valid(p: Point) {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
}
function distance([x,y]: Point, [a,b]: Point) {
  const r = Math.PI / 180;
  const h = Math.sin((b-y)*r/2)**2 + Math.cos(y*r)*Math.cos(b*r)*Math.sin((a-x)*r/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}

type Physical = {
  shippingWeightG?: number; requiresRefrigeration?: boolean; fragile?: boolean;
  shippingDimensions?: { lengthMm:number; widthMm:number; heightMm:number };
};
type Order = CreateWalletCheckoutDto['orders'][number];
export function fare(order: Order, rates: Rates, products: Map<string,Physical>) {
  const snapshot = order.deliverySnapshot as { location?: {coordinates:Point}; origins?: Point[] };
  const target = snapshot?.location?.coordinates;
  if (!target || !valid(target) || !snapshot.origins?.some(valid))
    throw new BadRequestException('موقعیت مبدأ یا مقصد برای محاسبه کرایه موجود نیست.');
  const km = Math.min(...snapshot.origins.filter(valid).map(p=>distance(p,target))) * rates.roadPercent / 100;
  let load = 0, cold = false, fragile = false;
  for (const item of order.items) {
    const physical = products.get(String(item.productId));
    if (!physical) throw new BadRequestException('مشخصات کالا موجود نیست.');
    const qty = item.quantityMilli / 1000 * (item.unitConversionNumerator ?? 1) / (item.unitConversionDenominator ?? 1);
    const grams: Record<string,number> = { G:1, KG:1000, TON:1000000 };
    const weight = grams[item.baseUnitCode.toUpperCase()] ?? physical.shippingWeightG;
    const d = physical.shippingDimensions;
    const volume = d ? d.lengthMm*d.widthMm*d.heightMm/1e9 : 0;
    if ((rates.kg && !(Number(weight)>0)) || (rates.cubicMeter && !(volume>0)))
      throw new BadRequestException('وزن یا ابعاد لازم برای محاسبه کرایه کالا ثبت نشده است.');
    load += qty * (rates.unit + rates.kg*(weight ?? 0)/1000 + rates.cubicMeter*volume);
    cold ||= !!physical.requiresRefrigeration;
    fragile ||= !!physical.fragile;
  }
  const percent = 100 + (cold ? rates.coldPercent : 0) + (fragile ? rates.fragilePercent : 0);
  const express = Math.ceil((rates.base + rates.km*km + load)*percent/100);
  if (!Number.isSafeInteger(express) || express <= 0 || express > 1e12)
    throw new BadRequestException('تعرفه معتبر حمل برای این سفارش تنظیم نشده است.');
  return order.shippingMethod === 'platform_shared' ? Math.ceil(express/3) : express;
}

@Injectable()
export class ShippingService {
  constructor(@InjectConnection() private readonly db: Connection) {}
  private policies() {
    return this.db.collection<{_id:string; rates:Rates; version:string}>('customer_shipping_policy');
  }
  async policy() {
    const stored = await this.policies().findOne({_id:'current'});
    const rates = stored?.rates ?? defaults;
    return { rates, version: stored?.version ?? 'initial', configured: !!stored && hasBillableRate(rates) };
  }
  async save(input: Rates) {
    const rates = validateRates(input);
    const version = randomUUID();
    await this.policies().updateOne({_id:'current'}, {$set:{rates,version}}, {upsert:true});
    return { rates, version, configured: true };
  }
  async quote(customerId:string, {orders}:CreateWalletCheckoutDto, apply=false) {
    const method = orders[0]?.shippingMethod;
    if (!method || !['customer_pickup','platform_weekly','platform_express','platform_shared'].includes(method) ||
        orders.some(o=>o.shippingMethod!==method || o.buyerId!==customerId ||
          (method==='customer_pickup' ? o.fulfillmentMode!=='pickup' : o.fulfillmentMode!=='delivery' || !o.deliverySnapshot?.addressId)))
      throw new BadRequestException('روش تحویل یا مقصد سفارش معتبر نیست.');
    const free = method==='customer_pickup' || method==='platform_weekly';
    const policy = free ? {rates:defaults,version:'free-v1',configured:true} : await this.policy();
    if (!policy.configured) throw new BadRequestException('تعرفه معتبر حمل هنوز توسط مدیریت لجستیک تنظیم نشده است.');
    const {rates,version} = policy;
    const products = new Map<string,Physical>();
    if (!free) {
      const ids = orders.flatMap(o=>o.items.map(i=>new Types.ObjectId(i.productId)));
      const rows = await this.db.collection('products').find({_id:{$in:ids}}, {projection:{physical:1}}).toArray();
      for (const row of rows) products.set(String(row._id),row.physical ?? {});
    }
    const amounts = orders.map(o=>free ? 0 : fare(o,rates,products));
    const loads = orders.map(o=>[o.sellerSnapshot,o.deliverySnapshot,o.items]);
    const quoteId = createHash('sha256').update(JSON.stringify([customerId,method,version,loads,amounts])).digest('hex');
    if (apply) {
      if (!free && orders.some(o=>o.shippingQuoteId!==quoteId))
        throw new ConflictException('کرایه یا مشخصات سفارش تغییر کرده است. کرایه را دوباره بررسی کنید.');
      orders.forEach((o,i)=>{
        o.shippingMinor = amounts[i];
        o.shippingQuoteId = quoteId;
        o.deliverySnapshot = {...o.deliverySnapshot,shippingCostPending:false,shippingMinor:amounts[i],shippingPolicyVersion:version};
      });
    }
    return {quoteId, shippingMinor:amounts.reduce((sum,n)=>sum+n,0)};
  }
}

@Controller('panel/shipping-policy')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class ShippingPolicyController {
  constructor(private readonly shipping: ShippingService) {}
  @Get() read() { return this.shipping.policy(); }
  @Put() save(@Body() rates: Rates) { return this.shipping.save(rates); }
}
