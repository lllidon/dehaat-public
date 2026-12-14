"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequirePermissions = exports.systemRoleDefinitions = exports.businessPermissionKeys = exports.businessPermissionCatalog = exports.businessPermissionGroups = exports.businessPermissionKey = exports.businessRoles = void 0;
exports.permissionsForRole = permissionsForRole;
const common_1 = require("@nestjs/common");
exports.businessRoles = ['owner', 'management', 'sales', 'inventory', 'finance', 'procurement', 'cashier', 'viewer'];
exports.businessPermissionKey = 'businessPermissions';
exports.businessPermissionGroups = [
    { key: 'dashboard', label: 'داشبورد', permissions: [{ key: 'dashboard.read', label: 'مشاهده داشبورد' }] },
    { key: 'customers', label: 'مشتریان', permissions: [
            { key: 'customers.read', label: 'مشاهده مشتریان' }, { key: 'customers.write', label: 'ایجاد و ویرایش مشتریان' },
        ] },
    { key: 'catalog', label: 'کالا و قیمت‌گذاری', permissions: [
            { key: 'catalog.read', label: 'مشاهده کاتالوگ' }, { key: 'products.read', label: 'مشاهده محصولات' },
            { key: 'catalog.write', label: 'ایجاد و ویرایش محصولات' }, { key: 'pricing.read', label: 'مشاهده قیمت‌ها' },
            { key: 'pricing.manage', label: 'مدیریت قیمت‌گذاری' },
        ] },
    { key: 'sales', label: 'فروش و دریافت', permissions: [
            { key: 'carts.manage', label: 'مدیریت سبد خرید' }, { key: 'invoices.read', label: 'مشاهده فاکتورها' },
            { key: 'invoices.create', label: 'ایجاد فاکتور' }, { key: 'invoices.issue', label: 'صدور و نهایی‌سازی فاکتور' },
            { key: 'payments.create', label: 'ثبت دریافت وجه' },
        ] },
    { key: 'inventory', label: 'انبارداری', permissions: [
            { key: 'warehouses.read', label: 'مشاهده انبارها' }, { key: 'warehouses.manage', label: 'مدیریت انبارها' },
            { key: 'inventory.read', label: 'مشاهده موجودی' }, { key: 'inventory.write', label: 'ثبت گردش و اصلاح موجودی' },
        ] },
    { key: 'accounting', label: 'حسابداری و گزارش', permissions: [
            { key: 'accounting.read', label: 'مشاهده حسابداری' }, { key: 'accounting.write', label: 'ثبت عملیات حسابداری' },
            { key: 'reports.read', label: 'مشاهده گزارش‌ها' },
        ] },
    { key: 'procurement', label: 'تدارکات', permissions: [
            { key: 'procurement.manage', label: 'مدیریت تدارکات' }, { key: 'suppliers.read', label: 'مشاهده تأمین‌کنندگان' },
            { key: 'suppliers.write', label: 'مدیریت تأمین‌کنندگان' },
        ] },
    { key: 'producer', label: 'پروفایل تولیدکننده', permissions: [
            { key: 'producer.profile.read', label: 'مشاهده پروفایل تولیدکننده' },
            { key: 'producer.profile.manage', label: 'مدیریت پروفایل تولیدکننده' },
        ] },
    { key: 'services', label: 'درخواست خدمات', permissions: [
            { key: 'service.requests.read', label: 'مشاهده درخواست‌های خدمت' },
            { key: 'service.requests.create', label: 'ثبت درخواست خدمت' },
        ] },
    { key: 'administration', label: 'مدیریت سامانه', permissions: [
            { key: 'users.manage', label: 'مدیریت کارکنان' }, { key: 'roles.manage', label: 'مدیریت نقش‌ها و دسترسی‌ها' },
            { key: 'settings.manage', label: 'مدیریت تنظیمات' },
        ] },
];
exports.businessPermissionCatalog = exports.businessPermissionGroups.flatMap(group => group.permissions);
exports.businessPermissionKeys = new Set(exports.businessPermissionCatalog.map(permission => permission.key));
exports.systemRoleDefinitions = [
    { code: 'owner', name: 'مالک کسب‌وکار', description: 'دسترسی کامل و غیرقابل واگذاری مالک', permissions: ['*'] },
    { code: 'management', name: 'مدیریت', description: 'مدیریت کامل عملیات کسب‌وکار', permissions: ['*'] },
    { code: 'sales', name: 'فروش', description: 'مدیریت مشتری، سبد خرید و فاکتور', permissions: ['customers.read', 'customers.write', 'catalog.read', 'pricing.read', 'carts.manage', 'invoices.read', 'invoices.create', 'invoices.issue', 'payments.create', 'warehouses.read', 'inventory.read', 'reports.read'] },
    { code: 'inventory', name: 'انبارداری', description: 'مدیریت انبار و گردش موجودی', permissions: ['catalog.read', 'products.read', 'warehouses.read', 'warehouses.manage', 'inventory.read', 'inventory.write', 'reports.read'] },
    { code: 'finance', name: 'مالی', description: 'دسترسی به دریافت‌ها و حسابداری', permissions: ['customers.read', 'invoices.read', 'payments.create', 'accounting.read', 'accounting.write', 'pricing.read', 'reports.read'] },
    { code: 'procurement', name: 'تدارکات', description: 'مدیریت خرید و تأمین کالا', permissions: ['catalog.read', 'products.read', 'warehouses.read', 'inventory.read', 'inventory.write', 'procurement.manage', 'suppliers.read', 'suppliers.write', 'service.requests.read', 'service.requests.create', 'reports.read'] },
    { code: 'cashier', name: 'صندوق‌دار', description: 'ثبت فروش و دریافت وجه', permissions: ['customers.read', 'customers.write', 'catalog.read', 'pricing.read', 'carts.manage', 'invoices.read', 'invoices.create', 'invoices.issue', 'payments.create', 'warehouses.read', 'inventory.read'] },
    { code: 'viewer', name: 'مشاهده‌گر', description: 'مشاهده اطلاعات مجاز کسب‌وکار بدون عملیات نوشتن', permissions: ['dashboard.read', 'customers.read', 'catalog.read', 'products.read', 'pricing.read', 'invoices.read', 'warehouses.read', 'inventory.read', 'accounting.read', 'reports.read'] },
];
const rolePermissions = Object.fromEntries(exports.systemRoleDefinitions.map(role => [role.code, role.permissions]));
function permissionsForRole(role) {
    return rolePermissions[role] ?? [];
}
const RequirePermissions = (...permissions) => (0, common_1.SetMetadata)(exports.businessPermissionKey, permissions);
exports.RequirePermissions = RequirePermissions;
//# sourceMappingURL=access.js.map