import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

type CartItem = {
  id: string; productId: string; slug?: string; title?: string; name?: string; sku?: string;
  productSku?: string; qualityCode: string; qualityLabel?: string; sellerType: 'producer'|'business';
  sellerId: string; sellerName?: string; sellerCode?: string; offerId: string;
  imageUrl?: string; categoryName?: string; unitCode: string; unitName: string; baseUnitCode: string;
  quantity: number; unitOptions?: Array<{code:string;factorToBase?:number}>;
};
type Offer = {
  offerId: string; sellerType: 'producer'|'business'; sellerId: string; sellerName: string;
  sellerCode?: string; sellerTenantId?: string; sellerOrganizationId?: string;
  productId: string; productName: string; productSku: string; priceAmount: number; basePriceAmount?: number;
  currencyCode: string; unitCode: string; secondaryUnitCode?: string;
  secondaryToBaseNumerator?: number; secondaryToBaseDenominator?: number;
  availableQuantity: number; qualityStocks?: Array<{qualityCode:string;priceAmount?:number;availableQuantity:number}>;
  locations?: {latitude:number;longitude:number}[]; location?: {latitude:number;longitude:number};
  availableByQuality?: Record<string,number>;
};
type Ratio = { numerator:number; denominator:number; factor:number };

function apiBase(value: string | undefined, fallback: string) {
  const raw = (value || fallback).trim().replace(/\/+$/, '');
  if (!raw) return '';
  return /\/api$/i.test(raw) ? raw : raw + '/api';
}
function gcd(a:number,b:number):number { return b ? gcd(b,a%b) : Math.abs(a); }
function unitRatio(item:CartItem,offer:Offer):Ratio|null {
  const selected=String(item.unitCode||'').trim().toLowerCase();
  const offerUnit=String(offer.unitCode||item.baseUnitCode||'').trim().toLowerCase();
  const secondary=String(offer.secondaryUnitCode||'').trim().toLowerCase();
  let numerator=1,denominator=1;
  if(selected && secondary && selected===secondary){
    numerator=Number(offer.secondaryToBaseNumerator);
    denominator=Number(offer.secondaryToBaseDenominator);
    if(!Number.isSafeInteger(numerator)||numerator<=0||!Number.isSafeInteger(denominator)||denominator<=0)return null;
  } else if(selected!==offerUnit) {
    const mass:Record<string,number>={g:1,kg:1000,ton:1000000};
    const volume:Record<string,number>={ml:1,l:1000};
    if(mass[selected]&&mass[offerUnit]){numerator=mass[selected];denominator=mass[offerUnit];}
    else if(volume[selected]&&volume[offerUnit]){numerator=volume[selected];denominator=volume[offerUnit];}
    else return null;
  }
  const divisor=gcd(numerator,denominator)||1;
  numerator/=divisor;denominator/=divisor;
  return {numerator,denominator,factor:numerator/denominator};
}
function fail(message:string,status=400){return NextResponse.json({message},{status,headers:{'Cache-Control':'no-store'}});}
async function readJson(response:Response){return response.json().catch(()=>({}));}
function totalOrderAmount(orders:any[]):number|null {
  let total=0;
  for(const order of orders){
    const amount=Number(order?.grandTotalMinor);
    if(!Number.isSafeInteger(amount)||amount<=0||total>Number.MAX_SAFE_INTEGER-amount)return null;
    total+=amount;
  }
  return total;
}

export async function POST(request:NextRequest) {
  const session=request.cookies.get('dehaat_customer_session')?.value;
  if(!session)return fail('برای ثبت سفارش ابتدا وارد حساب مشتری شوید.',401);
  const cookie='dehaat_customer_session='+encodeURIComponent(session);
  const integrationKey=process.env.CORE_INTEGRATION_API_KEY?.trim()||'';
  const coreBase=apiBase(process.env.CORE_API_URL||process.env.NEXT_PUBLIC_CORE_API_URL,'http://localhost:6030/api');
  if(!integrationKey||Buffer.byteLength(integrationKey,'utf8')<32)return fail('کلید اتصال امن وب‌سایت به هسته مرکزی در تنظیمات تعریف نشده است.',503);
  let body:any;
  try{body=await request.json();}catch{return fail('اطلاعات سبد خرید معتبر نیست.');}
  const quoteOnly=body?.quoteOnly===true;
  const checkoutGroupId=quoteOnly ? crypto.randomUUID() : String(body?.checkoutGroupId||'');
  const items=Array.isArray(body?.items)?body.items as CartItem[]:[];
  const requestedPaymentMethod=String(body?.paymentMethod||'wallet');
  const paymentMethod=requestedPaymentMethod;
  const gatewayRequestId=String(body?.gatewayRequestId||'');
  const requestedDeliveryMethod=String(body?.deliveryMethod||'');
  // Keep old carts compatible while storing the new explicit shared-delivery method.
  const deliveryMethod=requestedDeliveryMethod==='platform_logistics'?'platform_shared':requestedDeliveryMethod;
  const note=String(body?.note||'').slice(0,1000);
  if(!/^[a-f0-9-]{36}$/i.test(checkoutGroupId))return fail('شناسه یکتای خرید معتبر نیست.');
  if(!items.length||items.length>100)return fail('تعداد اقلام سبد خرید معتبر نیست.');
  if(!['wallet','online'].includes(paymentMethod))return fail('روش پرداخت معتبر نیست.');
  if(paymentMethod==='online'&&!/^[A-Za-z0-9._:-]{12,100}$/.test(gatewayRequestId))return fail('شناسه یکتای تلاش پرداخت معتبر نیست.');
  if(!['platform_express','platform_shared','platform_weekly','customer_pickup'].includes(deliveryMethod))return fail('روش تحویل معتبر نیست.');

  try{
    let gatewayConfig:any=null;
    if(paymentMethod==='online'){
      const configResponse=await fetch(coreBase+'/customer/wallet/config',{headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(15000)});
      gatewayConfig=await readJson(configResponse);
      if(!configResponse.ok)return fail(gatewayConfig?.message||'دریافت تنظیمات درگاه ناموفق بود؛ دوباره وارد حساب شوید.',configResponse.status===401?401:503);
      if(gatewayConfig?.gateway?.enabled!==true)return fail('درگاه اینترنتی در حال حاضر برای پرداخت سفارش فعال نیست.',503);
    }
    const profileResponse=await fetch(coreBase+'/customer/profile',{headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(15000)});
    const customer:any=await readJson(profileResponse);
    if(!profileResponse.ok||!customer?.id)return fail('نشست مشتری معتبر نیست؛ دوباره وارد حساب شوید.',401);
    let deliveryAddress:any=null;
    if(deliveryMethod!=='customer_pickup'){
      const requestedAddressId=String(body?.deliveryAddressId||'').trim();
      if(!/^[a-f\d]{24}$/i.test(requestedAddressId))return fail('شناسه نشانی انتخاب‌شده معتبر نیست.');
      const addressResponse=await fetch(coreBase+'/customer/addresses',{headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(15000)});
      const addressPayload:any=await readJson(addressResponse);
      if(!addressResponse.ok)return fail('دریافت نشانی مشتری ناموفق بود؛ دوباره تلاش کنید.',503);
      const addresses=Array.isArray(addressPayload)?addressPayload:[];
      deliveryAddress=addresses.find((address:any)=>String(address.id||address._id)===requestedAddressId);
      if(!deliveryAddress)return fail('نشانی انتخاب‌شده در دفترچه نشانی‌های این حساب وجود ندارد؛ موقعیت تحویل را دوباره انتخاب کنید.',409);
      if(!deliveryAddress.location?.coordinates||!deliveryAddress.provinceCode)return fail('نشانی انتخاب‌شده باید دارای موقعیت نقشه و استان معتبر باشد؛ ابتدا آن را اصلاح کنید.',409);
    }

    const uniqueProductIds=[...new Set(items.map(item=>String(item?.productId||'')))];
    if(uniqueProductIds.some(id=>!/^[a-f\d]{24}$/i.test(id)))return fail('شناسه یکی از محصولات سبد معتبر نیست.');
    const offerResponses=await Promise.all(uniqueProductIds.map(async productId=>{
      const response=await fetch(new URL('/api/marketplace/product-offers?coreProductId='+encodeURIComponent(productId),request.nextUrl.origin),{cache:'no-store',signal:AbortSignal.timeout(35000)});
      const payload:any=await readJson(response);
      if(!response.ok)throw new Error(String(payload?.message||'دریافت عرضه فروشندگان ناموفق بود.'));
      return [productId,Array.isArray(payload?.items)?payload.items as Offer[]:[]] as const;
    }));
    const offersByProduct=new Map(offerResponses);

    const groups=new Map<string,{seller:Offer;items:any[];origins:number[][]}>();
    const producerDemand=new Map<string,number>();
    for(const raw of items){
      const item=raw;
      if(!item||typeof item!=='object'||!['producer','business'].includes(item.sellerType)||
         !/^[a-f\d]{24}$/i.test(String(item.sellerId||''))||!/^[a-f\d]{24}$/i.test(String(item.offerId||''))||
         !Number.isFinite(item.quantity)||item.quantity<=0||item.quantity>9999||
         Math.abs(item.quantity*1000-Math.round(item.quantity*1000))>0.000001||
         !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(String(item.unitCode||''))||
         !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(String(item.baseUnitCode||''))||
         !/^[A-Z0-9]$/i.test(String(item.qualityCode||'')))return fail('یکی از اقلام سبد اطلاعات ناقص یا نامعتبر دارد.');
      const candidates=offersByProduct.get(item.productId)||[];
      const offer=candidates.find(candidate=>candidate.sellerType===item.sellerType&&candidate.sellerId===item.sellerId&&candidate.offerId===item.offerId);
      if(!offer)return fail('عرضه انتخاب‌شده برای '+String(item.title||item.name||'یکی از کالاها')+' دیگر فعال نیست؛ سبد را تازه‌سازی کنید.',409);
      if(String(offer.currencyCode||'').toUpperCase()!=='IRR')return fail('پرداخت کیف پول در حال حاضر فقط برای سفارش‌های ریالی فعال است.',409);
      const ratio=unitRatio(item,offer);
      if(!ratio||!Number.isFinite(ratio.factor)||ratio.factor<=0)return fail('تبدیل واحد یکی از کالاها دیگر معتبر نیست؛ واحد خرید را بررسی کنید.',409);
      const qualityRows=Array.isArray(offer.qualityStocks)?offer.qualityStocks:[];
      const qualityStock=qualityRows.find(stock=>String(stock.qualityCode)===String(item.qualityCode));
      const availabilityMap=offer.availableByQuality;
      const hasMapped=Boolean(availabilityMap&&Object.prototype.hasOwnProperty.call(availabilityMap,item.qualityCode));
      const qualityExists=qualityRows.length?Boolean(qualityStock):availabilityMap?hasMapped:true;
      if(!qualityExists)return fail('کیفیت انتخاب‌شده دیگر توسط فروشنده عرضه نمی‌شود.',409);
      const availableInOfferUnit=hasMapped?Math.max(0,Number(availabilityMap?.[item.qualityCode])||0):
        qualityStock?Math.max(0,Number(qualityStock.availableQuantity)||0):Math.max(0,Number(offer.availableQuantity)||0);
      const sourcePrice=qualityStock?.priceAmount??(!qualityRows.length?(offer.basePriceAmount??offer.priceAmount):undefined);
      const basePrice=Number(sourcePrice);
      if(!Number.isSafeInteger(basePrice)||basePrice<=0)return fail('قیمت کیفیت انتخابی معتبر نیست؛ از فروشنده استعلام بگیرید.',409);
      const unitPrice=Math.ceil(basePrice*ratio.factor);
      const availableQuantity=availableInOfferUnit/ratio.factor;
      if(!Number.isSafeInteger(unitPrice)||unitPrice<=0||item.quantity>availableQuantity+0.000001)return fail('موجودی آزاد برای مقدار درخواستی کافی نیست.',409);
      // Producer stock is shared by every cart line for the same offer and quality,
      // including lines using different sales units. Check aggregate base-unit demand.
      if(item.sellerType==='producer'){
        const offerBase=String(offer.unitCode||'').trim().toLowerCase();
        if(!offerBase||String(item.baseUnitCode).trim().toLowerCase()!==offerBase)return fail('واحد پایه عرضه تغییر کرده است؛ سبد خرید را تازه‌سازی کنید.',409);
        const key=[item.sellerId,item.offerId,item.qualityCode].join(':');
        const demand=(producerDemand.get(key)||0)+item.quantity*ratio.factor;
        if(!Number.isFinite(demand)||demand>availableInOfferUnit+0.000001)return fail('مجموع مقدار انتخاب‌شده از موجودی آزاد این کیفیت بیشتر است.',409);
        producerDemand.set(key,demand);
      }
      const sellerOrganizationId=/^[a-f\d]{24}$/i.test(String((offer as any).sellerOrganizationId||offer.sellerId))?String((offer as any).sellerOrganizationId||offer.sellerId):undefined;
      const sellerTenantId=/^[a-f\d]{24}$/i.test(String((offer as any).sellerTenantId||''))?String((offer as any).sellerTenantId):undefined;
      const sellerKey=String(item.sellerType)+':'+String(item.sellerId);
      const group=groups.get(sellerKey)||{seller:offer,items:[],origins:[] as number[][]};
      const sites=offer.locations?.length ? offer.locations : offer.location ? [offer.location] : [];
      for(const site of sites) {
        if(site.latitude!=null && site.longitude!=null) group.origins.push([Number(site.longitude),Number(site.latitude)]);
      }
      group.items.push({
        productId:item.productId,sourceItemId:String(item.id||''),sourceProductId:item.productId,
        productSku:String(item.productSku||item.sku||offer.productSku||''),
        qualityCode:String(item.qualityCode),qualityLabel:String(item.qualityLabel||''),
        productName:String(item.title||item.name||offer.productName||''),
        sellerTenantId,sellerOrganizationId,
        quantityMilli:Math.round(item.quantity*1000),
        unitCode:String(item.unitCode).toUpperCase(),unitName:String(item.unitName||item.unitCode),
        baseUnitCode:String(offer.unitCode).toUpperCase(),
        unitConversionNumerator:ratio.numerator,unitConversionDenominator:ratio.denominator,
        sellerUnitPriceMinor:unitPrice,customerUnitPriceMinor:unitPrice,
        offerId:String(offer.offerId),imageUrl:String(item.imageUrl||''),
        productSnapshot:{slug:String(item.slug||''),sku:String(item.sku||''),productSku:String(item.productSku||''),qualityCode:String(item.qualityCode),qualityLabel:String(item.qualityLabel||''),categoryName:String(item.categoryName||''),imageUrl:String(item.imageUrl||'')},
        variantSnapshot:{qualityCode:String(item.qualityCode),unitCode:String(item.unitCode),unitName:String(item.unitName||item.unitCode)},
      });
      groups.set(sellerKey,group);
    }

    const orders=[...groups.entries()].map(([sellerKey,group])=>{
      const seller=group.seller;
      const sellerOrganizationId=/^[a-f\d]{24}$/i.test(String((seller as any).sellerOrganizationId||seller.sellerId))?String((seller as any).sellerOrganizationId||seller.sellerId):undefined;
      const sellerTenantId=/^[a-f\d]{24}$/i.test(String((seller as any).sellerTenantId||''))?String((seller as any).sellerTenantId):undefined;
      return {
        channel:'b2c',sourceSystem:'dehaat-b2c',
        idempotencyKey:'dehaat-b2c:checkout:'+checkoutGroupId+':'+sellerKey,
        sourceOrderId:checkoutGroupId+':'+sellerKey,checkoutGroupId,
        buyerType:'customer',buyerId:String(customer.id),
        buyerSnapshot:{id:String(customer.id),name:[customer.firstName,customer.lastName].filter(Boolean).join(' '),firstName:customer.firstName,lastName:customer.lastName,mobile:customer.mobile,email:customer.email??null,provinceCode:deliveryAddress?.provinceCode,cityCode:deliveryAddress?.cityCode},
        sellerOrganizationId,sellerTenantId,
        sellerSnapshot:{id:String(seller.sellerId),name:String(seller.sellerName||''),code:String(seller.sellerCode||''),type:seller.sellerType},
        paymentMethod:'wallet',paymentTerms:'prepaid',
        fulfillmentMode:deliveryMethod==='customer_pickup'?'pickup':'delivery',
        shippingMethod:deliveryMethod,
        shippingQuoteId:typeof body?.shippingQuoteId==='string' ? body.shippingQuoteId : undefined,
        deliverySnapshot:deliveryAddress?{
          method:deliveryMethod,confirmed:true,addressId:deliveryAddress.id||deliveryAddress._id,
          title:deliveryAddress.title,recipientName:deliveryAddress.recipientName,recipientMobile:deliveryAddress.recipientMobile,
          provinceCode:deliveryAddress.provinceCode,province:deliveryAddress.province,county:deliveryAddress.county,
          cityCode:deliveryAddress.cityCode,city:deliveryAddress.city,village:deliveryAddress.village,
          district:deliveryAddress.district,street:deliveryAddress.street,alley:deliveryAddress.alley,
          plaque:deliveryAddress.plaque,unit:deliveryAddress.unit,postalCode:deliveryAddress.postalCode,
          fullAddress:deliveryAddress.fullAddress,location:deliveryAddress.location,
          deliveryInstructions:deliveryAddress.deliveryInstructions,origins:group.origins,
        }:{method:'customer_pickup',confirmed:true,shippingCostPending:false},
        currencyCode:'IRR',items:group.items,note,
      };
    });
    const paidDelivery=deliveryMethod==='platform_express'||deliveryMethod==='platform_shared';
    if(quoteOnly){
      const response=await fetch(coreBase+'/integration/customer-wallet-checkouts/quote',{
        method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','x-core-integration-key':integrationKey,Cookie:cookie},
        body:JSON.stringify({checkoutGroupId,orders}),cache:'no-store',signal:AbortSignal.timeout(15000),
      });
      const quote=await readJson(response);
      if(!response.ok)return fail(String(quote?.message||'استعلام کرایه ناموفق بود.'),response.status);
      return NextResponse.json(quote,{headers:{'Cache-Control':'no-store'}});
    }
    if(paidDelivery && !/^[a-f0-9]{64}$/.test(String(body?.shippingQuoteId||'')))return fail('ابتدا کرایه ارسال را استعلام کنید.',409);
    const checkoutPath=paymentMethod==='online'
      ? '/integration/customer-wallet-checkouts/pending'
      : '/integration/customer-wallet-checkouts';
    const checkoutResponse=await fetch(coreBase+checkoutPath,{
      method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','x-core-integration-key':integrationKey,Cookie:cookie},
      body:JSON.stringify({checkoutGroupId,orders}),cache:'no-store',signal:AbortSignal.timeout(60000),
    });
    const result:any=await readJson(checkoutResponse);
    if(!checkoutResponse.ok)return NextResponse.json({message:result?.message||'ثبت سفارش و پرداخت از کیف پول ناموفق بود.',details:result},{status:checkoutResponse.status,headers:{'Cache-Control':'no-store'}});
    if(paymentMethod==='wallet'||result?.allPaid===true){
      return NextResponse.json(result,{headers:{'Cache-Control':'no-store'}});
    }

    let checkoutResult=result;
    let amountToFund=0;
    const paidGatewayResponse=await fetch(
      coreBase+'/customer/wallet/checkout-groups/'+encodeURIComponent(checkoutGroupId)+'/paid-gateway',
      {headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(15000)},
    );
    const paidGatewayPayload:any=await readJson(paidGatewayResponse);
    if(!paidGatewayResponse.ok)return fail(paidGatewayPayload?.message||'وضعیت پرداخت قبلی این سبد قابل بررسی نیست؛ برای جلوگیری از شارژ تکراری دوباره تلاش کنید.',paidGatewayResponse.status===401?401:503);
    const previousPaidCheckout=Boolean(paidGatewayPayload?.payment?.id);

    if(previousPaidCheckout){
      const walletCheckoutResponse=await fetch(coreBase+'/integration/customer-wallet-checkouts',{
        method:'POST',
        headers:{Accept:'application/json','Content-Type':'application/json','x-core-integration-key':integrationKey,Cookie:cookie},
        body:JSON.stringify({checkoutGroupId,orders}),
        cache:'no-store',
        signal:AbortSignal.timeout(60000),
      });
      checkoutResult=await readJson(walletCheckoutResponse);
      if(!walletCheckoutResponse.ok){
        return NextResponse.json({message:checkoutResult?.message||'تسویه سفارش‌های دارای پرداخت قبلی ناموفق بود.',details:checkoutResult},{status:walletCheckoutResponse.status,headers:{'Cache-Control':'no-store'}});
      }
      if(checkoutResult?.allPaid===true){
        return NextResponse.json(checkoutResult,{headers:{'Cache-Control':'no-store'}});
      }
      const walletResponse=await fetch(coreBase+'/customer/wallet',{
        headers:{Accept:'application/json',Cookie:cookie},
        cache:'no-store',
        signal:AbortSignal.timeout(15000),
      });
      const walletPayload:any=await readJson(walletResponse);
      if(!walletResponse.ok)return fail('وضعیت موجودی کیف پول برای تکمیل پرداخت قابل بررسی نیست؛ دوباره تلاش کنید.',503);
      const walletItems=Array.isArray(walletPayload?.items)?walletPayload.items:[];
      const availableMinor=Number(walletItems.find((wallet:any)=>wallet.currencyCode==='IRR')?.availableMinor);
      if(!Number.isSafeInteger(availableMinor)||availableMinor<0)return fail('موجودی کیف پول برای محاسبه مبلغ پرداخت معتبر نیست.',503);
      const remainingOrders=Array.isArray(checkoutResult?.orders)
        ? checkoutResult.orders.filter((order:any)=>order?.paymentStatus!=='paid')
        : [];
      const remainingTotal=totalOrderAmount(remainingOrders);
      if(remainingTotal===null)return fail('مبلغ باقی‌مانده یکی از سفارش‌ها معتبر نیست.',409);
      amountToFund=remainingTotal-availableMinor;
      if(amountToFund<=0){
        return fail('موجودی کیف پول کافی است، اما تسویه سفارش کامل نشد؛ وضعیت سفارش‌ها را دوباره بررسی کنید.',409);
      }
    } else {
      const pendingOrders=Array.isArray(result?.orders)
        ? result.orders.filter((order:any)=>order?.paymentStatus!=='paid')
        : [];
      const pendingTotal=totalOrderAmount(pendingOrders);
      if(pendingTotal===null)return fail('مبلغ یکی از سفارش‌های پرداخت‌نشده معتبر نیست.',409);
      amountToFund=pendingTotal;
    }

    if(!Number.isSafeInteger(amountToFund)||amountToFund<=0){
      return fail('مبلغ باقی‌مانده سفارش‌ها برای ایجاد پرداخت درگاه معتبر نیست.',409);
    }
    const minimumAmount=Number(gatewayConfig?.minimumAmountMinor)||1000;
    const maximumAmount=Number(gatewayConfig?.maximumAmountMinor)||Number.MAX_SAFE_INTEGER;
    const gatewayAmount=Math.max(amountToFund,minimumAmount);
    if(!Number.isSafeInteger(gatewayAmount)||gatewayAmount>maximumAmount){
      return fail('مبلغ سبد از سقف مجاز هر تراکنش درگاه بیشتر است؛ سفارش را به چند پرداخت تقسیم کنید یا از کیف پول استفاده کنید.',400);
    }
    const pendingGatewayResponse=await fetch(
      coreBase+'/customer/wallet/checkout-groups/'+encodeURIComponent(checkoutGroupId)+'/pending-gateway',
      {headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(15000)},
    );
    const pendingGatewayPayload:any=await readJson(pendingGatewayResponse);
    if(!pendingGatewayResponse.ok)return fail(pendingGatewayPayload?.message||'وضعیت درخواست پرداخت قبلی قابل بررسی نیست؛ برای جلوگیری از پرداخت تکراری دوباره تلاش کنید.',pendingGatewayResponse.status===401?401:pendingGatewayResponse.status);
    const reusablePayment=pendingGatewayPayload?.payment;
    if(reusablePayment){
      if(!Number.isSafeInteger(Number(reusablePayment.amountMinor))||Number(reusablePayment.amountMinor)<=0||!reusablePayment.redirectUrl){
        return fail('درخواست درگاه قبلی قابل بازیابی نیست؛ وضعیت آن را از پشتیبانی پیگیری کنید.',409);
      }
      return NextResponse.json({
        ...checkoutResult,
        redirectUrl:reusablePayment.redirectUrl,
        gatewayPaymentId:reusablePayment.id,
        gatewayMode:reusablePayment.provider==='dehaat-test'?'test':'online',
        gatewayAmountMinor:Number(reusablePayment.amountMinor),
      },{headers:{'Cache-Control':'no-store'}});
    }
    const testMode=gatewayConfig?.gateway?.testMode===true;
    const gatewayPath=testMode?'/customer/wallet/test-gateway':'/customer/wallet/gateway';
    const gatewayResponse=await fetch(coreBase+gatewayPath,{
      method:'POST',
      headers:{Accept:'application/json','Content-Type':'application/json',Cookie:cookie},
      body:JSON.stringify({
        amountMinor:gatewayAmount,
        requestKey:'cart-checkout:'+checkoutGroupId+':'+gatewayRequestId,
        checkoutGroupId,
      }),
      cache:'no-store',
      signal:AbortSignal.timeout(25000),
    });
    const gatewayResult:any=await readJson(gatewayResponse);
    if(!gatewayResponse.ok||!gatewayResult?.redirectUrl){
      const recoveryResponse=await fetch(
        coreBase+'/customer/wallet/checkout-groups/'+encodeURIComponent(checkoutGroupId)+'/pending-gateway',
        {headers:{Accept:'application/json',Cookie:cookie},cache:'no-store',signal:AbortSignal.timeout(10000)},
      ).catch(()=>null);
      const recovery:any=recoveryResponse?await readJson(recoveryResponse):{};
      const recoveredPayment=recovery?.payment;
      if(recoveryResponse?.ok&&recoveredPayment&&Number.isSafeInteger(Number(recoveredPayment.amountMinor))&&Number(recoveredPayment.amountMinor)>0&&recoveredPayment.redirectUrl){
        return NextResponse.json({
          ...checkoutResult,
          redirectUrl:recoveredPayment.redirectUrl,
          gatewayPaymentId:recoveredPayment.id,
          gatewayMode:recoveredPayment.provider==='dehaat-test'?'test':'online',
          gatewayAmountMinor:Number(recoveredPayment.amountMinor),
        },{headers:{'Cache-Control':'no-store'}});
      }
      return NextResponse.json({
        message:gatewayResult?.message||'ایجاد پرداخت درگاه ناموفق بود. سفارش‌ها ثبت شده‌اند و می‌توانید دوباره تلاش کنید.',
        checkoutGroupId,
        orders:checkoutResult.orders,
      },{status:gatewayResponse.status||503,headers:{'Cache-Control':'no-store'}});
    }
    return NextResponse.json({
      ...checkoutResult,
      redirectUrl:gatewayResult.redirectUrl,
      gatewayPaymentId:gatewayResult.id,
      gatewayMode:testMode?'test':'online',
      gatewayAmountMinor:gatewayAmount,
    },{headers:{'Cache-Control':'no-store'}});
  }catch(error:any){
    return fail(error instanceof Error?error.message:'ثبت سفارش از کیف پول ناموفق بود.',503);
  }
}
