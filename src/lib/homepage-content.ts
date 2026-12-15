import { catalogMediaUrl } from './catalog';

export type HomepageSlide = {
  key: 'products' | 'weekly-basket' | 'partnership';
  title: string;
  highlight: string;
  description: string;
  imageUrl: string;
  primaryButtonText: string;
  primaryButtonUrl: string;
  secondaryButtonText: string;
  secondaryButtonUrl: string;
  enabled: boolean;
  sortOrder: number;
};

export const DEFAULT_HOMEPAGE_SLIDES: HomepageSlide[] = [
  { key: 'products', title: 'دهات، بازار آنلاین', highlight: 'محصولات کشاورزی و سوپرمارکتی', description: 'خرید آسان و سریع محصولات تازه، مواد غذایی و کالاهای موردنیاز خانه؛ با دسترسی به تولیدکنندگان و کسب‌وکارهای معتبر در یک مسیر یکپارچه.', imageUrl: '', primaryButtonText: 'خرید و مشاهده محصولات', primaryButtonUrl: '/products', secondaryButtonText: 'مشاهده دسته‌بندی‌ها', secondaryButtonUrl: '/products', enabled: true, sortOrder: 1 },
  { key: 'weekly-basket', title: 'خرید هوشمند و منظم', highlight: 'سبد خرید هفتگی دهات', description: 'مایحتاج تازه و روزمره خانه را برنامه‌ریزی کنید و خریدهای هفتگی خود را ساده‌تر، منظم‌تر و یکپارچه‌تر انجام دهید.', imageUrl: '', primaryButtonText: 'ساخت سبد هفتگی', primaryButtonUrl: '/weekly-basket', secondaryButtonText: 'مشاهده محصولات', secondaryButtonUrl: '/products', enabled: true, sortOrder: 2 },
  { key: 'partnership', title: 'همراه ما در مسیر رشد', highlight: 'به خانواده دهات بپیوندید', description: 'تولیدکنندگان، کسب‌وکارها و سرویس‌دهندگان می‌توانند با حضور در اکوسیستم دهات، فعالیت خود را توسعه دهند و به بازار گسترده‌تری متصل شوند.', imageUrl: '', primaryButtonText: 'شروع همکاری', primaryButtonUrl: '/account', secondaryButtonText: 'آشنایی با خدمات', secondaryButtonUrl: '/services', enabled: true, sortOrder: 3 },
];

export async function readHomepageSlides(): Promise<HomepageSlide[]> {
  const apiBase = (process.env.CORE_API_URL || process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');
  try {
    const response = await fetch(apiBase + '/public/site-content/homepage', {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Homepage content unavailable');
    const payload = await response.json();
    if (!Array.isArray(payload?.slides) || payload.slides.length === 0) return DEFAULT_HOMEPAGE_SLIDES;
    return payload.slides
      .filter((slide: HomepageSlide) => slide && slide.enabled !== false)
      .sort((a: HomepageSlide, b: HomepageSlide) => a.sortOrder - b.sortOrder)
      .map((slide: HomepageSlide) => ({ ...slide, imageUrl: catalogMediaUrl(slide.imageUrl) }));
  } catch {
    return DEFAULT_HOMEPAGE_SLIDES;
  }
}
