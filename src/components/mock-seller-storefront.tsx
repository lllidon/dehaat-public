'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, BadgeCheck, CheckCircle2, Clock3, Info, MapPin, Package,
  Phone, ShieldCheck, ShoppingBasket, Sprout, Star, Store, Truck,
} from 'lucide-react';
import styles from './mock-seller-storefront.module.css';

type SellerType = 'producer' | 'business';
type DemoProduct = {
  id: string;
  name: string;
  category: string;
  image: string;
  description: string;
  price: number;
  wholesalePrice: number;
  stock: string;
  quality: string;
  badge: string;
};

const producerProducts: DemoProduct[] = [
  { id: 'orange', name: 'پرتقال تامسون ممتاز مازندران', category: 'مرکبات', image: '/images/hero-grocery.jpg', description: 'برداشت تازه، سورت‌شده و آماده ارسال', price: 485000, wholesalePrice: 442000, stock: '۲٬۴۰۰ کیلوگرم', quality: 'عالی', badge: 'برداشت روز' },
  { id: 'sweet-lemon', name: 'لیموشیرین جهرم درجه یک', category: 'مرکبات', image: '/images/hero-grocery.jpg', description: 'درجه‌بندی‌شده با اندازه یکنواخت', price: 565000, wholesalePrice: 518000, stock: '۱٬۱۵۰ کیلوگرم', quality: 'عالی', badge: 'پیشنهاد ویژه' },
  { id: 'mandarin', name: 'نارنگی انشو ساری', category: 'مرکبات', image: '/images/hero-grocery.jpg', description: 'طعم شیرین، پوست نازک و تازه', price: 520000, wholesalePrice: 476000, stock: '۱٬۸۰۰ کیلوگرم', quality: 'خوب', badge: 'تازه' },
  { id: 'kiwi', name: 'کیوی سبز هایوارد درجه یک', category: 'میوه', image: '/images/hero-grocery.jpg', description: 'سایزبندی مناسب عرضه عمده و خرده', price: 690000, wholesalePrice: 638000, stock: '۷۵۰ کیلوگرم', quality: 'عالی', badge: 'سورت‌شده' },
  { id: 'herbs', name: 'سبزی خوردن پاک‌شده ۵۰۰ گرمی', category: 'سبزیجات', image: '/images/herbs.jpg', description: 'پاک‌شده و بسته‌بندی روزانه', price: 295000, wholesalePrice: 258000, stock: '۳۲۰ بسته', quality: 'عالی', badge: 'تولید روز' },
  { id: 'dry-herbs', name: 'سبزی خشک معطر بسته ۲۵۰ گرمی', category: 'سبزیجات', image: '/images/herbs.jpg', description: 'خشک‌شده در شرایط کنترل‌شده', price: 1480000, wholesalePrice: 1360000, stock: '۱۸۰ کیلوگرم', quality: 'خوب', badge: 'بسته‌بندی‌شده' },
];

const businessProducts: DemoProduct[] = [
  { id: 'banana', name: 'موز اکوادور درجه یک', category: 'میوه', image: '/images/bananas.jpg', description: 'تأمین مستمر با درجه‌بندی یکسان', price: 895000, wholesalePrice: 842000, stock: '۳٬۶۰۰ کیلوگرم', quality: 'عالی', badge: 'موجودی بالا' },
  { id: 'orange-business', name: 'پرتقال تامسون سورت‌شده', category: 'مرکبات', image: '/images/hero-grocery.jpg', description: 'مناسب فروشگاه‌ها و خریداران عمده', price: 515000, wholesalePrice: 472000, stock: '۲٬۲۰۰ کیلوگرم', quality: 'خوب', badge: 'پرفروش' },
  { id: 'greens', name: 'سبزی خوردن پاک‌شده بسته ۵۰۰ گرمی', category: 'سبزیجات', image: '/images/herbs.jpg', description: 'بسته‌بندی بهداشتی و آماده توزیع', price: 345000, wholesalePrice: 309000, stock: '۸۵۰ بسته', quality: 'عالی', badge: 'توزیع روزانه' },
  { id: 'milk', name: 'شیر پرچرب پاستوریزه ۱ لیتری', category: 'سایر', image: '/images/milk.jpg', description: 'تأمین روزانه برای فروشگاه‌ها', price: 420000, wholesalePrice: 385000, stock: '۱٬۲۰۰ عدد', quality: 'عالی', badge: 'تازه' },
  { id: 'herb-pack', name: 'سبزی خشک آش بسته ۲۵۰ گرمی', category: 'سبزیجات', image: '/images/herbs.jpg', description: 'بسته‌بندی اقتصادی برای خریداران عمده', price: 1520000, wholesalePrice: 1390000, stock: '۲۴۰ کیلوگرم', quality: 'خوب', badge: 'عمده' },
  { id: 'grocery', name: 'سبد میوه فصل ویژه پذیرایی', category: 'سایر', image: '/images/hero-grocery.jpg', description: 'ترکیب محصولات پرمصرف فروشگاهی', price: 2750000, wholesalePrice: 2490000, stock: '۴۸۰ سبد', quality: 'عالی', badge: 'سبد ترکیبی' },
];

const reviews = [
  { name: 'شرکت پخش سپهر', role: 'خریدار عمده', date: 'آذر ۱۴۰۵', rating: 5, text: 'کیفیت محموله با مشخصات ثبت‌شده مطابقت داشت. هماهنگی بارگیری و ارسال نیز منظم انجام شد.' },
  { name: 'فروشگاه سبزینه', role: 'خریدار فروشگاهی', date: 'آبان ۱۴۰۵', rating: 5, text: 'تازگی محصولات و یکنواختی درجه‌بندی برای سفارش‌های تکرارشونده رضایت‌بخش بود.' },
  { name: 'بازرگانی میوه البرز', role: 'همکار تجاری', date: 'مهر ۱۴۰۵', rating: 4, text: 'تنوع محصولات و امکان ثبت سفارش در حجم‌های مختلف، برنامه‌ریزی تأمین را ساده‌تر کرد.' },
];

const monthlySales = [
  { label: 'تیر', value: 54 },
  { label: 'مرداد', value: 67 },
  { label: 'شهریور', value: 62 },
  { label: 'مهر', value: 78 },
  { label: 'آبان', value: 72 },
  { label: 'آذر', value: 94 },
];

const formatNumber = (value: number) => new Intl.NumberFormat('fa-IR').format(value);
const formatMoney = (value: number) => formatNumber(value) + ' ریال';

export default function MockSellerStorefront({
  name,
  type,
  code,
}: {
  name: string;
  type: SellerType;
  code: string;
}) {
  const isProducer = type === 'producer';
  const products = isProducer ? producerProducts : businessProducts;
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('همه');
  const [cartCount, setCartCount] = useState(0);
  const [lastAdded, setLastAdded] = useState('');
  const categories = useMemo(() => ['همه', ...Array.from(new Set(products.map(product => product.category)))], [products]);
  const filteredProducts = useMemo(() => products.filter(product => {
    const matchesCategory = category === 'همه' || product.category === category;
    const matchesSearch = !search.trim() || product.name.includes(search.trim()) || product.description.includes(search.trim());
    return matchesCategory && matchesSearch;
  }), [products, category, search]);

  const city = isProducer ? 'ساری، مازندران' : 'تهران، میدان مرکزی میوه و تره‌بار';
  const address = isProducer
    ? 'مازندران، ساری، محدوده باغ‌های مرکبات (نشانی نمونه)'
    : 'تهران، میدان مرکزی میوه و تره‌بار، سالن عرضه (نشانی نمونه)';
  const description = isProducer
    ? 'تولید و عرضه مستقیم محصولات باغی و کشاورزی با تمرکز بر تازگی، درجه‌بندی شفاف و تأمین پایدار برای خریداران عمده و فروشگاه‌ها.'
    : 'تأمین و توزیع محصولات کشاورزی و غذایی برای فروشگاه‌ها، مجموعه‌های پخش و خریداران عمده با امکان سفارش در حجم‌های متنوع.';
  const mapHref = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
  const stats = [
    { value: '۴.۸ از ۵', label: 'امتیاز مشتریان', icon: Star },
    { value: '۱٬۲۸۰', label: 'سفارش ماهانه', icon: ShoppingBasket },
    { value: '۱۲٬۴۵۰', label: 'سفارش سالانه', icon: Package },
    { value: isProducer ? '۸ سال' : '۵ سال', label: 'سابقه فعالیت', icon: Clock3 },
  ];

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="بازگشت به دهات">
            <Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42} priority />
            <span><strong>دهات</strong><small>بازار آنلاین</small></span>
          </Link>
          <div className={styles.headerStore}>
            <span>صفحه اختصاصی فروشنده</span>
            <strong>{name}</strong>
          </div>
          <nav className={styles.headerNav} aria-label="بخش‌های فروشگاه">
            <a href="#products">فهرست محصولات</a>
            <a href="#about">معرفی مجموعه</a>
            <a href="#sales-heading">عملکرد و آمار</a>
            <a href="#reviews">دیدگاه خریداران</a>
            <a href="#location">تماس و نشانی</a>
          </nav>
          <div className={styles.headerActions}>
            <span className={styles.demoBadge}>اطلاعات نمونه</span>
            <Link href="/products" className={styles.marketLink}>بازار دهات <ArrowLeft size={15}/></Link>
          </div>
        </div>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.breadcrumb}><Link href="/">خانه</Link><span>/</span><Link href="/products">بازار دهات</Link><span>/</span><b>{name}</b></div>
          <div className={styles.heroContent}>
            <div className={styles.verified}><BadgeCheck size={16}/> فروشنده تأییدشده در دهات <span>•</span> {isProducer ? 'تولیدکننده' : 'کسب‌وکار'}</div>
            <h1>{name}</h1>
            <p>{description}</p>
            <div className={styles.heroActions}>
              <a href="#products" className={styles.primaryButton}>مشاهده محصولات <ArrowLeft size={16}/></a>
              <a href="#location" className={styles.secondaryButton}><MapPin size={16}/> اطلاعات تماس و موقعیت</a>
            </div>
          </div>
          <div className={styles.heroDecor}><Sprout size={112}/></div>
        </div>
      </section>

      <div className={styles.content}>
        <section className={styles.profileCard} aria-label="خلاصه عملکرد فروشگاه">
          <div className={styles.profileIdentity}>
            <span className={styles.profileAvatar}>{isProducer ? <Sprout size={30}/> : <Store size={29}/>}</span>
            <div><small>{isProducer ? 'تولیدکننده محصولات کشاورزی' : 'فروشگاه و مجموعه عرضه‌کننده'}</small><strong>{name}</strong><span><BadgeCheck size={14}/> احراز هویت‌شده در بازار دهات</span></div>
          </div>
          <div className={styles.profileStats}>
            {stats.map(item => {
              const Icon = item.icon;
              return <div className={styles.profileStat} key={item.label}><span><Icon size={17}/></span><strong>{item.value}</strong><small>{item.label}</small></div>;
            })}
          </div>
        </section>

        <div className={styles.demoNotice}><Info size={17}/><span>این صفحه یک ماکاپ فرانت‌اند است؛ محصولات، قیمت‌ها، آمار، امتیازها و نظرات این صفحه صرفاً داده‌های آزمایشی هستند و از هیچ API یا پایگاه داده‌ای دریافت نمی‌شوند.</span></div>

        <div className={styles.storeLayout}>
          <div className={styles.mainColumn}>
            <section className={styles.sectionCard} id="products">
              <div className={styles.sectionHeading}>
                <div><span className={styles.eyebrow}>ویترین فروشگاه</span><h2>محصولات و قیمت‌های عرضه</h2><p>محصولات را بر اساس گروه کالایی جستجو و بررسی کنید.</p></div>
                <span className={styles.productCount}>{formatNumber(products.length)} محصول نمونه</span>
              </div>
              <div className={styles.productToolbar}>
                <label className={styles.searchBox}><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="جستجو در محصولات..." aria-label="جستجو در محصولات"/></label>
                <div className={styles.categoryFilters} aria-label="فیلتر گروه کالایی">
                  {categories.map(item => <button type="button" key={item} className={category === item ? styles.activeFilter : ''} onClick={() => setCategory(item)}>{item}</button>)}
                </div>
              </div>

              {lastAdded && <div className={styles.cartNotice} role="status"><CheckCircle2 size={17}/><span>«{lastAdded}» به سبد نمایشی اضافه شد.</span><b>{formatNumber(cartCount)} قلم</b></div>}

              {filteredProducts.length ? <div className={styles.productGrid}>
                {filteredProducts.map(product => (
                  <article className={styles.productCard} key={product.id}>
                    <div className={styles.productImage}>
                      <Image src={product.image} alt={product.name} fill sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"/>
                      <span className={styles.productBadge}>{product.badge}</span>
                    </div>
                    <div className={styles.productInfo}>
                      <div className={styles.productMeta}><span>{product.category}</span><span>کیفیت {product.quality}</span></div>
                      <h3>{product.name}</h3>
                      <p>{product.description}</p>
                      <div className={styles.priceBlock}><strong>{formatMoney(product.price)}</strong><small>برای هر واحد پایه</small></div>
                      <div className={styles.wholesalePrice}>قیمت عمده نمونه <b>{formatMoney(product.wholesalePrice)}</b></div>
                      <div className={styles.productFooter}><span><Package size={13}/>{product.stock}</span><button type="button" onClick={() => { setCartCount(value => value + 1); setLastAdded(product.name); }}><ShoppingBasket size={14}/> افزودن</button></div>
                    </div>
                  </article>
                ))}
              </div> : <div className={styles.emptyProducts}><Package size={26}/><strong>محصولی با این مشخصات پیدا نشد.</strong><button type="button" onClick={() => { setSearch(''); setCategory('همه'); }}>پاک کردن فیلترها</button></div>}
              <div className={styles.productFootnote}>قیمت‌ها و موجودی‌ها صرفاً برای نمایش چیدمان فروشگاه درج شده‌اند.</div>
            </section>

            <section className={styles.sectionCard} id="about">
              <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>آشنایی بیشتر</span><h2>درباره {name}</h2><p>معرفی و زمینه فعالیت مجموعه</p></div><span className={styles.aboutIcon}>{isProducer ? <Sprout size={23}/> : <Store size={23}/>}</span></div>
              <p className={styles.aboutText}>{description} این بخش در نسخه نهایی از اطلاعات معرفی و محتوایی که فروشنده در پنل خود ثبت می‌کند تکمیل خواهد شد.</p>
              <div className={styles.featureGrid}>
                <div><ShieldCheck size={19}/><span><strong>هویت تأییدشده</strong><small>بررسی‌شده در دهات</small></span></div>
                <div><Truck size={19}/><span><strong>ارسال و توزیع</strong><small>هماهنگی بر اساس سفارش</small></span></div>
                <div><Package size={19}/><span><strong>درجه‌بندی محصول</strong><small>نمایش کیفیت و موجودی</small></span></div>
                <div><Clock3 size={19}/><span><strong>پاسخ‌گویی</strong><small>پیگیری درخواست مشتری</small></span></div>
              </div>
            </section>

            <section className={styles.sectionCard} aria-labelledby="sales-heading">
              <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>عملکرد فروشگاه</span><h2 id="sales-heading">روند سفارش‌ها در ماه‌های اخیر</h2><p>نمودار نمونه از تعداد سفارش‌های ثبت‌شده</p></div><span className={styles.chartLegend}><i/> سفارش ماهانه</span></div>
              <div className={styles.salesSummary}><div><small>سفارش‌های این ماه</small><strong>۱٬۲۸۰ <span>سفارش</span></strong></div><div><small>سفارش‌های امسال</small><strong>۱۲٬۴۵۰ <span>سفارش</span></strong></div><div><small>رشد نسبت به ماه قبل</small><strong className={styles.positiveGrowth}>+۱۲.۶٪</strong></div></div>
              <div className={styles.chartBars}>
                {monthlySales.map(item => <div className={styles.chartColumn} key={item.label}><div className={styles.barTrack}><span style={{ height: item.value + '%' }}/></div><small>{item.label}</small></div>)}
              </div>
            </section>

            <section className={styles.sectionCard} id="reviews">
              <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>تجربه خریداران</span><h2>نظرات مشتریان</h2><p>بازخوردهای نمونه برای نمایش ساختار امتیازدهی</p></div><span className={styles.reviewCount}>۳ دیدگاه نمونه</span></div>
              <div className={styles.reviewSummary}>
                <div className={styles.reviewScore}><strong>۴.۸</strong><span>{[1, 2, 3, 4, 5].map(item => <Star size={15} key={item} fill="currentColor"/>)}</span><small>از ۵ امتیاز</small></div>
                <div className={styles.reviewBars}>
                  {[{ label: '۵ ستاره', value: 86 }, { label: '۴ ستاره', value: 10 }, { label: '۳ ستاره', value: 4 }].map(item => <div key={item.label}><small>{item.label}</small><span><i style={{ width: item.value + '%' }}/></span><b>{formatNumber(item.value)}٪</b></div>)}
                </div>
              </div>
              <div className={styles.reviewList}>
                {reviews.map(review => <article className={styles.reviewCard} key={review.name}>
                  <div className={styles.reviewHead}><span className={styles.reviewerAvatar}>{review.name.slice(0, 1)}</span><div><strong>{review.name}</strong><small>{review.role} · {review.date}</small></div><span className={styles.reviewStars}>{[1, 2, 3, 4, 5].slice(0, review.rating).map(item => <Star size={12} key={item} fill="currentColor"/>)}</span></div>
                  <p>{review.text}</p>
                </article>)}
              </div>
            </section>
          </div>

          <aside className={styles.sidebar}>
            <section className={styles.sideCard} id="location">
              <div className={styles.sideHeading}><MapPin size={18}/><h2>موقعیت و اطلاعات تماس</h2></div>
              <div className={styles.mapPreview}><span className={styles.mapRoadOne}/><span className={styles.mapRoadTwo}/><span className={styles.mapRoadThree}/><span className={styles.mapPin}><MapPin size={26} fill="currentColor"/></span><small>موقعیت نمونه</small></div>
              <div className={styles.locationDetails}><small>محدوده فعالیت</small><strong>{city}</strong><p>{address}</p></div>
              <a className={styles.mapLink} href={mapHref} target="_blank" rel="noreferrer">مشاهده روی نقشه <ArrowLeft size={14}/></a>
              <div className={styles.contactRows}>
                <div><span><Phone size={15}/></span><div><small>شماره تماس نمونه</small><strong dir="ltr">۰۹۱۲ *** ۱۲۳۴</strong></div></div>
                <div><span><Clock3 size={15}/></span><div><small>ساعات پاسخ‌گویی</small><strong>شنبه تا پنجشنبه، ۸ تا ۱۷</strong></div></div>
              </div>
            </section>

            <section className={styles.sideCard}>
              <div className={styles.sideHeading}><BadgeCheck size={18}/><h2>ویژگی‌های فروشنده</h2></div>
              <div className={styles.trustList}><span><CheckCircle2 size={15}/> احراز هویت در دهات</span><span><CheckCircle2 size={15}/> اطلاعات محصول شفاف</span><span><CheckCircle2 size={15}/> امکان خرید عمده</span><span><CheckCircle2 size={15}/> ثبت بازخورد مشتریان</span></div>
            </section>

            <section className={styles.sideCard}>
              <div className={styles.sideHeading}><ShoppingBasket size={18}/><h2>خرید از این فروشگاه</h2></div>
              <p className={styles.sideDescription}>محصولات را بررسی کنید و برای مشاهده تجربه خرید، از سبد نمایشی این ماکاپ استفاده کنید.</p>
              <a href="#products" className={styles.sidePrimary}>رفتن به محصولات <ArrowLeft size={15}/></a>
              <div className={styles.demoCart}><ShoppingBasket size={16}/><span>سبد نمایشی</span><b>{formatNumber(cartCount)} قلم</b></div>
            </section>

            <div className={styles.storeCode}><small>کد فروشنده</small><strong dir="ltr">{code || 'DEMO-STORE'}</strong><span>شناسه نمایشی این صفحه</span></div>
          </aside>
        </div>
      </div>

      <footer className={styles.footer}>
        <div><Link href="/" className={styles.footerBrand}><Image src="/images/dehaat-logo.png" alt="دهات" width={34} height={34}/><strong>دهات</strong></Link><p>بازار یکپارچه تولیدکنندگان، فروشگاه‌ها و مشتریان</p></div>
        <div className={styles.footerLinks}><a href="#products">محصولات</a><a href="#about">درباره فروشگاه</a><a href="#reviews">نظرات</a><Link href="/">بازگشت به دهات</Link></div>
        <small>© دهات · صفحه نمایشی فروشنده</small>
      </footer>
    </main>
  );
}
