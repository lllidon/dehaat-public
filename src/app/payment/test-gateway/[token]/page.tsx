import type { Metadata } from 'next';
import TestPaymentGateway from '@/components/test-payment-gateway';

export const metadata: Metadata = {
  title: 'درگاه پرداخت آزمایشی | دهات',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function TestGatewayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TestPaymentGateway token={token} />;
}
