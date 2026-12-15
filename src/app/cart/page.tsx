import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import SiteHeader from '@/components/site-header';
import StoreCartPage from '@/components/store-cart-page';

export const metadata: Metadata = {
  title: 'سبد خرید',
  description: 'مدیریت اقلام سبد خرید و انتخاب روش ارسال و پرداخت در دهات.',
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <>
      <SiteHeader />
      <StoreCartPage />
      <footer className="storefront-footer">
        <div className="storefront-footer-inner">
          <a href="/"><Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42}/><strong>دهات</strong></a>
          <span>بازار آنلاین محصولات کشاورزی و سوپرمارکتی</span>
          <Link href="/products">ادامه خرید</Link>
        </div>
      </footer>
    </>
  );
}
