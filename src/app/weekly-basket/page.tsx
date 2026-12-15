import type {Metadata} from 'next';
import Image from 'next/image';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import SiteHeader from '@/components/site-header';
import WeeklyBasketPage from '@/components/weekly-basket-page';

export const metadata:Metadata={title:'سبد هفتگی من',description:'مدیریت فهرست خرید هفتگی و برنامه تحویل در دهات.',robots:{index:false}};

export default function Page(){
  return <>
    <SiteHeader/>
    <WeeklyBasketPage/>
    <footer className="storefront-footer">
      <div className="storefront-footer-inner">
        <a href="/"><Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42}/><strong>دهات</strong></a>
        <span>بازار آنلاین محصولات کشاورزی و سوپرمارکتی</span>
        <Link href="/products">ادامه خرید <ArrowLeft size={15}/></Link>
      </div>
    </footer>
  </>;
}
