# Core Panel Migration Map

## منبع بررسی‌شده

sarichain-panel روی main؛ featureهای auth، catalog، directory، financial، home-slides، inspections، inventory، locations، members، organization، pilot، tracking و transport بررسی شدند.

## نگاشت و طبقه‌بندی

| Feature منبع | مقصد احتمالی | تصمیم |
|---|---|---|
| auth | Core Panel | انتقال UI؛ هویت از Core |
| catalog | Core Panel | مدیریت کاتالوگ مرجع |
| members / organization | Core Panel | مدیریت مرکزی |
| directory / inspections | Core Panel | moderation و policy |
| locations | Core Panel | مدیریت مکان مرجع |
| transport | Core Panel | سیاست/عملیات لجستیک Core |
| tracking | Core Panel | داشبورد مجاز و تجمیعی |
| home-slides | Website/B2C | انتقال به owner محتوای واقعی |
| inventory | Business یا Core Ops | تفکیک موجودی پلتفرم از موجودی Tenant |
| financial | Business/Core Finance | تفکیک دفتر کل کسب‌وکار از تسویه پلتفرم |
| pilot | نیازمند بررسی | مالکیت بر اساس workflow واقعی |

## قانون

Feature folderهای legacy الزاماً معادل bounded context نیستند. هیچ feature به صورت کورکورانه منتقل نمی‌شود. ابتدا endpointهای مصرفی و owner داده مشخص، سپس UI به API جدید متصل می‌شود.
