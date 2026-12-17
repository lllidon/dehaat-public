import Image from 'next/image';
import {
  ArrowLeft, BadgeCheck, BadgePercent, Building2, CheckCircle2, ChevronLeft,
  Clock3, Headphones, Leaf, MapPin, Package, PackageCheck, ShieldCheck,
  ShoppingBasket, Sprout, Store, Truck, Users, WalletCards, Zap,
} from 'lucide-react';
import SiteHeader from '@/components/site-header';
import HomepageHeroSlider from '@/components/homepage-hero-slider';
import { readHomepageSlides } from '@/lib/homepage-content';
import { catalogProductHref, catalogProductImage, readCatalogProducts, readCatalogRootCategories } from '@/lib/catalog';

const categoryTones = ['green', 'olive', 'orange', 'blue', 'gold', 'purple'] as const;

const sideDeals = [
  { title: 'روغن آفتابگردان', detail: 'محصولات غذایی', icon: '🫒', discount: 'پیشنهاد ویژه' },
  { title: 'ماکارونی و فرآورده‌ها', detail: 'کالاهای سوپرمارکتی', icon: '🍝', discount: 'منتخب بازار' },
  { title: 'برنج ایرانی', detail: 'محصولات زراعی', icon: '🌾', discount: 'کیفیت برتر' },
];

function PortalCard({ title, description, href, icon: Icon, tone, action, audience }: {
  title: string; description: string; href: string; icon: typeof Users; tone: string; action: string; audience: string;
}) {
  const ready = Boolean(href);
  return (
    <article className={'portal-card ' + tone + (ready ? ' is-ready' : ' is-pending')}>
      <div className="portal-card-heading">
        <span className="portal-icon" aria-hidden="true"><Icon size={27} strokeWidth={1.8}/></span>
        <div className="portal-content">
          <span className="portal-kicker">{audience}</span>
          <h3>{title}</h3>
        </div>
      </div>
      <p className="portal-description">{description}</p>
      {ready ? (
        <a href={href} className="portal-action" aria-label={action + '؛ ' + title} {...(/^https?:\/\//.test(href) ? { target: '_blank', rel: 'noreferrer' } : {})}>
          <span>{action}</span>
          <span className="portal-action-icon" aria-hidden="true"><ArrowLeft size={16}/></span>
        </a>
      ) : (
        <span className="portal-action disabled" aria-disabled="true">
          <span>اتصال به‌زودی</span>
          <span className="portal-action-icon" aria-hidden="true"><Clock3 size={15}/></span>
        </span>
      )}
    </article>
  );
}

export default async function HomePage() {
  const [slides, categories] = await Promise.all([
    readHomepageSlides(),
    readCatalogRootCategories().catch(() => []),
  ]);
  const customerUrl = '/login';
  let featuredProducts: Awaited<ReturnType<typeof readCatalogProducts>>['items'] = [];
  try { featuredProducts = (await readCatalogProducts({ page: 1, limit: 5, sort: 'newest' })).items; } catch { featuredProducts = []; }
  const businessUrl = process.env.NEXT_PUBLIC_BUSINESS_PANEL_URL || '';
  const serviceUrl = process.env.NEXT_PUBLIC_SERVICE_PANEL_URL || '';

  return <>
    <SiteHeader/>
    <main>
      <HomepageHeroSlider slides={slides}/>
      <section className="container hero-stats">
        <div><span><Sprout size={20}/></span><section><b>تولیدکنندگان</b><small>ارتباط با مبدأ تولید</small></section></div>
        <div><span><Store size={20}/></span><section><b>فروشگاه‌های اطراف</b><small>دسترسی به کسب‌وکارها</small></section></div>
        <div><span><Truck size={20}/></span><section><b>سرویس‌دهندگان</b><small>خدمات و لجستیک</small></section></div>
        <div><span><Users size={20}/></span><section><b>مشتریان دهات</b><small>خرید و پیگیری سفارش</small></section></div>
      </section>

      <section className="container featured-row" id="offers">
        <aside className="delivery-card">
          <span className="delivery-icon"><Truck size={40}/></span>
          <div><b><Zap size={15}/> ارسال سریع و مطمئن</b><p>هماهنگی ارسال و خدمات موردنیاز سفارش</p><a href="#services">اطلاعات بیشتر <ArrowLeft size={14}/></a></div>
        </aside>
        <div className="featured-offer">
          <div className="featured-details">
            <span className="offer-label"><Zap size={14}/> پیشنهاد ویژه دهات</span>
            <h2>سبزی خشک معطر و باکیفیت</h2>
            <p>محصول منتخب از گروه کالاهای غذایی</p>
            <div className="featured-price"><span>برای مشاهده قیمت و شرایط خرید</span></div>
            <a href="#entry-paths" className="button button-primary"><ShoppingBasket size={17}/> ورود برای خرید</a>
          </div>
          <div className="featured-photo"><Image src="/images/herbs.jpg" alt="نمونه محصول سبزی خشک" width={220} height={100}/></div>
          <div className="deal-list">{sideDeals.map((deal) => <div className="deal-item" key={deal.title}><span className="deal-emoji">{deal.icon}</span><div><b>{deal.title}</b><small>{deal.detail}</small><strong>{deal.discount}</strong></div></div>)}</div>
        </div>
      </section>

      <section className="container trust-strip">
        <div><span><Truck size={24}/></span><section><b>ارسال و لجستیک</b><small>هماهنگی مسیر تحویل</small></section></div>
        <div><span><BadgeCheck size={24}/></span><section><b>توجه به کیفیت</b><small>اطلاعات شفاف محصولات</small></section></div>
        <div><span><WalletCards size={24}/></span><section><b>فرآیند روشن</b><small>پیگیری مراحل سفارش</small></section></div>
        <div><span><Headphones size={24}/></span><section><b>پشتیبانی دهات</b><small>همراهی در مسیر استفاده</small></section></div>
      </section>

      <section className="container section-block" id="categories">
        <div className="section-title"><div><small>دسته‌بندی کالاها</small><h2>از هر آنچه نیاز دارید، یک مسیر ساده‌تر</h2><p>گروه‌های اصلی بازار دهات را مرور کنید.</p></div><a href="/products">مشاهده همه <ArrowLeft size={16}/></a></div>
        <div className="category-grid">{categories.map((category, index) => {
          const image = category.thumbnailUrl || category.imageUrl;
          const tone = categoryTones[index % categoryTones.length];
          return <a className="category-card" href={'/products?category=' + encodeURIComponent(category._id)} key={category._id}>
            <span className={'category-icon ' + tone} aria-hidden="true">
              {image ? <Image src={image} alt="" width={43} height={43} unoptimized/> : <Package size={25} strokeWidth={1.8}/>}
            </span>
            <div><b>{category.name}</b>{category.shortDescription && <small>{category.shortDescription}</small>}</div>
            <ChevronLeft size={17} className="category-arrow"/>
          </a>;
        })}{categories.length === 0 && <p className="homepage-catalog-empty">دسته‌بندی فعالی برای نمایش وجود ندارد.</p>}</div>
      </section>

      <section className="section-dark">
        <div className="container section-block" id="products">
          <div className="section-title"><div><small><Zap size={13}/> ویترین بازار دهات</small><h2>محصولات منتخب</h2><p>نمونه‌ای از گروه کالاهایی که در بازار دهات عرضه می‌شوند.</p></div><a href="/products">مشاهده همه محصولات <ArrowLeft size={16}/></a></div>
          <div className="product-grid">{featuredProducts.map((product) => <article className="product-card" key={product._id}>
            <span className="product-badge green">کاتالوگ دهات</span>
            <a href={catalogProductHref(product)} className="product-image"><Image src={catalogProductImage(product)} alt={product.imageAlt || product.name} width={260} height={160} unoptimized/></a>
            <div className="product-info"><small>{product.shortDescription || product.sku}</small><h3>{product.title || product.name}</h3><div className="product-bottom"><span>مشاهده مشخصات و جزئیات</span><a href={catalogProductHref(product)} aria-label={'مشاهده محصول ' + product.name}><ArrowLeft size={16}/></a></div></div>
          </article>)}{featuredProducts.length === 0 && <p className="homepage-catalog-empty">محصول منتشرشده‌ای در کاتالوگ دهات برای نمایش وجود ندارد.</p>}</div>
        </div>
      </section>

      <section className="container section-block" id="services">
        <div className="join-banner">
          <div className="field-art"><span>🌱</span><span>🌾</span><span>🚜</span></div>
          <div className="join-copy"><small>همکاری در اکوسیستم دهات</small><h2>کسب‌وکار یا ارائه‌دهنده خدمات هستید؟</h2><p>به دهات بپیوندید و از مسیرهای اختصاصی مدیریت فروش، عملیات و خدمات استفاده کنید.</p></div>
          <div className="join-actions"><a className="button button-primary" href="#entry-paths">ثبت‌نام و همکاری <ArrowLeft size={16}/></a><a className="button button-outline" href="/services">مشاهده سرویس‌دهندگان <Truck size={16}/></a></div>
        </div>
      </section>

      <section className="container section-block entry-section" id="entry-paths">
        <div className="section-title centered">
          <div>
            <small>ورود به دهات</small>
            <h2>از مسیر مناسب خود وارد شوید</h2>
            <p>برای هر نقش، فضای کاری و امکانات اختصاصی در نظر گرفته شده است.</p>
          </div>
        </div>
        <div className="portal-grid">
          <PortalCard
            title="ورود مشتریان"
            audience="مسیر ویژه مشتریان"
            description="بازار را مرور کنید، سفارش ثبت کنید و وضعیت خرید را تا تحویل پیگیری کنید."
            href={customerUrl}
            icon={Users}
            tone="portal-green"
            action="ورود به بخش مشتریان"
          />
          <PortalCard
            title="پنل کسب‌وکارها"
            audience="ویژه فروشگاه‌ها و مجموعه‌ها"
            description="فروشگاه، محصولات، موجودی، مشتریان و سفارش‌های تجاری را یکجا مدیریت کنید."
            href={businessUrl}
            icon={Building2}
            tone="portal-orange"
            action="ورود به پنل کسب‌وکار"
          />
          <PortalCard
            title="پنل سرویس‌دهندگان"
            audience="ویژه همکاران خدماتی"
            description="درخواست‌های خدماتی، مأموریت‌ها و روند ارائه خدمات را مدیریت کنید."
            href={serviceUrl}
            icon={Truck}
            tone="portal-blue"
            action="ورود به پنل سرویس‌دهندگان"
          />
        </div>
        <p className="entry-note"><ShieldCheck size={15}/> ورود و احراز هویت در پنل مقصد انجام می‌شود؛ وب‌سایت دهات اطلاعات ورود کاربران را نگهداری نمی‌کند.</p>
      </section>
    </main>

    <footer className="site-footer" id="contact">
      <div className="container footer-main">
        <div className="footer-brand"><a className="brand" href="#top"><Image src="/images/dehaat-logo.png" alt="لوگوی دهات" width={58} height={58}/><span className="brand-copy"><strong>دهات</strong><small>بازار آنلاین محصولات کشاورزی</small></span></a><p>پیوندی میان تولیدکنندگان، کسب‌وکارها، مشتریان و سرویس‌دهندگان؛ از تولید تا بازار.</p></div>
        <div><b>بازار دهات</b><a href="#categories">دسته‌بندی کالاها</a><a href="#products">محصولات منتخب</a><a href="#offers">پیشنهادهای ویژه</a></div>
        <div><b>همکاری با دهات</b><a href="#entry-paths">ورود مشتریان</a><a href="#entry-paths">کسب‌وکارها</a><a href="/services">فهرست خدمات دهات</a><a href="#entry-paths">ورود سرویس‌دهندگان</a></div>
        <div><b>راهنما و پشتیبانی</b><a href="#contact">پشتیبانی دهات</a><a href="#services">خدمات و لجستیک</a><a href="#about">درباره دهات</a></div>
      </div>
      <div className="container footer-bottom"><span>© {new Date().getFullYear()} دهات. تمامی حقوق محفوظ است.</span><span>از مزرعه تا سفره‌ی شما</span></div>
    </footer>
  </>;
}
