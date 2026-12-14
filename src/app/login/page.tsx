import type { Metadata } from 'next';
import CustomerAuth from '@/components/customer-auth';

export const metadata: Metadata = {
  title: 'ورود و ثبت‌نام مشتریان',
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return <CustomerAuth />;
}
