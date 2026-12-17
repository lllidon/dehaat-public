import type { Metadata } from 'next';
import TestPaymentReturn from '@/components/test-payment-return';

export const metadata: Metadata = {
  title: 'نتیجه پرداخت آزمایشی | دهات',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function TestGatewayReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] || '' : params.token || '';
  return <TestPaymentReturn token={token} />;
}
