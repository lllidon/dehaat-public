import type { Metadata } from 'next';
import MockSellerStorefront from '@/components/mock-seller-storefront';

type SearchValue = string | string[] | undefined;
type SearchParams = Record<string, SearchValue>;

function firstValue(value: SearchValue): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function clean(value: string, max = 120): string {
  return value.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const [route, query] = await Promise.all([params, searchParams]);
  const isProducer = firstValue(query.type) === 'producer' || route.slug.startsWith('producer-');
  const fallbackName = isProducer ? 'باغ مرکبات بهارستان' : 'بازرگانی محصولات تازه آریا';
  const name = clean(firstValue(query.name)) || fallbackName;
  const title = isProducer
    ? `${name} | تولیدکننده و عرضه مستقیم محصولات کشاورزی`
    : `${name} | فروشگاه محصولات کشاورزی و غذایی`;
  const description = isProducer
    ? `معرفی ${name}؛ مشاهده محصولات کشاورزی، کیفیت، قیمت عمده، اطلاعات تماس و موقعیت تولیدکننده در بازار دهات.`
    : `معرفی ${name}؛ مشاهده محصولات، قیمت‌ها، شرایط تأمین عمده، اطلاعات تماس و موقعیت فروشگاه در بازار دهات.`;
  const canonical = `/store/${route.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
    openGraph: {
      type: 'website',
      locale: 'fa_IR',
      siteName: 'دهات',
      title,
      description,
      url: canonical,
      images: [{ url: '/images/hero-grocery.jpg', width: 1672, height: 941, alt: `محصولات تازه در ${name}` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: ['/images/hero-grocery.jpg'] },
  };
}

export default async function SellerStorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [route, query] = await Promise.all([params, searchParams]);
  const requestedType = firstValue(query.type);
  const type = requestedType === 'producer' || (!requestedType && route.slug.startsWith('producer-'))
    ? 'producer'
    : 'business';
  const fallbackName = type === 'producer' ? 'باغ مرکبات بهارستان' : 'بازرگانی محصولات تازه آریا';
  const name = clean(firstValue(query.name)) || fallbackName;
  const code = clean(firstValue(query.code), 32) || route.slug.slice(-8).toUpperCase();
  const rawSellerId = clean(firstValue(query.sellerId), 24);
  const sellerId = /^[a-f\\d]{24}$/i.test(rawSellerId) ? rawSellerId : '';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': type === 'producer' ? 'Organization' : 'Store',
    name,
    description: type === 'producer'
      ? `تولید و عرضه مستقیم محصولات کشاورزی توسط ${name}.`
      : `فروش و تأمین محصولات کشاورزی و غذایی توسط ${name}.`,
    url: `/store/${route.slug}`,
    image: '/images/hero-grocery.jpg',
    brand: { '@type': 'Brand', name: 'دهات' },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <MockSellerStorefront name={name} type={type} code={code} sellerId={sellerId} />
    </>
  );
}
