import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

const LANDING_PAGE = String.raw`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f8f2">
  <meta name="description" content="Dehaat Core؛ هسته مرکزی، ماژولار و API-first پلتفرم دهات.">
  <title>دهات | هسته مرکزی پلتفرم</title>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  <link
    rel="preload"
    href="https://cdn.jsdelivr.net/npm/vazir-font@30.1.0/dist/Vazir-Variable.woff2"
    as="font"
    type="font/woff2"
    crossorigin
  >
  <style>
    /* Vazir by Saber Rastikerdar — SIL Open Font License 1.1 */
    @font-face {
      font-family: "Vazir";
      src: url("https://cdn.jsdelivr.net/npm/vazir-font@30.1.0/dist/Vazir-Variable.woff2") format("woff2");
      font-style: normal;
      font-weight: 100 900;
      font-display: swap;
    }
    :root {
      color-scheme: light;
      --ink: #19352b;
      --muted: #64766d;
      --green: #28734e;
      --green-dark: #174b37;
      --green-soft: #e8f2e9;
      --blue: #438eae;
      --line: #e3ebe3;
      --paper: #ffffff;
      --bg: #f5f8f2;
      font-family: "Vazir", Tahoma, "Segoe UI", sans-serif;
    }
    html, body, button, input, select, textarea {
      font-family: "Vazir", Tahoma, "Segoe UI", sans-serif;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      min-height: 100vh;
      color: var(--ink);
      background:
        radial-gradient(ellipse at 88% 8%, rgba(116, 174, 132, .16), transparent 34rem),
        radial-gradient(ellipse at 5% 48%, rgba(67, 142, 174, .08), transparent 28rem),
        var(--bg);
    }
    a { color: inherit; text-decoration: none; }
    .shell { width: min(1120px, calc(100% - 44px)); margin: 0 auto; }
    .topbar {
      display: flex; align-items: center; justify-content: space-between;
      padding: 25px 0 20px; gap: 20px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-mark {
      display: grid; place-items: center; width: 46px; height: 46px;
      color: white; border-radius: 15px;
      background: linear-gradient(145deg, #3f8b5e, #1d5b42);
      box-shadow: 0 9px 22px rgba(34, 102, 69, .2);
    }
    .brand-mark svg { width: 29px; height: 29px; }
    .brand-name { font-size: 19px; font-weight: 850; letter-spacing: -.5px; }
    .brand-sub { display: block; margin-top: 1px; color: var(--muted); font-size: 10px; direction: ltr; text-align: right; letter-spacing: 1.8px; }
    .top-links { display: flex; align-items: center; gap: 25px; color: var(--muted); font-size: 13px; }
    .top-links a:hover { color: var(--green); }
    .top-cta, .button-primary {
      display: inline-flex; align-items: center; justify-content: center; gap: 9px;
      border-radius: 12px; padding: 12px 18px; color: white;
      background: var(--green); font-size: 13px; font-weight: 750;
      box-shadow: 0 7px 18px rgba(40, 115, 78, .16);
      transition: transform .18s ease, background .18s ease;
    }
    .top-cta:hover, .button-primary:hover { transform: translateY(-2px); background: var(--green-dark); }
    .hero {
      position: relative; overflow: hidden; display: grid;
      grid-template-columns: 1.12fr .88fr; gap: 44px; align-items: center;
      min-height: 440px; margin-top: 26px; padding: 54px 58px;
      border: 1px solid rgba(214, 230, 215, .9); border-radius: 30px;
      background: linear-gradient(118deg, rgba(255,255,255,.97) 12%, rgba(241,248,239,.94) 100%);
      box-shadow: 0 24px 70px rgba(35, 75, 52, .07);
    }
    .hero:before {
      content: ""; position: absolute; width: 440px; height: 440px; border-radius: 50%;
      left: -180px; top: -260px; border: 1px solid rgba(67,142,174,.16);
      box-shadow: 0 0 0 28px rgba(67,142,174,.025), 0 0 0 58px rgba(67,142,174,.025);
    }
    .eyebrow {
      display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px;
      color: var(--green); background: var(--green-soft); border-radius: 99px;
      font-size: 11px; font-weight: 800;
    }
    .eyebrow i { width: 7px; height: 7px; border-radius: 50%; background: #4a9b69; box-shadow: 0 0 0 4px rgba(74,155,105,.12); }
    h1 { margin: 20px 0 15px; max-width: 580px; font-size: clamp(32px, 4vw, 49px); line-height: 1.55; letter-spacing: -1.6px; font-weight: 900; }
    h1 span { color: var(--green); }
    .hero-copy { max-width: 560px; margin: 0; color: var(--muted); font-size: 15px; line-height: 2.2; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
    .button-secondary {
      display: inline-flex; align-items: center; justify-content: center; gap: 9px;
      padding: 12px 17px; border: 1px solid #dce8dd; border-radius: 12px;
      color: var(--green-dark); background: white; font-size: 13px; font-weight: 750;
      transition: border-color .18s ease, transform .18s ease;
    }
    .button-secondary:hover { transform: translateY(-2px); border-color: #9dc6a7; }
    .visual { position: relative; min-height: 300px; display: grid; place-items: center; }
    .orbit {
      position: absolute; width: 290px; height: 290px; border: 1px solid rgba(58,126,83,.17);
      border-radius: 50%; box-shadow: 0 0 0 24px rgba(58,126,83,.035), 0 0 0 54px rgba(58,126,83,.025);
    }
    .core-card {
      position: relative; z-index: 1; width: min(280px, 100%); padding: 27px 24px;
      border: 1px solid rgba(224,236,224,.95); border-radius: 24px;
      background: rgba(255,255,255,.92); box-shadow: 0 22px 55px rgba(36,80,54,.13);
      text-align: center;
    }
    .core-icon {
      width: 66px; height: 66px; display: grid; place-items: center; margin: 0 auto 15px;
      color: white; border-radius: 21px; background: linear-gradient(145deg, #4a9967, #205a40);
    }
    .core-icon svg { width: 39px; height: 39px; }
    .core-card strong { display: block; font-size: 18px; letter-spacing: .3px; }
    .core-card small { display: block; margin-top: 5px; color: var(--muted); font-size: 11px; direction: ltr; letter-spacing: 2px; }
    .core-line { width: 42px; height: 2px; margin: 17px auto 13px; background: linear-gradient(90deg, transparent, var(--blue), transparent); }
    .core-caption { color: var(--muted); font-size: 11px; line-height: 1.9; }
    .float-tag {
      position: absolute; z-index: 2; display: flex; align-items: center; gap: 7px;
      padding: 10px 13px; border: 1px solid #e5eee4; border-radius: 13px;
      background: white; box-shadow: 0 10px 26px rgba(38,76,51,.09);
      color: #355a46; font-size: 11px; font-weight: 750;
    }
    .float-tag b { width: 7px; height: 7px; border-radius: 50%; background: var(--blue); }
    .tag-one { top: 28px; right: 0; }
    .tag-two { bottom: 34px; left: -3px; }
    .tag-three { bottom: 4px; right: 26px; }
    .section-head { display: flex; align-items: end; justify-content: space-between; gap: 18px; margin: 55px 0 20px; }
    .section-kicker { color: var(--green); font-size: 11px; font-weight: 850; }
    h2 { margin: 6px 0 0; font-size: 22px; letter-spacing: -.5px; }
    .section-note { color: var(--muted); font-size: 12px; line-height: 1.9; }
    .features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
    .feature {
      padding: 23px; border: 1px solid var(--line); border-radius: 19px;
      background: rgba(255,255,255,.8); transition: transform .2s ease, box-shadow .2s ease;
    }
    .feature:hover { transform: translateY(-4px); box-shadow: 0 16px 35px rgba(36,80,54,.07); }
    .feature-icon {
      display: grid; place-items: center; width: 42px; height: 42px; margin-bottom: 17px;
      border-radius: 13px; color: var(--green); background: var(--green-soft);
      font-size: 18px; font-weight: 900;
    }
    .feature:nth-child(2) .feature-icon { color: #347e9b; background: #e8f3f7; }
    .feature:nth-child(3) .feature-icon { color: #8a7540; background: #f5f0df; }
    .feature h3 { margin: 0 0 8px; font-size: 15px; }
    .feature p { margin: 0; color: var(--muted); font-size: 12px; line-height: 2; }
    .bottom-panel {
      display: flex; align-items: center; justify-content: space-between; gap: 25px;
      margin: 32px 0 26px; padding: 24px 27px; border-radius: 20px;
      color: white; background: linear-gradient(110deg, #194c38, #286f50 65%, #327e83);
    }
    .bottom-panel h2 { margin: 0 0 5px; font-size: 17px; }
    .bottom-panel p { margin: 0; color: rgba(255,255,255,.72); font-size: 11px; line-height: 1.9; }
    .bottom-panel .button-secondary { flex: 0 0 auto; border: 0; color: var(--green-dark); }
    footer { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 10px 0 27px; color: #829087; font-size: 10px; }
    footer span:last-child { direction: ltr; letter-spacing: 1.3px; }
    @media (max-width: 800px) {
      .hero { grid-template-columns: 1fr; gap: 12px; padding: 40px 30px 25px; }
      .visual { min-height: 285px; }
      .features { grid-template-columns: 1fr; }
      .section-head { align-items: start; flex-direction: column; }
    }
    @media (max-width: 540px) {
      .shell { width: min(100% - 28px, 1120px); }
      .topbar { padding-top: 16px; }
      .top-links { display: none; }
      .top-cta { padding: 10px 12px; font-size: 11px; }
      .hero { margin-top: 12px; padding: 32px 21px 20px; border-radius: 23px; }
      h1 { font-size: 31px; }
      .hero-copy { font-size: 13px; }
      .visual { min-height: 265px; }
      .orbit { width: 235px; height: 235px; }
      .core-card { width: 235px; padding: 22px 17px; }
      .tag-one { right: -4px; }
      .tag-two { left: -5px; }
      .tag-three { right: 4px; }
      .bottom-panel { align-items: start; flex-direction: column; }
      footer { align-items: start; flex-direction: column; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="دهات">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 48 48" fill="none">
            <path d="M24 39C24 27 18 18 8 12C8 24 13 32 24 39Z" fill="#D9F0D8"/>
            <path d="M24 39C24 25 30 14 41 8C41 23 35 33 24 39Z" fill="#A9D6B2"/>
            <path d="M24 40C24 29 24 21 24 12" stroke="white" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M5 42C15 38 32 38 43 42" stroke="#8ED0E4" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </span>
        <span><span class="brand-name">دهات</span><span class="brand-sub">DEHAAT CORE</span></span>
      </a>
      <nav class="top-links" aria-label="دسترسی سریع">
        <a href="#capabilities">معماری هسته</a>
        <a href="/api/health/ready">وضعیت سرویس</a>
      </nav>
      <a class="top-cta" href="/api/docs">مستندات API <span aria-hidden="true">←</span></a>
    </header>

    <main>
      <section class="hero">
        <div>
          <div class="eyebrow"><i></i> زیرساخت مرکزی پلتفرم دهات</div>
          <h1>زنجیره‌ای یکپارچه،<br><span>هسته‌ای هوشمند و ماژولار</span></h1>
          <p class="hero-copy">
            دهات، مسیر ارتباط تولیدکننده تا بازار را با معماری مستقل و سرویس‌های هماهنگ پشتیبانی می‌کند.
            Dehaat Core نقطه اتکای هویت، داده‌های مرجع و قابلیت‌های مشترک این اکوسیستم است.
          </p>
          <div class="actions">
            <a class="button-primary" href="/api/docs">مشاهده مستندات API <span aria-hidden="true">←</span></a>
            <a class="button-secondary" href="/api/health/ready">بررسی سلامت سرویس <span aria-hidden="true">↗</span></a>
          </div>
        </div>

        <div class="visual" aria-label="نمای مفهومی هسته مرکزی دهات">
          <div class="orbit"></div>
          <div class="float-tag tag-one"><b></b> معماری ماژولار</div>
          <div class="float-tag tag-two"><b></b> هویت و دسترسی</div>
          <div class="float-tag tag-three"><b></b> API محور</div>
          <div class="core-card">
            <div class="core-icon">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M24 39C24 27 18 18 8 12C8 24 13 32 24 39Z" fill="#D9F0D8"/>
                <path d="M24 39C24 25 30 14 41 8C41 23 35 33 24 39Z" fill="#A9D6B2"/>
                <path d="M24 40C24 29 24 21 24 12" stroke="white" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M5 42C15 38 32 38 43 42" stroke="#8ED0E4" stroke-width="2.4" stroke-linecap="round"/>
              </svg>
            </div>
            <strong>هسته مرکزی دهات</strong>
            <small>DEHAAT CORE</small>
            <div class="core-line"></div>
            <div class="core-caption">هویت · داده مرجع · قراردادهای مشترک</div>
          </div>
        </div>
      </section>

      <section id="capabilities">
        <div class="section-head">
          <div><div class="section-kicker">CORE CAPABILITIES</div><h2>پایه‌های فنی اکوسیستم</h2></div>
          <div class="section-note">زیرساختی مستقل برای توسعه مرحله‌ای و پایدار سرویس‌ها</div>
        </div>
        <div class="features">
          <article class="feature">
            <div class="feature-icon">⌘</div>
            <h3>هویت و کنترل دسترسی</h3>
            <p>احراز هویت پنل، توکن‌های امن و کنترل مجوزها بر اساس نقش؛ با مرز مشخص میان کاربران و سرویس‌ها.</p>
          </article>
          <article class="feature">
            <div class="feature-icon">◇</div>
            <h3>داده‌های مرکزی</h3>
            <p>مدیریت داده‌های مرجع و قابلیت‌های مشترک در یک هسته مستقل، بدون وابستگی مستقیم کانال‌ها به دیتابیس یکدیگر.</p>
          </article>
          <article class="feature">
            <div class="feature-icon">⌘</div>
            <h3>معماری توسعه‌پذیر</h3>
            <p>ساختار ماژولار و API-first برای رشد B2C، کسب‌وکارها و تجارت، با امکان جداسازی سرویس‌ها در آینده.</p>
          </article>
        </div>
      </section>

      <section class="bottom-panel">
        <div>
          <h2>برای شروع، مستندات فنی در دسترس است.</h2>
          <p>مسیرهای API، ورودی‌ها، خروجی‌ها و گروه‌بندی سرویس‌ها را در Swagger مشاهده کنید.</p>
        </div>
        <a class="button-secondary" href="/api/docs">ورود به Swagger <span aria-hidden="true">←</span></a>
      </section>
    </main>

    <footer>
      <span>دهات؛ پیوند پایدار میان تولید، زنجیره تأمین و بازار</span>
      <span>DEHAAT CORE · PLATFORM API</span>
    </footer>
  </div>
</body>
</html>`;

@ApiExcludeController()
@Controller()
export class LandingController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  getLandingPage(): string {
    return LANDING_PAGE;
  }
}
