import type { Metadata } from 'next';
import TestPaymentReturn from '@/components/test-payment-return';

export const metadata: Metadata = {
  title: 'نتیجه پرداخت سفارش | دهات',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function CheckoutPaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ paymentId?: string | string[] }>;
}) {
  const params = await searchParams;
  const paymentId = Array.isArray(params.paymentId) ? params.paymentId[0] || '' : params.paymentId || '';
  return <TestPaymentReturn paymentId={paymentId} />;
}
