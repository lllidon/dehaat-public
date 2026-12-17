import 'dotenv/config';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('MONGODB_URI is required.');
const dbName = process.env.MONGODB_DATABASE || 'dehaat_core';
await mongoose.connect(uri, { dbName });
const db = mongoose.connection.db;
if (!db) throw new Error('MongoDB database connection is unavailable.');
const roles = [
 ['customer','مشتری',false,['self']],
 ['dehaat_workspace','عضو پنل دهات',true,['self']],
 ['producer','تولیدکننده',true,['self','business','province','county','city','village']],
 ['service_provider','ارائه‌دهنده خدمات',true,['self','business','province','county','city','village']],
 ['inspector','ناظر و بازرس',true,['province','county','city','village','resource']],
 ['driver','راننده',true,['self','business','province','county','city']],
 ['business_owner','مالک کسب‌وکار',true,['self','business']],
 ['business_staff','کارمند کسب‌وکار',true,['business']],
 ['support','پشتیبانی',true,['resource']],
 ['finance','امور مالی',true,['business','resource']],
 ['regional_manager','مدیر منطقه',true,['province','county','city']],
];
const permissions = [
 ['customer.read','مشاهده مشتری'],['customer.create','ایجاد مشتری'],['customer.update','ویرایش مشتری'],['customer.archive','بایگانی مشتری'],
 ['platform.user.read','مشاهده کاربران پنل'],['platform.user.create','ایجاد کاربر پنل'],['platform.user.update','ویرایش کاربر پنل'],['platform.user.password','تغییر رمز کاربر پنل'],
 ['catalog.category.read','مشاهده دسته‌بندی'],['catalog.category.create','ایجاد دسته‌بندی'],['catalog.category.update','ویرایش دسته‌بندی'],['catalog.category.archive','بایگانی دسته‌بندی'],
 ['catalog.brand.read','مشاهده برند'],['catalog.brand.create','ایجاد برند'],['catalog.brand.update','ویرایش برند'],
 ['catalog.attribute.read','مشاهده فیلترهای دسته‌بندی'],['catalog.attribute.create','ایجاد فیلتر دسته‌بندی'],['catalog.attribute.update','ویرایش فیلتر دسته‌بندی'],
 ['catalog.unit.read','مشاهده واحدها'],['catalog.unit.create','ایجاد واحد'],['catalog.unit.update','ویرایش واحد'],['catalog.product.archive','بایگانی محصول'],
 ['customer.address.read','مشاهده آدرس'],
 ['organization.review.read','مشاهده درخواست ارتقای حساب'],['organization.review.submit','ارسال درخواست ارتقای حساب'],['organization.review.decide','بررسی درخواست ارتقای حساب'],
 ['logistics.driver.read','مشاهده رانندگان'],['logistics.driver.manage','مدیریت رانندگان'],['logistics.vehicle.read','مشاهده ناوگان'],['logistics.vehicle.manage','مدیریت ناوگان'],['logistics.request.read','مشاهده درخواست‌های حمل'],['logistics.trip.read','مشاهده سفرهای حمل'],['logistics.trip.create','ایجاد حمل تجمیعی'],['logistics.trip.update','مدیریت وضعیت سفر'],
 ['analytics.sales.read','مشاهده تحلیل فروش'],['customer.address.create','ایجاد آدرس'],['customer.address.update','ویرایش آدرس'],['customer.address.delete','حذف آدرس'],
 ['catalog.product.read','مشاهده محصول'],['catalog.product.create','ایجاد محصول'],['catalog.product.update','ویرایش محصول'],['catalog.product.publish','انتشار محصول'],
 ['order.read','مشاهده سفارش'],['order.accept','پذیرش سفارش'],['order.deliver','تحویل سفارش'],['order.manage','مدیریت وضعیت سفارش'],['order.financial.read','مشاهده تراکنش‌های مالی سفارش'],['order.payment.submit','ثبت رسید پرداخت سفارش'],['order.payment.review','تأیید یا رد تراکنش پرداخت سفارش'],
 ['inspection.create','ثبت بازرسی'],['inspection.approve','تأیید بازرسی'],
 ['wallet.read','مشاهده کیف پول'],['wallet.deposit.review','بررسی شارژ کارت‌به‌کارت کیف پول'],['wallet.manage','مدیریت کیف پول'],['wallet.settle','تسویه مالی'],['wallet.currency.manage','مدیریت واحدهای مالی و نرخ تبدیل'],['wallet.document.read','مشاهده اسناد مالی'],['wallet.reconcile','تطبیق و کنترل دفتر کل'],['wallet.adjust','ثبت اصلاحیه مالی'],['wallet.credit.manage','مدیریت اعتبار کیف پول'],['wallet.transfer','انتقال بین کیف پول‌ها'],
 ['role.assign','تخصیص نقش'],['role.revoke','لغو نقش'],
 ['structure.zone.read','مشاهده زون‌ها'],['structure.zone.create','ایجاد زون'],['structure.zone.update','ویرایش زون'],
 ['structure.branch.read','مشاهده شعب'],['structure.branch.create','ایجاد شعبه'],['structure.branch.update','ویرایش شعبه'],
 ['structure.staff.read','مشاهده کاربران شعب'],['structure.staff.create','ایجاد کاربر شعبه'],['structure.staff.update','ویرایش دسترسی کاربر شعبه'],
 ['order.assign','تخصیص سفارش به شعبه'],
];
const roleIds = new Map();
for (const [code,name,requiresApproval,allowedScopeTypes] of roles) {
 const role = await db.collection('roles').findOneAndUpdate({code}, {$setOnInsert:{code,name,requiresApproval,allowedScopeTypes,isSystem:true,isActive:true}}, {upsert:true,returnDocument:'after'});
 roleIds.set(code, role?._id);
}
const permissionIds = new Map();
for (const [code,name] of permissions) {
 const permission = await db.collection('permissions').findOneAndUpdate({code}, {$setOnInsert:{code,name,isActive:true}}, {upsert:true,returnDocument:'after'});
 permissionIds.set(code, permission?._id);
}
const mappings = {
 dehaat_workspace:[],
 customer:['customer.address.read','customer.address.create','customer.address.update','customer.address.delete','order.read'],
 producer:['catalog.product.read','order.read','order.accept'],
 service_provider:['order.read','order.accept'],
 inspector:['inspection.create','inspection.approve'],
 driver:['order.read','order.deliver'],
 business_owner:['catalog.product.read','catalog.product.create','catalog.product.update','order.read','order.accept'],
 business_staff:['catalog.product.read','order.read'],
 support:['customer.address.read','order.read'],
 finance:['wallet.read','wallet.deposit.review','wallet.manage','wallet.settle','wallet.transfer','wallet.document.read','wallet.reconcile','wallet.adjust','wallet.credit.manage','order.read','order.financial.read','order.payment.review'],
 regional_manager:['inspection.create','inspection.approve','order.read'],
};
for (const [roleCode,codes] of Object.entries(mappings)) for (const code of codes) {
 const roleId=roleIds.get(roleCode), permissionId=permissionIds.get(code);
 if(roleId&&permissionId) await db.collection('role_permissions').updateOne({roleId,permissionId},{$setOnInsert:{roleId,permissionId,createdAt:new Date(),updatedAt:new Date()}},{upsert:true});
}
await db.collection('staff_assignments').updateMany({roleCode:'finance',status:'active'},{$addToSet:{permissions:{$each:['order.payment.review','wallet.deposit.review','wallet.manage']}},$set:{updatedAt:new Date()}});
await db.collection('staff_assignments').updateMany({roleCode:'sales',status:'active'},{$addToSet:{permissions:{$each:['order.financial.read','order.payment.submit']}},$set:{updatedAt:new Date()}});
const currencies = [
 {code:'KARSA',name:'کارسا',symbol:'کارسا',decimals:0,isBase:true,isActive:true,description:'واحد اعتباری داخلی پلتفرم دهات.'},
 {code:'IRR',name:'ریال',symbol:'ریال',decimals:0,isBase:false,isActive:true,description:'واحد پول رسمی ریال.'},
 {code:'TOMAN',name:'تومان',symbol:'تومان',decimals:0,isBase:false,isActive:true,description:'واحد نمایش و محاسبه تومان؛ هر تومان برابر ده ریال.'},
];
for (const currency of currencies) await db.collection('wallet_currencies').updateOne({code:currency.code},{$setOnInsert:{...currency,createdAt:new Date(),updatedAt:new Date()}},{upsert:true});
const irrToToman=await db.collection('wallet_exchange_rates').findOne({sourceCurrencyCode:'IRR',targetCurrencyCode:'TOMAN',note:'seed:fixed-rial-toman-unit-conversion'});
if(!irrToToman) await db.collection('wallet_exchange_rates').insertOne({sourceCurrencyCode:'IRR',targetCurrencyCode:'TOMAN',numerator:1,denominator:10,validFrom:new Date('2020-01-01T00:00:00.000Z'),validUntil:null,isActive:true,note:'seed:fixed-rial-toman-unit-conversion',createdAt:new Date(),updatedAt:new Date()});
const tomanToIrr=await db.collection('wallet_exchange_rates').findOne({sourceCurrencyCode:'TOMAN',targetCurrencyCode:'IRR',note:'seed:fixed-rial-toman-unit-conversion'});
if(!tomanToIrr) await db.collection('wallet_exchange_rates').insertOne({sourceCurrencyCode:'TOMAN',targetCurrencyCode:'IRR',numerator:10,denominator:1,validFrom:new Date('2020-01-01T00:00:00.000Z'),validUntil:null,isActive:true,note:'seed:fixed-rial-toman-unit-conversion',createdAt:new Date(),updatedAt:new Date()});

let migrated=0;
const customers = db.collection('customers');
const addresses = db.collection('addresses');
const cursor = customers.find({$or:[{address:{$exists:true,$nin:['',null]}},{province:{$exists:true,$nin:['',null]}},{city:{$exists:true,$nin:['',null]}}]});
for await (const customer of cursor) {
 const existing = await addresses.findOne({customerId:customer._id,deletedAt:null});
 if(existing) continue;
 const fullAddress=[customer.province,customer.city,customer.address].filter(Boolean).join('، ');
 if(!fullAddress.trim()) continue;
 await addresses.insertOne({
  customerId:customer._id,title:'آدرس قبلی',type:'other',
  province:customer.province,city:customer.city,postalCode:customer.postalCode,
  fullAddress,location:customer.longitude!=null&&customer.latitude!=null?{type:'Point',coordinates:[customer.longitude,customer.latitude]}:undefined,
  isDefault:true,isActive:true,deletedAt:null,createdAt:new Date(),updatedAt:new Date(),
 });
 migrated++;
}
console.log(JSON.stringify({seededRoles:roles.length,seededPermissions:permissions.length,seededCurrencies:currencies.length,migratedLegacyAddresses:migrated}));
await mongoose.disconnect();
