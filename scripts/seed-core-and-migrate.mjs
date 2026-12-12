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
 ['catalog.unit.read','مشاهده واحدها'],['catalog.unit.create','ایجاد واحد'],['catalog.product.archive','بایگانی محصول'],
 ['customer.address.read','مشاهده آدرس'],
 ['organization.review.read','مشاهده درخواست ارتقای حساب'],['organization.review.submit','ارسال درخواست ارتقای حساب'],['organization.review.decide','بررسی درخواست ارتقای حساب'],
 ['logistics.driver.read','مشاهده رانندگان'],['logistics.driver.manage','مدیریت رانندگان'],['logistics.vehicle.read','مشاهده ناوگان'],['logistics.vehicle.manage','مدیریت ناوگان'],['logistics.request.read','مشاهده درخواست‌های حمل'],['logistics.trip.read','مشاهده سفرهای حمل'],['logistics.trip.create','ایجاد حمل تجمیعی'],['logistics.trip.update','مدیریت وضعیت سفر'],
 ['analytics.sales.read','مشاهده تحلیل فروش'],['customer.address.create','ایجاد آدرس'],['customer.address.update','ویرایش آدرس'],['customer.address.delete','حذف آدرس'],
 ['catalog.product.read','مشاهده محصول'],['catalog.product.create','ایجاد محصول'],['catalog.product.update','ویرایش محصول'],['catalog.product.publish','انتشار محصول'],
 ['order.read','مشاهده سفارش'],['order.accept','پذیرش سفارش'],['order.deliver','تحویل سفارش'],
 ['inspection.create','ثبت بازرسی'],['inspection.approve','تأیید بازرسی'],
 ['wallet.read','مشاهده کیف پول'],['wallet.settle','تسویه مالی'],
 ['role.assign','تخصیص نقش'],['role.revoke','لغو نقش'],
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
 customer:['customer.address.read','customer.address.create','customer.address.update','customer.address.delete','order.read'],
 producer:['catalog.product.read','order.read','order.accept'],
 service_provider:['order.read','order.accept'],
 inspector:['inspection.create','inspection.approve'],
 driver:['order.read','order.deliver'],
 business_owner:['catalog.product.read','catalog.product.create','catalog.product.update','order.read','order.accept'],
 business_staff:['catalog.product.read','order.read'],
 support:['customer.address.read','order.read'],
 finance:['wallet.read','wallet.settle','order.read'],
 regional_manager:['inspection.create','inspection.approve','order.read'],
};
for (const [roleCode,codes] of Object.entries(mappings)) for (const code of codes) {
 const roleId=roleIds.get(roleCode), permissionId=permissionIds.get(code);
 if(roleId&&permissionId) await db.collection('role_permissions').updateOne({roleId,permissionId},{$setOnInsert:{roleId,permissionId,createdAt:new Date(),updatedAt:new Date()}},{upsert:true});
}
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
console.log(JSON.stringify({seededRoles:roles.length,seededPermissions:permissions.length,migratedLegacyAddresses:migrated}));
await mongoose.disconnect();
