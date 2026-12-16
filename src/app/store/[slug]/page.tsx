import type { Metadata } from 'next';
import MockSellerStorefront from '@/components/mock-seller-storefront';

export const metadata: Metadata = {
  title: 'فروشگاه اختصاصی فروشنده',
  description: 'صفحه اختصاصی معرفی فروشگاه، محصولات، آمار، موقعیت و نظرات مشتریان در بازار دهات.',
};

type SearchValue = string | string[] | undefined;
type SearchParams = Record<string, SearchValue>;

function firstValue(value: SearchValue): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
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
  const fallbackName = type === 'producer' ? 'باغ نمونه دهات' : 'فروشگاه نمونه دهات';
  const name = firstValue(query.name).trim().slice(0, 100) || fallbackName;
  const code = firstValue(query.code).trim().slice(0, 32) || route.slug.slice(-8).toUpperCase();

  return <MockSellerStorefront name={name} type={type} code={code} />;
}
