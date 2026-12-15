'use client';

import { useState } from 'react';
import {
  Apple, ArrowLeft, BadgePercent, ChevronDown, Grid2X2, HeartPulse, House,
  Leaf, MapPin, Menu, Milk, Search, ShoppingBasket, ShoppingCart, Sparkles,
  Store, UserRound, Utensils, X, Coffee, Headphones, Package, Wheat, Truck, ListChecks,
} from 'lucide-react';
import Image from 'next/image';
import { useStoreCart } from '@/components/store-cart-provider';

const categoryItems = [
  { title: 'میوه و سبزیجات', detail: 'تازه و روزانه از تولیدکنندگان', icon: Apple, href: '/products' },
  { title: 'محصولات کشاورزی', detail: 'محصولات باغی و زراعی', icon: Leaf, href: '/products' },
  { title: 'مواد غذایی', detail: 'کالاهای مصرفی و سوپرمارکتی', icon: ShoppingBasket, href: '/products' },
  { title: 'نوشیدنی‌ها', detail: 'انواع نوشیدنی و آبمیوه', icon: Coffee, href: '/products' },
  { title: 'لبنیات', detail: 'شیر و فرآورده‌های لبنی', icon: Milk, href: '/products' },
  { title: 'تنقلات', detail: 'خوراکی‌های روزمره', icon: Package, href: '/products' },
  { title: 'خانه و آشپزخانه', detail: 'ملزومات خانه', icon: House, href: '/products' },
  { title: 'بهداشت و سلامت', detail: 'مراقبت و بهداشت خانواده', icon: HeartPulse, href: '/products' },
];

const navItems = [
  { title: 'همه دسته‌بندی‌ها', icon: Grid2X2, href: '/products', menu: true },
  { title: 'تخفیف‌ها و پیشنهادها', icon: BadgePercent, href: '#offers', accent: true },
  { title: 'سبد هفتگی', icon: ListChecks, href: '/weekly-basket' },
  { title: 'محصولات کشاورزی', icon: Leaf, href: '/products' },
  { title: 'خدمات دهات', icon: Truck, href: '/services' },
  { title: 'مواد غذایی', icon: ShoppingBasket, href: '/products' },
  { title: 'نوشیدنی‌ها', icon: Coffee, href: '/products' },
  { title: 'لبنیات', icon: Milk, href: '/products' },
  { title: 'تنقلات', icon: Utensils, href: '/products' },
  { title: 'خانه و آشپزخانه', icon: House, href: '/products' },
  { title: 'پشتیبانی', icon: Headphones, href: '#contact' },
];

export default function SiteHeader() {
  const { count } = useStoreCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => { setMenuOpen(false); setMobileOpen(false); };

  return (
    <header className="site-header" id="top">
      <div className="topbar">
        <div className="container topbar-inner">
          <a className="brand" href="/" aria-label="دهات، صفحه اصلی">
            <Image src="/images/dehaat-logo.png" alt="لوگوی دهات" width={54} height={54} priority />
            <span className="brand-copy"><strong>دهات</strong><small>بازار آنلاین محصولات کشاورزی</small></span>
          </a>

          <button className="location-button" type="button" aria-label="انتخاب موقعیت مکانی">
            <MapPin size={18}/><span>انتخاب موقعیت تحویل</span><ChevronDown size={15}/>
          </button>

          <form className="search-box" action="/products">
            <input type="search" name="q" placeholder="جستجوی کالا، برند یا فروشگاه ..." aria-label="جستجوی کالا، برند یا فروشگاه"/>
            <button type="submit" aria-label="جستجو"><Search size={21}/></button>
          </form>

          <div className="top-actions">
            <a className="account-button" href="/login"><UserRound size={19}/><span>ورود / ثبت‌نام</span></a>
            <a className="cart-button" href="/cart" aria-label="سبد خرید"><ShoppingCart size={23}/><i>{new Intl.NumberFormat("fa-IR").format(count)}</i></a>
            <button className="mobile-menu-toggle" type="button" aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'} onClick={() => setMobileOpen(v => !v)}>
              {mobileOpen ? <X size={23}/> : <Menu size={23}/>}
            </button>
          </div>
        </div>
      </div>

      <div className="nav-bar">
        <div className="container nav-inner">
          <nav className="desktop-nav" aria-label="دسته‌بندی‌های اصلی">
            {navItems.map(({title,icon:Icon,href,menu,accent}) => (
              <div className="nav-entry" key={title}>
                {menu ? (
                  <button className="nav-link" type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
                    <Icon size={16}/>{title}<ChevronDown size={14} className={menuOpen ? 'rotate' : ''}/>
                  </button>
                ) : (
                  <a className={'nav-link' + (accent ? ' nav-accent' : '')} href={href}><Icon size={16}/>{title}</a>
                )}
              </div>
            ))}
          </nav>
          {menuOpen && <div className="mega-menu">
            <div className="mega-heading"><span className="mega-heading-icon"><Grid2X2 size={22}/></span><div><b>همه دسته‌بندی‌ها</b><small>دسته موردنظر خود را انتخاب کنید</small></div><button type="button" onClick={() => setMenuOpen(false)} aria-label="بستن"><X size={18}/></button></div>
            <div className="mega-grid">
              {categoryItems.map(({title,detail,icon:Icon,href}) => <a href={href} className="mega-item" key={title} onClick={close}>
                <span><Icon size={21}/></span><div><b>{title}</b><small>{detail}</small></div><ArrowLeft size={15} className="mega-arrow"/>
              </a>)}
            </div>
            <a className="mega-bottom" href="#categories" onClick={close}>مشاهده همه گروه‌ها <ArrowLeft size={15}/></a>
          </div>}
          <button className="mobile-categories" type="button" onClick={() => setMobileOpen(v => !v)}><Grid2X2 size={17}/> دسته‌بندی کالاها <ChevronDown size={15}/></button>
        </div>
      </div>

      {mobileOpen && <div className="mobile-nav">
        {categoryItems.map(({title,icon:Icon,href}) => <a href={href} key={title} onClick={close}><Icon size={18}/>{title}<ArrowLeft size={15}/></a>)}
        <a href="/services" onClick={close}><Truck size={18}/>مشاهده خدمات دهات<ArrowLeft size={15}/></a>
        <a href="#entry-paths" onClick={close}><Store size={18}/>ورود کسب‌وکارها و سرویس‌دهندگان<ArrowLeft size={15}/></a>
      </div>}
      {menuOpen && <button className="menu-scrim" aria-label="بستن منوی دسته‌بندی" onClick={() => setMenuOpen(false)}/>}
    </header>
  );
}
