import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { StoreCartProvider } from '@/components/store-cart-provider';
import { WeeklyBasketProvider } from '@/components/weekly-basket-provider';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'دهات | بازار آنلاین محصولات کشاورزی و سوپرمارکتی', template: '%s | دهات' },
  description: 'بازار آنلاین دهات؛ پیوند تولیدکنندگان، فروشگاه‌ها، مشتریان و سرویس‌دهندگان برای خرید و همکاری در زنجیره تأمین.',
  applicationName: 'دهات',
  keywords: ['دهات','بازار آنلاین','محصولات کشاورزی','سوپرمارکت','تولیدکنندگان','زنجیره تأمین'],
  openGraph: { type: 'website', locale: 'fa_IR', siteName: 'دهات', title: 'دهات | بازار آنلاین محصولات کشاورزی و سوپرمارکتی', description: 'از مزرعه تا سفره‌ی شما؛ بازار یکپارچه محصولات و خدمات دهات.' },
  icons: { icon: '/images/dehaat-logo.png' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#111318', colorScheme: 'dark' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl"><body><StoreCartProvider><WeeklyBasketProvider>{children}</WeeklyBasketProvider></StoreCartProvider></body></html>;
}
