import Image from 'next/image';
import {
  ArrowLeft, BadgeCheck, BadgePercent, Building2, CheckCircle2, ChevronLeft,
  Clock3, Headphones, Heart, Leaf, MapPin, PackageCheck, ShieldCheck,
  ShoppingBasket, Sprout, Store, Truck, Users, WalletCards, Wheat, Zap,
} from 'lucide-react';
import SiteHeader from '@/components/site-header';

const categories = [
  { title: 'میوه و سبزیجات', detail: 'تازه و روزانه', icon: Leaf, tone: 'green' },
  { title: 'محصولات کشاورزی', detail: 'باغی و زراعی', icon: Sprout, tone: 'olive' },
  { title: 'مواد غذایی', detail: 'کالاهای سوپرمارکتی', icon: ShoppingBasket, tone: 'orange' },
  { title: 'لبنیات', detail: 'شیر و فرآورده‌ها', icon: PackageCheck, tone: 'blue' },
  { title: 'حبوبات و غلات', detail: 'محصولات دانه‌ای', icon: Wheat, tone: 'gold' },
  { title: 'خانه و آشپزخانه', detail: 'ملزومات روزمره', icon: Store, tone: 'purple' },
];

const products = [
  { name: 'موز تازه درجه‌یک', detail: 'محصول منتخب بازار دهات', image: '/images/bananas.jpg', badge: 'پیشنهاد ویژه', tone: 'pink' },
  { name: 'شیر پرچرب یک لیتری', detail: 'لبنیات و فرآورده‌های تازه', image: '/images/milk.jpg', badge: 'محبوب', tone: 'green' },
  { name: 'ناگت مرغ ۳۰۰ گرمی', detail: 'محصولات پروتئینی', image: '/images/chicken-nuggets.jpg', badge: 'منتخب', tone: 'pink' },
  { name: 'سفره یکبار مصرف', detail: 'کالاهای مصرفی خانه', image: '/images/tablecloth.jpg', badge: 'پیشنهاد روز', tone: 'green' },
  { name: 'سبزی خشک معطر', detail: 'محصولات خشک و بسته‌بندی', image: '/images/herbs.jpg', badge: 'ویژه دهات', tone: 'pink' },
];

const sideDeals = [
  { title: 'روغن آفتابگردان', detail: 'محصولات غذایی', icon: '🫒', discount: 'پیشنهاد ویژه' },
  { title: 'ماکارونی و فرآورده‌ها', detail: 'کالاهای سوپرمارکتی', icon: '🍝', discount: 'منتخب بازار' },
  { title: 'برنج ایرانی', detail: 'محصولات زراعی', icon: '🌾', discount: 'کیفیت برتر' },
];

function PortalCard({ title, description, href, icon: Icon, tone, action }: {
  title: string; description: string; href: string; icon: typeof Users; tone: string; action: string;
}) {
  const ready = Boolean(href);
  return <article className={'portal-card ' + tone}>
    <span className="portal-icon"><Icon size={25}/></span>
    <div className="portal-content"><h3>{title}</h3><p>{description}</p></div>
    {ready ? <a href={href} className="portal-action" {...(/^https?:\/\//.test(href) ? { target: '_blank', rel: 'noreferrer' } : {})}>{action}<ArrowLeft size={16}/></a> :
      <span className="portal-action disabled">به‌زودی متصل می‌شود</span>}
  </article>;
}

export default function HomePage() {
  const customerUrl = '/login';
  const businessUrl = process.env.NEXT_PUBLIC_BUSINESS_PANEL_URL || '';
  const serviceUrl = process.env.NEXT_PUBLIC_SERVICE_PANEL_URL || '';

  return <>
    <SiteHeader/>
    <main>
      <section className="hero">
        <div className="hero-light hero-light-one"/><div className="hero-light hero-light-two"/>
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="hero-kicker"><Zap size={14}/> از مزرعه تا سفره‌ی شما</span>
            <h1>دهات، بازار آنلاین<br/><em>محصولات کشاورزی و سوپرمارکتی</em></h1>
            <p>خرید آسان و سریع محصولات تازه، مواد غذایی و کالاهای موردنیاز خانه؛ با دسترسی به تولیدکنندگان و کسب‌وکارهای معتبر در یک مسیر یکپارچه.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#entry-paths"><ShoppingBasket size={18}/> خرید و مشاهده محصولات <ChevronLeft size={17}/></a>
              <a className="button button-outline" href="#categories">مشاهده همه دسته‌بندی‌ها <ArrowLeft size={16}/></a>
            </div>
            <div className="hero-meta"><span><ShieldCheck size={16}/> مسیر خرید شفاف</span><span><Truck size={16}/> پیگیری خدمات و ارسال</span></div>
          </div>
          <div className="hero-visual">
            <div className="hero-visual-glow"/>
            <Image src="/images/hero-grocery.jpg" alt="سبد محصولات تازه کشاورزی و سوپرمارکتی دهات" width={760} height={320} priority className="hero-image"/>
            <span className="floating-chip chip-one"><span>🍎</span> محصولات تازه</span>
            <span className="floating-chip chip-two"><span>🥚</span> تأمین روزانه</span>
            <span className="floating-chip chip-three"><span>🍯</span> از تولیدکننده</span>
            <span className="floating-leaf leaf-one"><Leaf size={23}/></span>
            <span className="floating-leaf leaf-two"><Leaf size={19}/></span>
          </div>
        </div>
        <div className="container hero-stats">
          <div><span><Sprout size={20}/></span><section><b>تولیدکنندگان</b><small>ارتباط با مبدأ تولید</small></section></div>
          <div><span><Store size={20}/></span><section><b>فروشگاه‌های اطراف</b><small>دسترسی به کسب‌وکارها</small></section></div>
          <div><span><Truck size={20}/></span><section><b>سرویس‌دهندگان</b><small>خدمات و لجستیک</small></section></div>
          <div><span><Users size={20}/></span><section><b>مشتریان دهات</b><small>خرید و پیگیری سفارش</small></section></div>
        </div>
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
        <div className="section-title"><div><small>دسته‌بندی کالاها</small><h2>از هر آنچه نیاز دارید، یک مسیر ساده‌تر</h2><p>گروه‌های اصلی بازار دهات را مرور کنید.</p></div><a href="#entry-paths">مشاهده همه <ArrowLeft size={16}/></a></div>
        <div className="category-grid">{categories.map(({title,detail,icon:Icon,tone}) => <a className="category-card" href="#entry-paths" key={title}>
          <span className={'category-icon ' + tone}><Icon size={25}/></span><div><b>{title}</b><small>{detail}</small></div><ChevronLeft size={17} className="category-arrow"/>
        </a>)}</div>
      </section>

      <section className="section-dark">
        <div className="container section-block" id="products">
          <div className="section-title"><div><small><Zap size={13}/> ویترین بازار دهات</small><h2>محصولات منتخب</h2><p>نمونه‌ای از گروه کالاهایی که در بازار دهات عرضه می‌شوند.</p></div><a href="#entry-paths">ورود به بازار <ArrowLeft size={16}/></a></div>
          <div className="product-grid">{products.map((product) => <article className="product-card" key={product.name}>
            <span className={'product-badge ' + product.tone}>{product.badge}</span>
            <span className="wishlist-mark"><Heart size={17}/></span>
            <a href="#entry-paths" className="product-image"><Image src={product.image} alt={product.name} width={260} height={100}/></a>
            <div className="product-info"><small>{product.detail}</small><h3>{product.name}</h3><div className="product-bottom"><span>قیمت و موجودی در سامانه مشتریان</span><a href="#entry-paths" aria-label={'مشاهده مسیر خرید ' + product.name}><ArrowLeft size={16}/></a></div></div>
          </article>)}</div>
        </div>
      </section>

      <section className="container section-block" id="services">
        <div className="join-banner">
          <div className="field-art"><span>🌱</span><span>🌾</span><span>🚜</span></div>
          <div className="join-copy"><small>همکاری در اکوسیستم دهات</small><h2>کسب‌وکار یا ارائه‌دهنده خدمات هستید؟</h2><p>به دهات بپیوندید و از مسیرهای اختصاصی مدیریت فروش، عملیات و خدمات استفاده کنید.</p></div>
          <a className="button button-primary" href="#entry-paths">ثبت‌نام و همکاری <ArrowLeft size={16}/></a>
        </div>
      </section>

      <section className="container section-block entry-section" id="entry-paths">
        <div className="section-title centered"><div><small>ورود به دهات</small><h2>از مسیر متناسب با نقش خود وارد شوید</h2><p>هر گروه، پنل و فضای کاری مستقل خود را دارد.</p></div></div>
        <div className="portal-grid">
          <PortalCard title="ورود مشتریان" description="مشاهده بازار، ثبت و پیگیری سفارش‌ها و استفاده از خدمات دهات." href={customerUrl} icon={Users} tone="portal-green" action="ورود به بخش مشتریان"/>
          <PortalCard title="پنل کسب‌وکارها" description="مدیریت فروشگاه، محصولات، مشتریان، انبار و سفارش‌های تجاری." href={businessUrl} icon={Building2} tone="portal-orange" action="ورود به پنل کسب‌وکار"/>
          <PortalCard title="پنل سرویس‌دهندگان" description="مدیریت پروفایل خدمات، مشاهده درخواست‌ها و پذیرش مأموریت‌ها." href={serviceUrl} icon={Truck} tone="portal-blue" action="ورود به پنل سرویس‌دهندگان"/>
        </div>
        <p className="entry-note"><ShieldCheck size={15}/> ورود و احراز هویت در پنل مقصد انجام می‌شود؛ وب‌سایت دهات اطلاعات ورود کاربران را نگهداری نمی‌کند.</p>
      </section>
    </main>

    <footer className="site-footer" id="contact">
      <div className="container footer-main">
        <div className="footer-brand"><a className="brand" href="#top"><Image src="/images/dehaat-logo.png" alt="لوگوی دهات" width={58} height={58}/><span className="brand-copy"><strong>دهات</strong><small>بازار آنلاین محصولات کشاورزی</small></span></a><p>پیوندی میان تولیدکنندگان، کسب‌وکارها، مشتریان و سرویس‌دهندگان؛ از تولید تا بازار.</p></div>
        <div><b>بازار دهات</b><a href="#categories">دسته‌بندی کالاها</a><a href="#products">محصولات منتخب</a><a href="#offers">پیشنهادهای ویژه</a></div>
        <div><b>همکاری با دهات</b><a href="#entry-paths">ورود مشتریان</a><a href="#entry-paths">کسب‌وکارها</a><a href="#entry-paths">سرویس‌دهندگان</a></div>
        <div><b>راهنما و پشتیبانی</b><a href="#contact">پشتیبانی دهات</a><a href="#services">خدمات و لجستیک</a><a href="#about">درباره دهات</a></div>
      </div>
      <div className="container footer-bottom"><span>© {new Date().getFullYear()} دهات. تمامی حقوق محفوظ است.</span><span>از مزرعه تا سفره‌ی شما</span></div>
    </footer>
  </>;
}
