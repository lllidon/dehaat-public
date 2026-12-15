'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Leaf, ShieldCheck, ShoppingBasket, Sprout, Store, Truck, Wheat } from 'lucide-react';
import type { HomepageSlide } from '@/lib/homepage-content';

const SLIDE_KICKERS: Record<HomepageSlide['key'], string> = {
  products: 'از مزرعه تا سفره‌ی شما',
  'weekly-basket': 'خرید برنامه‌ریزی‌شده، زندگی آسوده‌تر',
  partnership: 'رشد مشترک در زنجیره تأمین',
};
const MATERIALS = [
  { label: 'میوه و سبزیجات', icon: Leaf, className: 'material-one' },
  { label: 'تولیدکنندگان', icon: Sprout, className: 'material-two' },
  { label: 'سبد خرید هفتگی', icon: ShoppingBasket, className: 'material-three' },
  { label: 'کالاهای سوپرمارکتی', icon: Store, className: 'material-four' },
  { label: 'غلات و محصولات زراعی', icon: Wheat, className: 'material-five' },
  { label: 'ارسال و لجستیک', icon: Truck, className: 'material-six' },
];

function ActionLink({ href, children, primary = false }: { href: string; children: React.ReactNode; primary?: boolean }) {
  const external = /^https?:\/\//i.test(href);
  return <a className={primary ? 'home-slide-button primary' : 'home-slide-button secondary'} href={href || '#'} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>{children}</a>;
}

export default function HomepageHeroSlider({ slides }: { slides: HomepageSlide[] }) {
  const safeSlides = slides.length ? slides : [];
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    if (safeSlides.length < 2) return;
    const timer = window.setInterval(() => setActiveIndex(current => (current + 1) % safeSlides.length), 7000);
    return () => window.clearInterval(timer);
  }, [safeSlides.length]);
  useEffect(() => { if (activeIndex >= safeSlides.length) setActiveIndex(0); }, [activeIndex, safeSlides.length]);
  if (!safeSlides.length) return null;
  const slide = safeSlides[activeIndex];
  const image = slide.imageUrl;

  const move = (direction: number) => setActiveIndex(current => (current + direction + safeSlides.length) % safeSlides.length);

  return <section className="home-slider" aria-roledescription="carousel" aria-label="اسلایدر اصلی دهات">
    <div className="home-slider-glow glow-a"/><div className="home-slider-glow glow-b"/>
    <div className="home-slider-grid"/>
    <div className="home-slider-material" aria-hidden="true">
      {MATERIALS.map(item => { const Icon = item.icon; return <span className={'home-material-chip ' + item.className} key={item.label}><Icon size={15}/>{item.label}</span>; })}
      <span className="home-material-orbit orbit-a"/><span className="home-material-orbit orbit-b"/>
    </div>
    <div className="container home-slider-inner">
      <div className="home-slide-copy" key={slide.key}>
        <span className="home-slide-kicker"><Leaf size={15}/>{SLIDE_KICKERS[slide.key] || 'بازار یکپارچه دهات'}</span>
        <h1>{slide.title}<br/><em>{slide.highlight}</em></h1>
        <p>{slide.description}</p>
        <div className="home-slide-actions">
          <ActionLink href={slide.primaryButtonUrl} primary>{slide.primaryButtonText}<ShoppingBasket size={18}/></ActionLink>
          <ActionLink href={slide.secondaryButtonUrl}>{slide.secondaryButtonText}<ArrowLeft size={17}/></ActionLink>
        </div>
        <div className="home-slide-trust"><span><ShieldCheck size={16}/> مسیر خرید شفاف</span><span><Truck size={17}/> پیگیری خدمات و ارسال</span></div>
      </div>
      <div className="home-slide-visual">
        <div className="home-slide-image-glow"/>
        <div className="home-slide-image-stage">
          {image ? <Image key={image} src={image} alt={slide.highlight || slide.title} width={920} height={680} priority unoptimized className="home-slide-image"/> :
            <div className={'home-slide-placeholder placeholder-' + slide.key}>
              <span className="placeholder-leaf"><Leaf size={36}/></span>
              <span className="placeholder-basket"><ShoppingBasket size={72}/></span>
              <span className="placeholder-sprout"><Sprout size={48}/></span>
            </div>}
        </div>
        <span className="home-slide-float float-a"><Leaf size={17}/> تولید تازه</span>
        <span className="home-slide-float float-b"><ShoppingBasket size={17}/> بازار دهات</span>
        <span className="home-slide-float float-c"><Truck size={17}/> ارسال و تحویل</span>
      </div>
    </div>
    <div className="container home-slider-controls">
      <div className="home-slide-pagination" aria-label="انتخاب اسلاید">
        {safeSlides.map((item,index)=><button key={item.key} type="button" className={index===activeIndex?'active':''} onClick={()=>setActiveIndex(index)} aria-label={'رفتن به اسلاید ' + (index+1)} aria-current={index===activeIndex?'true':undefined}/>)}
      </div>
      <div className="home-slide-counter"><b>{String(activeIndex+1).padStart(2,'0')}</b><span>/</span>{String(safeSlides.length).padStart(2,'0')}</div>
      <div className="home-slide-arrows"><button type="button" onClick={()=>move(-1)} aria-label="اسلاید قبلی"><ChevronRight size={18}/></button><button type="button" onClick={()=>move(1)} aria-label="اسلاید بعدی"><ChevronLeft size={18}/></button></div>
    </div>
  </section>;
}
