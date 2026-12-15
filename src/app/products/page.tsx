import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import SiteHeader from '@/components/site-header';
import ProductCatalog from '@/components/product-catalog';
import { readCatalogBootstrap } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'فهرست محصولات',
  description: 'جستجو و بررسی محصولات منتشرشده در کاتالوگ مرکزی دهات، همراه با دسته‌بندی، برند و مشخصات کالا.',
};

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; brand?: string }>;
}) {
  const [{ categories, brands, products, unavailable }, query] = await Promise.all([
    readCatalogBootstrap(),
    searchParams,
  ]);

  return (
    <>
      <SiteHeader/>
      <ProductCatalog
        categories={categories}
        brands={brands}
        initialProducts={products.items}
        initialTotal={products.total}
        initialUnavailable={unavailable}
        initialSearch={query.q || ''}
        initialCategory={query.category || ''}
        initialBrand={query.brand || ''}
      />
      <footer className="storefront-footer">
        <div className="storefront-footer-inner">
          <a href="/"><Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42}/><strong>دهات</strong></a>
          <span>بازار آنلاین محصولات کشاورزی و سوپرمارکتی</span>
          <a href="/">بازگشت به صفحه اصلی <ArrowLeft size={15}/></a>
        </div>
      </footer>
    </>
  );
}
