import Image from 'next/image';
import SiteHeader from '@/components/site-header';
import HomepageHeroSlider from '@/components/homepage-hero-slider';
import { readHomepageSlides } from '@/lib/homepage-content';

export default async function HomePage() {
  const slides = await readHomepageSlides();
  return <>
    <SiteHeader/>
    <main className="homepage-main">
      <HomepageHeroSlider slides={slides}/>
    </main>
    <footer className="homepage-minimal-footer">
      <div className="container">
        <a href="/" className="homepage-footer-brand">
          <Image src="/images/dehaat-logo.png" alt="دهات" width={34} height={34}/>
          <span><b>دهات</b><small>از مزرعه تا سفره‌ی شما</small></span>
        </a>
        <span>© {new Date().getFullYear()} دهات · تمامی حقوق محفوظ است.</span>
      </div>
    </footer>
  </>;
}
