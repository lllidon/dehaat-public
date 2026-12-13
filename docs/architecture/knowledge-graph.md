# Service Provider Knowledge Graph

~~~mermaid
flowchart TB
  PERSON[Core Person / Organization]
  PERSON --> PROFILE[Service Provider Profile]
  PROFILE --> QUAL[Skills / Qualifications / Documents]
  PROFILE --> AREA[Service Area / Capacity / Availability]
  PROFILE --> LISTING[Service Listings]
  CUSTOMER[Service Requester] --> REQUEST[Service Request]
  LISTING --> MATCH[Eligibility / Matching]
  REQUEST --> MATCH
  MATCH --> ASSIGN[Offer / Assignment]
  ASSIGN --> JOB[Service Job]
  JOB --> EXEC[Execution Updates]
  EXEC --> PROOF[Proof of Service]
  PROOF --> REVIEW[Review / Dispute]
  JOB --> SETTLE[Settlement Reference]
  CORE[Core Identity / Membership / Capability] --> PERSON
  BUSINESS[Business API] -. Authorized reference only .-> REQUEST
~~~

## موجودیت‌ها

| موجودیت | تعریف | مالک |
|---|---|---|
| Service Provider Profile | پروفایل فرد یا سازمان ارائه‌دهنده خدمت | Service |
| Qualification | مهارت، مجوز، گواهی و مدارک اعتبارسنجی | Service؛ صادرکننده بیرونی به‌عنوان reference |
| Service Area | محدوده جغرافیایی و شعاع/زون ارائه خدمت | Service |
| Availability / Capacity | زمان، ظرفیت و محدودیت ارائه خدمت | Service |
| Service Listing | خدمت قابل ارائه و شرایط آن | Service |
| Service Request | نیاز به خدمت با زمان، مکان، ظرفیت و شرایط | Service |
| Assignment | پیشنهاد کار، پذیرش و تخصیص | Service |
| Service Job | گردش اجرای مأموریت | Service |
| Proof of Service | شواهد اجرا، تحویل یا بازرسی | Service |
| Rating / Dispute | ارزیابی، شکایت و رسیدگی | Service |
| Financial Reference | reference به پرداخت یا تسویه | سرویس مالی مالک |

## قواعد دامنه

- یک Person می‌تواند چند Service Profile یا عضویت سازمانی داشته باشد، مشروط به policy.
- مهارت/گواهی با نقش ورود یکی نیست؛ صلاحیت باید برای نوع خدمت و زمان اجرا معتبر باشد.
- تطبیق بر اساس تخصص، محدوده، ظرفیت، زمان، وسیله/تجهیزات و وضعیت تأیید انجام می‌شود.
- پیشنهاد کار تا زمان پذیرش، مأموریت قطعی نیست.
- تغییر وضعیت مأموریت با actor، زمان، دلیل و idempotency ثبت می‌شود.
- مدرک انجام خدمت باید به مأموریت و مرحله مربوط متصل باشد.
- Service مالک تسویه قطعی نیست؛ فقط وضعیت و reference معتبر سرویس مالی را نمایش می‌دهد.
