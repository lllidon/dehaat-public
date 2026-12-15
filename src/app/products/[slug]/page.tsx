import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import SiteHeader from '@/components/site-header';
import ProductDetailView from '@/components/product-detail';
import { catalogId, CatalogProduct, readCatalogProducts, readPublishedProduct } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const product = await readPublishedProduct((await params).slug);
    if (!product) return { title: 'محصول پیدا نشد' };
    return {
      title: product.title || product.name,
      description: product.metaDescription || product.shortDescription || product.description || product.name,
      openGraph: {
        title: product.metaTitle || product.title || product.name,
        description: product.metaDescription || product.shortDescription || product.description || product.name,
        images: product.imageUrl ? [product.imageUrl] : undefined,
      },
    };
  } catch {
    return { title: 'جزئیات محصول' };
  }
}

export default async function ProductPage({ params }: PageProps) {
  const slug = (await params).slug;
  let product: CatalogProduct | null = null;
  let unavailable = false;
  try {
    product = await readPublishedProduct(slug);
  } catch {
    unavailable = true;
  }

  if (!product && !unavailable) notFound();

  if (!product) {
    return (
      <>
        <SiteHeader/>
        <main className="store-catalog-page"><div className="store-catalog-wrap store-product-error">
          <h1>جزئیات محصول در دسترس نیست</h1>
          <p>ارتباط با کاتالوگ مرکزی دهات برقرار نشد. تنظیمات اتصال وب‌سایت را بررسی کنید.</p>
          <Link href="/products">بازگشت به فهرست محصولات <ArrowLeft size={16}/></Link>
        </div></main>
      </>
    );
  }

  const category = typeof product.categoryId === 'object' ? product.categoryId : null;
  let relatedProducts: CatalogProduct[] = [];
  const categoryId = catalogId(product.categoryId);
  if (categoryId) {
    try {
      const result = await readCatalogProducts({ page: 1, limit: 5, categoryIds: categoryId, sort: 'newest' });
      relatedProducts = result.items.filter(item => item._id !== product?._id).slice(0, 4);
    } catch {
      relatedProducts = [];
    }
  }

  return (
    <>
      <SiteHeader/>
      <ProductDetailView product={product} category={category} relatedProducts={relatedProducts}/>
      <footer className="storefront-footer">
        <div className="storefront-footer-inner">
          <a href="/"><Image src="/images/dehaat-logo.png" alt="دهات" width={42} height={42}/><strong>دهات</strong></a>
          <span>بازار آنلاین محصولات کشاورزی و سوپرمارکتی</span>
          <Link href="/products">بازگشت به محصولات <ArrowLeft size={15}/></Link>
        </div>
      </footer>
    </>
  );
}
