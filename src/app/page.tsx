import {
  ArrowLeft, ArrowUpLeft, BadgeCheck, Building2, CheckCircle2, ChevronLeft, ClipboardList, Handshake,
  Headset, Leaf, MapPinned, Package, ShieldCheck, ShoppingBasket, Sprout, Store, Tractor, Truck,
  Users, Warehouse, Wheat, Workflow,
} from 'lucide-react';
import SiteHeader from '@/components/site-header';

type IconType = typeof Users;
function PortalCard({title,subtitle,description,href,icon:Icon,tone,action}:{title:string;subtitle:string;description:string;href:string;icon:IconType;tone:string;action:string}) {
  const available=Boolean(href);
  return <article className={'portal-card '+tone+(!available?' unavailable':'')}>
    <div className="portal-top"><span className="portal-icon"><Icon size={27}/></span><small>{subtitle}</small></div>
    <h3>{title}</h3><p>{description}</p>
    {available?<a className="portal-action" href={href} target="_blank" rel="noreferrer">{action}<ArrowLeft size={17}/></a>:<span className="portal-action disabled" aria-disabled="true">در انتظار اتصال پنل<ArrowLeft size={17}/></span>}
  </article>;
}

const categories=[
  {title:'میوه و سبزی',detail:'محصولات باغی و تازه',icon:Leaf,tone:'mint'},
  {title:'پروتئین',detail:'گوشت، مرغ و فرآورده‌ها',icon:Package,tone:'peach'},
  {title:'لبنیات',detail:'شیر و فرآورده‌های لبنی',icon:Warehouse,tone:'sky'},
  {title:'حبوبات و غلات',detail:'محصولات زراعی و دانه‌ای',icon:Wheat,tone:'sand'},
  {title:'ادویه و خشکبار',detail:'محصولات خشک و فرآوری‌شده',icon:Sprout,tone:'lilac'},
  {title:'نهاده و تجهیزات',detail:'ملزومات و ابزار تولید',icon:Tractor,tone:'sage'},
];
const services=[
  {title:'خدمات کشاورزی',detail:'کاشت، داشت، برداشت و مکانیزاسیون',icon:Sprout},
  {title:'حمل‌ونقل و لجستیک',detail:'هماهنگی جابجایی و تحویل محموله',icon:Truck},
  {title:'خدمات فنی و تخصصی',detail:'تعمیر، نگهداری و پشتیبانی',icon:Headset},
  {title:'تأمین و انبارداری',detail:'اتصال نیازهای عملیاتی به کسب‌وکارها',icon:Warehouse},
];

export default function HomePage() {
  const customerUrl=process.env.NEXT_PUBLIC_CUSTOMER_PORTAL_URL||'';
  const businessUrl=process.env.NEXT_PUBLIC_BUSINESS_PANEL_URL||'';
  const serviceUrl=process.env.NEXT_PUBLIC_SERVICE_PANEL_URL||'';
  return <>
    <SiteHeader/>
    <main>
      <section className="hero">
        <div className="hero-glow glow-a"/><div className="hero-glow glow-b"/>
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><Sprout size={15}/> اکوسیستم هوشمند زنجیره تأمین</span>
            <h1>از تولید تا بازار،<br/><em>همه در یک مسیر</em></h1>
            <p>دهات، پیوندی میان تولیدکنندگان، کسب‌وکارها، مشتریان و ارائه‌دهندگان خدمات؛ برای ارتباطی شفاف‌تر و زنجیره‌ای کارآمدتر.</p>
            <div className="hero-buttons"><a className="btn primary" href="#entry-paths">ورود به سامانه‌های دهات <ArrowLeft size={18}/></a><a className="btn secondary" href="#about">آشنایی با دهات <ArrowUpLeft size={17}/></a></div>
            <div className="hero-note"><ShieldCheck size={17}/> مسیرهای مستقل و یکپارچه برای هر نقش در اکوسیستم</div>
          </div>
          <div className="hero-art" aria-label="نمای مفهومی زنجیره تأمین دهات">
            <div className="orbit outer"/><div className="orbit inner"/>
            <div className="hub"><span><Sprout size={39}/></span><b>دهات</b><small>زنجیره یکپارچه</small></div>
            <div className="node n1"><span><Wheat size={23}/></span><b>تولید</b></div>
            <div className="node n2"><span><Store size={23}/></span><b>بازار</b></div>
            <div className="node n3"><span><Tractor size={23}/></span><b>خدمات</b></div>
            <div className="node n4"><span><Truck size={23}/></span><b>لجستیک</b></div>
            <div className="float f1"><BadgeCheck size={16}/> ارتباط هدفمند</div><div className="float f2"><Workflow size={16}/> جریان هوشمند اطلاعات</div>
          </div>
        </div>
        <div className="container role-strip">
          <div><span><Users size={19}/></span><section><b>تولیدکنندگان</b><small>ارتباط با مبدأ تولید</small></section></div>
          <div><span><Building2 size={19}/></span><section><b>کسب‌وکارها</b><small>مدیریت فعالیت تجاری</small></section></div>
          <div><span><Truck size={19}/></span><section><b>سرویس‌دهندگان</b><small>ارائه خدمات تخصصی</small></section></div>
          <div><span><ShoppingBasket size={19}/></span><section><b>مشتریان</b><small>دسترسی به خدمات دهات</small></section></div>
        </div>
      </section>

      <section className="section" id="market"><div className="container">
        <div className="section-head"><div><small>بازار دهات</small><h2>از کدام بخش زنجیره شروع می‌کنید؟</h2><p>حوزه‌های اصلی تولید، تأمین و عرضه را در یک نگاه بشناسید.</p></div><a href="#entry-paths">ورود به مسیرهای دهات <ArrowLeft size={17}/></a></div>
        <div className="category-grid">{categories.map(({title,detail,icon:Icon,tone})=><a href="#entry-paths" className="category-card" key={title}>
          <span className={'category-icon '+tone}><Icon size={26}/></span><span className="category-copy"><b>{title}</b><small>{detail}</small></span><ChevronLeft size={18} className="category-arrow"/>
        </a>)}</div>
      </div></section>

      <section className="section entry-section" id="entry-paths"><div className="container">
        <div className="section-head centered"><div><small>ورود به دهات</small><h2>برای ادامه، مسیر خود را انتخاب کنید</h2><p>هر گروه، فضای کاری متناسب با نیاز و فعالیت خود را دارد.</p></div></div>
        <div className="portal-grid">
          <PortalCard title="ورود مشتریان" subtitle="CUSTOMER ACCESS" description="برای دسترسی به خدمات مشتریان و پیگیری تعاملات خود با دهات وارد مسیر مشتریان شوید." href={customerUrl} icon={Users} tone="green" action="ورود به بخش مشتریان"/>
          <PortalCard title="پنل کسب‌وکارها" subtitle="BUSINESS WORKSPACE" description="مدیریت مشتریان، محصولات، فروش، انبار و عملیات روزمره کسب‌وکار در یک محیط مستقل." href={businessUrl} icon={Building2} tone="orange" action="ورود به پنل کسب‌وکار"/>
          <PortalCard title="پنل سرویس‌دهندگان" subtitle="SERVICE WORKSPACE" description="تکمیل پروفایل خدمات، مشاهده درخواست‌ها، پذیرش مأموریت و ثبت روند انجام کار." href={serviceUrl} icon={Tractor} tone="blue" action="ورود به پنل خدمات"/>
        </div>
        <p className="portal-note"><ShieldCheck size={16}/> ورود و احراز هویت در سامانه مقصد انجام می‌شود؛ وب‌سایت دهات اطلاعات ورود یا نشست کاربران را نگهداری نمی‌کند.</p>
      </div></section>

      <section className="section service-section" id="services"><div className="container service-layout">
        <div className="service-intro"><small>خدمات در زنجیره تأمین</small><h2>فقط محصول نیست؛<br/><em>مسیر تولید هم مهم است.</em></h2><p>دهات مسیر ارتباط کسب‌وکارها با سرویس‌دهندگان را ساده‌تر می‌کند؛ از نیازهای مزرعه تا جابجایی و خدمات تخصصی.</p><a className="btn outline" href="#entry-paths">همکاری به‌عنوان سرویس‌دهنده <ArrowLeft size={17}/></a></div>
        <div className="service-list">{services.map(({title,detail,icon:Icon},i)=><article className="service-row" key={title}><span className="service-no">۰{i+1}</span><span className="service-icon"><Icon size={23}/></span><div><b>{title}</b><p>{detail}</p></div><ArrowLeft size={18}/></article>)}</div>
      </div></section>

      <section className="benefits" id="about"><div className="container">
        <div className="benefits-head"><small>چرا دهات؟</small><h2>یک اکوسیستم، با نقش‌های روشن</h2><p>هر بخش کار خودش را انجام می‌دهد؛ ارتباط میان بخش‌ها، زنجیره را کامل می‌کند.</p></div>
        <div className="benefit-grid">
          <article><span><Workflow size={24}/></span><b>ارتباط یکپارچه</b><p>اتصال جریان‌های تولید، تجارت و خدمات بدون تداخل مسئولیت سامانه‌ها.</p></article>
          <article><span><ClipboardList size={24}/></span><b>فرآیند شفاف</b><p>مسیرهای مشخص برای ثبت اطلاعات، پیگیری درخواست و انجام عملیات.</p></article>
          <article><span><MapPinned size={24}/></span><b>نگاه زنجیره‌ای</b><p>توجه به موقعیت، ظرفیت و ارتباط جغرافیایی بازیگران زنجیره تأمین.</p></article>
          <article><span><CheckCircle2 size={24}/></span><b>توسعه‌پذیر</b><p>زیرساختی مرحله‌ای برای گسترش خدمات و قابلیت‌های آینده دهات.</p></article>
        </div>
      </div></section>

      <section className="closing"><div className="container closing-card"><span><Handshake size={30}/></span><div><small>دهات؛ از ریشه تا بازار</small><h2>برای رشد زنجیره، از همین‌جا شروع کنید.</h2><p>مسیر متناسب با نقش خود را انتخاب کنید و به اکوسیستم دهات بپیوندید.</p></div><a className="btn primary" href="#entry-paths">انتخاب مسیر ورود <ArrowLeft size={18}/></a></div></section>
    </main>
    <footer className="footer" id="contact"><div className="container footer-main">
      <div className="footer-about"><a className="brand" href="#top"><span className="brand-mark"><svg viewBox="0 0 48 48"><path d="M24 39V19M24 25C13 25 8 19 8 10c10 0 16 5 16 15ZM24 20c0-9 6-14 16-14 0 9-5 15-16 15ZM11 39h26M16 33h16"/></svg></span><span className="brand-copy"><strong>دهات</strong><small>از تولید تا بازار</small></span></a><p>بستر ارتباط و همکاری در زنجیره تولید، تأمین و خدمات.</p></div>
      <div><b>دسترسی سریع</b><a href="#market">بازار دهات</a><a href="#services">خدمات</a><a href="#entry-paths">ورود به دهات</a></div>
      <div><b>همراهی با دهات</b><a href="#entry-paths">مشتریان</a><a href="#entry-paths">کسب‌وکارها</a><a href="#entry-paths">سرویس‌دهندگان</a></div>
      <div><b>ارتباط</b><a href="#contact">پشتیبانی و ارتباط با ما</a><a href="#entry-paths">مسیرهای ورود</a></div>
    </div><div className="container footer-bottom"><span>© {new Date().getFullYear()} دهات. تمامی حقوق محفوظ است.</span><span>ساخته‌شده برای پیوند بهتر زنجیره تأمین</span></div></footer>
  </>;
}
