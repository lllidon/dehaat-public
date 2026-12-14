'use client';

import { useState } from 'react';
import { ArrowLeft, Building2, ChevronDown, Handshake, Leaf, Menu, Package, Sprout, Tractor, Truck, Users, Warehouse, Wheat, X } from 'lucide-react';

const menus = {
  market: {
    title: 'بازار و زنجیره تأمین',
    intro: 'حوزه‌های اصلی تولید، تأمین و عرضه را مرور کنید.',
    items: [
      ['میوه و سبزی','محصولات باغی و گلخانه‌ای',Leaf,'#market'],
      ['پروتئین','گوشت، مرغ و فرآورده‌ها',Package,'#market'],
      ['لبنیات','شیر و فرآورده‌های لبنی',Warehouse,'#market'],
      ['حبوبات و غلات','محصولات زراعی و دانه‌ای',Wheat,'#market'],
      ['ادویه و خشکبار','محصولات خشک و فرآوری‌شده',Sprout,'#market'],
      ['نهاده و تجهیزات','ابزار و ملزومات تولید',Tractor,'#market'],
    ],
  },
  services: {
    title: 'خدمات موردنیاز زنجیره',
    intro: 'از عملیات مزرعه تا حمل‌ونقل و خدمات تخصصی.',
    items: [
      ['خدمات کشاورزی','کاشت، داشت و برداشت',Sprout,'#services'],
      ['حمل‌ونقل و لجستیک','جابجایی و تحویل محموله',Truck,'#services'],
      ['خدمات فنی و تخصصی','تعمیر، نگهداری و پشتیبانی',Warehouse,'#services'],
      ['خدمات ماشین‌آلات','تجهیزات و مکانیزاسیون',Tractor,'#services'],
    ],
  },
  join: {
    title: 'ورود و همکاری در دهات',
    intro: 'متناسب با نقش خود وارد بخش مربوط به دهات شوید.',
    items: [
      ['مشتریان','دسترسی به مسیرهای مشتریان',Users,'#entry-paths'],
      ['کسب‌وکارها','مدیریت فروش و عملیات تجاری',Building2,'#entry-paths'],
      ['سرویس‌دهندگان','ارائه خدمات و دریافت مأموریت',Handshake,'#entry-paths'],
    ],
  },
} as const;

type MenuKey = keyof typeof menus | null;

function Brand() {
  return <a className="brand" href="#top" aria-label="دهات، صفحه اصلی">
    <span className="brand-mark"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 39V19M24 25C13 25 8 19 8 10c10 0 16 5 16 15ZM24 20c0-9 6-14 16-14 0 9-5 15-16 15ZM11 39h26M16 33h16"/></svg></span>
    <span className="brand-copy"><strong>دهات</strong><small>از تولید تا بازار</small></span>
  </a>;
}

function MegaMenu({ menu, close }: { menu: Exclude<MenuKey,null>; close: () => void }) {
  const data = menus[menu];
  return <div className="mega-menu" role="region" aria-label={data.title}>
    <div className="mega-intro"><span><Sprout size={23}/></span><div><strong>{data.title}</strong><p>{data.intro}</p></div></div>
    <div className="mega-items">{data.items.map(([title,detail,Icon,href])=><a href={href} className="mega-item" key={title} onClick={close}>
      <span className="mega-item-icon"><Icon size={20}/></span><span className="mega-item-copy"><b>{title}</b><small>{detail}</small></span><ArrowLeft size={16} className="mega-arrow"/>
    </a>)}</div>
    <a className="mega-footer" href={menu==='services'?'#services':menu==='join'?'#entry-paths':'#market'} onClick={close}>مشاهده جزئیات <ArrowLeft size={16}/></a>
  </div>;
}

export default function SiteHeader() {
  const [active,setActive]=useState<MenuKey>(null);
  const [mobileOpen,setMobileOpen]=useState(false);
  const close=()=>{setActive(null);setMobileOpen(false);};
  const toggle=(key:Exclude<MenuKey,null>)=>setActive(v=>v===key?null:key);
  return <>
    <div className="announcement"><div className="container announcement-inner"><span><i/> اکوسیستم یکپارچه تولید، بازار و خدمات</span><a href="#about">دهات را بیشتر بشناسید <ArrowLeft size={14}/></a></div></div>
    <header className="site-header" id="top">
      <div className="container header-inner">
        <Brand/>
        <nav className="desktop-nav" aria-label="منوی اصلی">
          {(['market','services','join'] as const).map(key=><div className={'nav-entry '+(active===key?'open':'')} key={key}>
            <button type="button" onClick={()=>toggle(key)} aria-expanded={active===key}>{key==='market'?'بازار دهات':key==='services'?'خدمات':'همکاری با دهات'} <ChevronDown size={15}/></button>
            {active===key&&<MegaMenu menu={key} close={close}/>}
          </div>)}
          <a href="#about">درباره دهات</a><a href="#contact">ارتباط با ما</a>
        </nav>
        <div className="header-actions"><a className="header-login" href="#entry-paths">ورود به دهات <ArrowLeft size={16}/></a>
          <button className="mobile-toggle" type="button" aria-label={mobileOpen?'بستن منو':'باز کردن منو'} aria-expanded={mobileOpen} onClick={()=>setMobileOpen(v=>!v)}>{mobileOpen?<X size={23}/>:<Menu size={23}/>}</button>
        </div>
      </div>
      {mobileOpen&&<div className="mobile-nav">
        {(['market','services','join'] as const).map(key=><div key={key}>
          <button className="mobile-row" type="button" onClick={()=>toggle(key)}>{key==='market'?'بازار دهات':key==='services'?'خدمات':'همکاری با دهات'} <ChevronDown size={16}/></button>
          {active===key&&<div className="mobile-sub">{menus[key].items.map(([title,, ,href])=><a href={href} key={title} onClick={close}>{title}</a>)}</div>}
        </div>)}
        <a className="mobile-row" href="#about" onClick={close}>درباره دهات</a><a className="mobile-row" href="#contact" onClick={close}>ارتباط با ما</a>
        <a className="mobile-cta" href="#entry-paths" onClick={close}>ورود به دهات <ArrowLeft size={16}/></a>
      </div>}
    </header>
    {active&&<button className="menu-backdrop" aria-label="بستن منو" onClick={()=>setActive(null)}/>}
  </>;
}
