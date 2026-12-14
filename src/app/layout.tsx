import type { Metadata, Viewport } from 'next';
import './globals.css';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'دهات | پیوند هوشمند تولید، بازار و خدمات', template: '%s | دهات' },
  description: 'دهات، بستر یکپارچه معرفی زنجیره تولید و تأمین، ارتباط کسب‌وکارها و دسترسی به خدمات تخصصی.',
  applicationName: 'دهات',
  keywords: ['دهات','زنجیره تأمین','تولیدکنندگان','کسب‌وکارهای کشاورزی','خدمات کشاورزی'],
  openGraph: { type: 'website', locale: 'fa_IR', siteName: 'دهات', title: 'دهات | پیوند هوشمند تولید، بازار و خدمات', description: 'از تولید تا بازار؛ ارتباط شفاف‌تر و هوشمندتر در اکوسیستم دهات.' },
  icons: { icon: '/favicon.svg' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f7f8f4' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fa" dir="rtl"><body>{children}</body></html>;
}
