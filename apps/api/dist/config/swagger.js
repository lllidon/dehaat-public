"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.businessSwaggerUiOptions = exports.businessSwaggerDocumentOptions = void 0;
exports.createBusinessSwaggerConfig = createBusinessSwaggerConfig;
const swagger_1 = require("@nestjs/swagger");
function createBusinessSwaggerConfig() {
    return new swagger_1.DocumentBuilder()
        .setTitle('Dehaat Business API')
        .setDescription([
        'رابط برنامه‌نویسی زیرسیستم کسب‌وکار دهات.',
        '',
        'تمام مسیرهای عملیاتی زیر محدوده Tenant احراز‌شده اجرا می‌شوند. شناسه کسب‌وکار یا نام دیتابیس نباید از سمت کاربر برای انتخاب دیتابیس مورد اعتماد قرار گیرد؛ Tenant از طریق هسته دهات resolve می‌شود.',
        '',
        'برای مسیرهای محافظت‌شده، ابتدا از مسیرهای ورود استفاده کنید و access token را با قالب Bearer وارد کنید. مجوزهای هر عملیات در لایه API کنترل می‌شوند.',
        '',
        'واحد پول در مدل‌های مالی به‌صورت مقدار صحیح در کوچک‌ترین واحد پول Tenant و همراه با کد ارز نگهداری می‌شود.',
    ].join('\n'))
        .setVersion('0.1.0')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Business staff access token' }, 'bearer')
        .addTag('auth', 'ورود، نشست و مدیریت اعتبارنامه کاربران کسب‌وکار')
        .addTag('health', 'سلامت سرویس')
        .addTag('locations', 'اطلاعات استان و شهر از هسته دهات')
        .addTag('business-profile', 'پروفایل و تنظیمات پایه کسب‌وکار')
        .addTag('business-catalog', 'دسته‌بندی، برند، ویژگی و محصول')
        .addTag('customers', 'مشتریان اختصاصی Tenant')
        .addTag('inventory', 'انبار، موجودی، رسید، اصلاح و انتقال')
        .addTag('sales', 'سبد خرید، فاکتور فروش و سفارش بازارگاه')
        .addTag('procurement', 'خرید و فاکتورهای تأمین')
        .addTag('accounting', 'گزارش‌ها و اطلاعات حسابداری')
        .addTag('business-users', 'کاربران داخلی کسب‌وکار')
        .addTag('business-roles', 'نقش‌ها و مجوزهای کاربران')
        .addTag('units', 'واحدهای اندازه‌گیری و تبدیل')
        .build();
}
exports.businessSwaggerDocumentOptions = {
    operationIdFactory: (controllerKey, methodKey) => controllerKey + '_' + methodKey,
};
exports.businessSwaggerUiOptions = {
    persistAuthorization: true,
    filter: true,
    displayRequestDuration: true,
    docExpansion: 'none',
    tagsSorter: 'alpha',
    operationsSorter: 'alpha',
};
//# sourceMappingURL=swagger.js.map