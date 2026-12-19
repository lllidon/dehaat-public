import type { Metadata } from 'next';
import SiteHeader from '@/components/site-header';
import CustomerAccount from '@/components/customer-account';

export const metadata: Metadata = {
  title: 'پنل مشتریان',
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return <>
    <SiteHeader hideAccountLogout />
    <CustomerAccount />
  </>;
}
