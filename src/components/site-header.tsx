'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity, Apple, ArrowLeft, BadgePercent, CheckCircle2, ChevronDown, Grid2X2, HeartPulse, House,
  MapPin, Menu, Search, ShoppingCart, Sparkles,
  Store, UserRound, X, Headphones, Package, Truck, ListChecks, Minus, Plus, Trash2,
  Building2, CircleUserRound, ClipboardList, LogOut, MapPinned, Wallet, Wheat,
} from 'lucide-react';
import Image from 'next/image';
import WebsiteNotifications from '@/components/website-notifications';
import { useStoreCart } from '@/components/store-cart-provider';
import { useWeeklyBasket } from '@/components/weekly-basket-provider';
import { coreRequest, type AccountUpgradeSnapshot } from '@/lib/core-api';

type HeaderCustomerSession = {
  member: { id: string; name: string; email?: string | null; phone?: string };
  customer: { id: string; firstName: string; lastName: string; mobile: string; email?: string | null; status: string; createdAt?: string };
};
type HeaderCustomerWallet = {
  currencyCode: string;
  availableMinor: number;
  reservedMinor: number;
  creditAvailableMinor: number;
  currency?: { symbol: string; decimals: number; isBase: boolean } | null;
};
const formatWalletValue = (value: number, decimals = 0) => new Intl.NumberFormat('fa-IR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: Math.max(0, Math.min(6, decimals)),
}).format(value / Math.pow(10, Math.max(0, Math.min(6, decimals))));

const roleLabels: Record<string, string> = {
  producer: 'تولیدکننده', business_owner: 'کسب‌وکار', service_provider: 'سرویس‌دهنده',
  driver: 'راننده', inspector: 'بازرس',
};

type MenuCategory = {
  _id: string;
  name: string;
  level: number;
  parentId?: string | null;
  shortDescription?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
  sortOrder?: number;
};

type MenuCategoryPayload = {
  items?: MenuCategory[];
  message?: string;
};

function sortMenuCategories(items: MenuCategory[]) {
  return [...items].sort((a, b) =>
    (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, 'fa'),
  );
}
const navItems = [
  { title: 'همه دسته‌بندی‌ها', icon: Grid2X2, href: '/products', menu: true },
  { title: 'تخفیف‌ها و پیشنهادها', icon: BadgePercent, href: '/products', accent: true },
  { title: 'سبد هفتگی', icon: ListChecks, href: '/weekly-basket' },
  { title: 'خدمات دهات', icon: Truck, href: '/services' },
  { title: 'پشتیبانی', icon: Headphones, href: '/support' },
];

export default function SiteHeader({ hideAccountLogout = false }: { hideAccountLogout?: boolean } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    count, items, ready: cartReady, setQuantity, removeItem, authenticated, resetSessionCart,
    deliveryAddresses, deliveryAddressesLoading, selectedDeliveryAddress, selectedDeliveryAddressId,
    setSelectedDeliveryAddressId, refreshDeliveryAddresses,
  } = useStoreCart();
  const weekly = useWeeklyBasket();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCategories, setMenuCategories] = useState<MenuCategory[]>([]);
  const [menuCategoriesLoading, setMenuCategoriesLoading] = useState(false);
  const [menuCategoriesError, setMenuCategoriesError] = useState('');
  const [menuCategoriesReload, setMenuCategoriesReload] = useState(0);
  const [activeMenuCategoryId, setActiveMenuCategoryId] = useState('');
  const menuCategoriesLoaded = useRef(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountSession, setAccountSession] = useState<HeaderCustomerSession | null>(null);
  const [accountUpgrade, setAccountUpgrade] = useState<AccountUpgradeSnapshot | null>(null);
  const [accountWallet, setAccountWallet] = useState<HeaderCustomerWallet | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountError, setAccountError] = useState('');
  const cartMenuRef = useRef<HTMLDivElement>(null);
  const locationMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const close = () => { setMenuOpen(false); setMobileOpen(false); };

  useEffect(() => {
    if (!menuOpen && !mobileOpen) return;
    if (menuCategoriesLoaded.current) return;

    const controller = new AbortController();
    setMenuCategoriesLoading(true);
    setMenuCategoriesError('');

    fetch('/api/catalog/categories', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json().catch(() => ({})) as MenuCategoryPayload;
        if (!response.ok) throw new Error(payload.message || 'دریافت دسته‌بندی‌های دهات ناموفق بود.');
        return payload;
      })
      .then(payload => {
        if (controller.signal.aborted) return;
        setMenuCategories(Array.isArray(payload.items) ? payload.items : []);
        menuCategoriesLoaded.current = true;
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          setMenuCategoriesError(reason instanceof Error ? reason.message : 'ارتباط با دسته‌بندی‌های دهات برقرار نشد.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setMenuCategoriesLoading(false);
      });

    return () => controller.abort();
  }, [menuOpen, mobileOpen, menuCategoriesReload]);
  useEffect(() => {
    let alive = true;
    setAccountLoading(true);
    coreRequest<HeaderCustomerSession>('/customer/auth/me')
      .then(async profile => {
        if (!alive) return;
        setAccountSession(profile);
        const [snapshot, walletData] = await Promise.all([
          coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade').catch(() => null),
          coreRequest<{ items: HeaderCustomerWallet[] }>('/customer/wallet').catch(() => ({ items: [] })),
        ]);
        if (alive) {
          setAccountUpgrade(snapshot);
          const walletItems = walletData.items || [];
          setAccountWallet(walletItems.find(item => item.currencyCode === 'IRR') || walletItems[0] || null);
        }
      })
      .catch(() => {
        if (!alive) return;
        setAccountSession(null);
        setAccountUpgrade(null);
        setAccountWallet(null);
      })
      .finally(() => { if (alive) setAccountLoading(false); });
    return () => { alive = false; };
  }, [authenticated]);

  useEffect(() => {
    if (!accountSession) return;
    let alive = true;
    const refresh = () => { if (!document.hidden) void coreRequest<{items:HeaderCustomerWallet[]}>('/customer/wallet').then(data => {
      if (alive) setAccountWallet(data.items.find(item => item.currencyCode === 'IRR') || null);
    }).catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [accountSession, accountOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [accountOpen]);

  useEffect(() => {
    if (!locationOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!locationMenuRef.current?.contains(event.target as Node)) setLocationOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setLocationOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [locationOpen]);

  const openLocationPicker = () => {
    const nextOpen = !locationOpen;
    setLocationOpen(nextOpen);
    if (nextOpen) {
      setAccountOpen(false);
      setCartOpen(false);
      if (authenticated) void refreshDeliveryAddresses();
    }
  };

  const logout = async () => {
    setLoggingOut(true);
    setAccountError('');
    try {
      await coreRequest('/customer/auth/logout', { method: 'POST', body: '{}' });
      resetSessionCart();
      weekly.resetSession();
      setAccountSession(null);
      setAccountUpgrade(null);
      setAccountWallet(null);
      setAccountOpen(false);
      setCartOpen(false);
      setLocationOpen(false);
      router.refresh();
    } catch (reason) {
      setAccountError(reason instanceof Error ? reason.message : 'خروج از حساب انجام نشد.');
    } finally {
      setLoggingOut(false);
    }
  };

  const approvedOrganizations = accountUpgrade?.organizations.filter(item => item.status === 'approved') ?? [];
  const producerOrganizations = approvedOrganizations.filter(item => item.type === 'producer');
  const businessOrganizations = approvedOrganizations.filter(item => item.type !== 'producer');
  const activeRoles = accountUpgrade?.activeRoles ?? [];
  const hasBusinessWorkspace = activeRoles.includes('business_owner');
  const hasServiceWorkspace = activeRoles.some(role => ['producer', 'service_provider', 'driver', 'inspector'].includes(role));
  useEffect(() => {
    if (!cartOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!cartMenuRef.current?.contains(event.target as Node)) setCartOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setCartOpen(false); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown); };
  }, [cartOpen]);
  const formatCount = (value: number) => new Intl.NumberFormat('fa-IR').format(value);
  const rootMenuCategories = useMemo(
    () => sortMenuCategories(menuCategories.filter(category => Number(category.level) === 1 && !category.parentId)),
    [menuCategories],
  );
  const selectedMenuCategory = rootMenuCategories.find(category => category._id === activeMenuCategoryId) || null;
  const childMenuCategories = useMemo(
    () => sortMenuCategories(menuCategories.filter(category =>
      Number(category.level) === 2 && category.parentId === activeMenuCategoryId,
    )),
    [menuCategories, activeMenuCategoryId],
  );
  const retryMenuCategories = () => {
    menuCategoriesLoaded.current = false;
    setMenuCategoriesReload(value => value + 1);
  };
  const menuCategoryHref = (category: MenuCategory) => '/products?category=' + encodeURIComponent(category._id);

  return (
    <>
    <header className="site-header" id="top">
      <div className="topbar">
        <div className="container topbar-inner">
          <a className="brand" href="/" aria-label="دهات، صفحه اصلی">
            <Image src="/images/dehaat-logo.png" alt="لوگوی دهات" width={54} height={54} priority />
            <span className="brand-copy"><strong>دهات</strong><small>بازار آنلاین محصولات کشاورزی</small></span>
          </a>

          <div className="location-popover-wrap" ref={locationMenuRef}>
            <button
              className="location-button"
              type="button"
              aria-label="انتخاب موقعیت تحویل"
              aria-haspopup="dialog"
              aria-expanded={locationOpen}
              aria-controls="header-delivery-location-popover"
              onClick={openLocationPicker}
            >
              <MapPin size={18}/>
              <span>{selectedDeliveryAddress ? selectedDeliveryAddress.city + '، ' + selectedDeliveryAddress.title : 'انتخاب موقعیت تحویل'}</span>
              <ChevronDown size={15}/>
            </button>
            {locationOpen && (
              <section className="header-location-popover" id="header-delivery-location-popover" role="dialog" aria-label="انتخاب نشانی تحویل" dir="rtl">
                <header className="header-location-popover-head">
                  <span><MapPin size={17}/></span>
                  <div><strong>موقعیت تحویل سفارش</strong><small>نشانی مقصد را برای محاسبه فاصله و تحویل انتخاب کنید.</small></div>
                  <button type="button" aria-label="بستن انتخاب نشانی" onClick={() => setLocationOpen(false)}><X size={16}/></button>
                </header>
                {!authenticated ? (
                  <div className="header-location-empty">
                    <p>برای مشاهده نشانی‌های ذخیره‌شده، ابتدا وارد حساب مشتری شوید.</p>
                    <a href="/login?returnTo=%2Fcart" onClick={() => setLocationOpen(false)}>ورود به حساب مشتری <ArrowLeft size={14}/></a>
                  </div>
                ) : deliveryAddressesLoading ? (
                  <div className="header-location-loading">در حال دریافت نشانی‌ها...</div>
                ) : deliveryAddresses.length ? (
                  <div className="header-location-list">
                    {deliveryAddresses.map(address => (
                      <button
                        type="button"
                        className={'header-location-option' + (selectedDeliveryAddressId === address.id ? ' is-selected' : '')}
                        key={address.id}
                        onClick={() => { setSelectedDeliveryAddressId(address.id); setLocationOpen(false); }}
                      >
                        <span className="header-location-option-icon"><MapPin size={16}/></span>
                        <span className="header-location-option-copy">
                          <strong>{address.title}</strong>
                          <small>{[address.province, address.city].filter(Boolean).join('، ')} · {address.fullAddress}</small>
                        </span>
                        {address.isDefault && <small className="header-location-default">پیش‌فرض</small>}
                        {selectedDeliveryAddressId === address.id && <CheckCircle2 size={17} className="header-location-selected-icon"/>}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="header-location-empty">
                    <p>هنوز نشانی تحویل ثبت نکرده‌اید. برای محاسبه فاصله، یک نشانی همراه با نقطه نقشه ثبت کنید.</p>
                    <a href="/account?tab=addresses" onClick={() => setLocationOpen(false)}>ثبت نشانی جدید <ArrowLeft size={14}/></a>
                  </div>
                )}
                {authenticated && <a className="header-location-manage" href="/account?tab=addresses" onClick={() => setLocationOpen(false)}>مدیریت دفترچه نشانی‌ها <ArrowLeft size={14}/></a>}
              </section>
            )}
          </div>

          <form className="search-box" action="/products">
            <input type="search" name="q" placeholder="جستجوی کالا، برند یا فروشگاه ..." aria-label="جستجوی کالا، برند یا فروشگاه"/>
            <button type="submit" aria-label="جستجو"><Search size={21}/></button>
          </form>

          <div className="top-actions">
            <div className="account-popover-wrap" ref={accountMenuRef}>
              <button className="account-button" type="button" aria-expanded={accountOpen} aria-controls="header-account-popover" onClick={() => { setAccountOpen(value => !value); setCartOpen(false); setLocationOpen(false); }}>
                <CircleUserRound size={19}/><span>{accountSession ? 'حساب کاربری' : 'ورود / ثبت‌نام'}</span><ChevronDown size={13}/>
              </button>
              {accountOpen && <section className="header-account-popover" id="header-account-popover" dir="rtl" aria-label="منوی حساب کاربری">
                <div className="header-account-popover-head">
                  <span className="header-account-avatar"><CircleUserRound size={23}/></span>
                  <div><strong>{accountSession ? accountSession.customer.firstName + ' ' + accountSession.customer.lastName : accountLoading ? 'در حال بررسی حساب...' : 'به دهات خوش آمدید'}</strong>
                    <small>{accountSession?.customer.mobile || (accountSession ? 'حساب مشتری' : 'برای دسترسی به امکانات حساب وارد شوید')}</small></div>
                  <button type="button" onClick={() => setAccountOpen(false)} aria-label="بستن منوی حساب"><X size={16}/></button>
                </div>
                {accountSession ? <>
                  <div className="header-account-roles">
                    <span className="header-account-customer-role">مشتری دهات</span>
                    {activeRoles.filter(role => role !== 'dehaat_workspace').map(role => <span key={role}>{roleLabels[role] || role}</span>)}
                  </div>
                  <div className="header-account-wallet">
                    <div className="header-account-wallet-title"><span><Wallet size={15}/></span><small>اعتبار قابل استفاده مشتری</small></div>
                    {accountWallet ? <>
                      <strong>{formatWalletValue(accountWallet.creditAvailableMinor, accountWallet.currency?.decimals)} <small>{accountWallet.currency?.symbol || accountWallet.currencyCode}</small></strong>
                      <div><span>موجودی: {formatWalletValue(accountWallet.availableMinor, accountWallet.currency?.decimals)}</span><span>رزروشده: {formatWalletValue(accountWallet.reservedMinor, accountWallet.currency?.decimals)}</span></div>
                    </> : <p>کیف پول هنوز برای حساب شما فعال نشده است.</p>}
                  </div>
                  {(approvedOrganizations.length > 0 || hasBusinessWorkspace || hasServiceWorkspace) && <div className="header-account-workspaces">
                    <small>ورود به فضای کاری</small>
                    {hasBusinessWorkspace && businessOrganizations.map(organization => <a href={'/workspace/business?organizationCode=' + encodeURIComponent(organization.code)} key={'business-' + organization.id} onClick={() => setAccountOpen(false)}>
                      <span><Building2 size={17}/></span><span><b>{organization.name}</b><small>پنل کسب‌وکار؛ سفارش‌ها، فروش و انبارداری</small></span><ArrowLeft size={15}/>
                    </a>)}
                    {activeRoles.includes('producer') && producerOrganizations.map(organization => <a href={'/workspace/services?organizationCode=' + encodeURIComponent(organization.code) + '&providerCategory=producer'} key={'producer-' + organization.id} onClick={() => setAccountOpen(false)}>
                      <span><Wheat size={17}/></span><span><b>{organization.name}</b><small>پنل تولیدکننده؛ پروفایل تولید و عرضه</small></span><ArrowLeft size={15}/>
                    </a>)}
                    {hasBusinessWorkspace && businessOrganizations.length === 0 && <a href="/workspace" onClick={() => setAccountOpen(false)}>
                      <span><Building2 size={17}/></span><span><b>پنل کسب‌وکار</b><small>ورود به فضای کاری و بررسی دسترسی‌ها</small></span><ArrowLeft size={15}/>
                    </a>}
                    {hasServiceWorkspace && (!activeRoles.includes('producer') || producerOrganizations.length === 0) && <a href="/workspace/services" onClick={() => setAccountOpen(false)}>
                      <span><Truck size={17}/></span><span><b>{activeRoles.includes('producer') ? 'پنل تولیدکننده' : 'پنل سرویس‌دهندگان'}</b><small>خدمات، تولید، حمل‌ونقل و مأموریت‌ها</small></span><ArrowLeft size={15}/>
                    </a>}
                  </div>}
                  <div className="header-account-links">
                    <a href="/account" onClick={() => setAccountOpen(false)}><UserRound size={16}/> اطلاعات کاربری <ArrowLeft size={13}/></a>
                    <a href="/account?tab=addresses" onClick={() => setAccountOpen(false)}><MapPinned size={16}/> آدرس‌های من <ArrowLeft size={13}/></a>
                    <a href="/account?tab=orders" onClick={() => setAccountOpen(false)}><ClipboardList size={16}/> سفارشات من <ArrowLeft size={13}/></a>
                    <a href="/account?tab=activities" onClick={() => setAccountOpen(false)}><Activity size={16}/> فعالیت‌های من <ArrowLeft size={13}/></a>
                    <a href="/cart" onClick={() => setAccountOpen(false)}><ShoppingCart size={16}/> سبد خرید <ArrowLeft size={13}/></a>
                    <a href="/weekly-basket" onClick={() => setAccountOpen(false)}><ListChecks size={16}/> سبد هفتگی <ArrowLeft size={13}/></a>
                  </div>
                  {accountError && <p className="header-account-error" role="alert">{accountError}</p>}
                  {!hideAccountLogout && <button type="button" className="header-account-logout" onClick={() => void logout()} disabled={loggingOut}>
                    {loggingOut ? <span className="header-account-spinner"/> : <LogOut size={16}/>} خروج از حساب کاربری
                  </button>}
                </> : <>
                  <div className="header-account-guest"><p>{accountLoading ? 'وضعیت نشست کاربری در حال بررسی است.' : 'برای مشاهده سفارش‌ها و مدیریت حساب وارد دهات شوید.'}</p><a href="/login" onClick={() => setAccountOpen(false)}>ورود / ثبت‌نام <ArrowLeft size={14}/></a></div>
                </>}
              </section>}
            </div>
            {accountSession && <WebsiteNotifications key={accountSession.member.id} organizations={producerOrganizations} />}
            <div className="cart-popover-wrap" ref={cartMenuRef}>
              <button className="cart-button" type="button" aria-label="نمایش سبد خرید" aria-expanded={cartOpen} aria-controls="header-cart-popover" onClick={() => { setCartOpen(value => !value); setAccountOpen(false); setLocationOpen(false); }}>
                <ShoppingCart size={23}/><i>{formatCount(count)}</i>
              </button>
              {cartOpen && <section className="header-cart-popover" id="header-cart-popover" dir="rtl" aria-label="خلاصه سبد خرید">
                <div className="header-cart-popover-head"><div><strong>سبد خرید شما</strong><small>{formatCount(count)} واحد کالا</small></div><button type="button" onClick={() => setCartOpen(false)} aria-label="بستن سبد خرید"><X size={17}/></button></div>
                {!cartReady ? <div className="header-cart-empty">در حال دریافت سبد خرید...</div> : items.length === 0 ? <div className="header-cart-empty"><ShoppingCart size={28}/><strong>سبد خرید خالی است</strong><small>محصولات موردنیازتان را به سبد اضافه کنید.</small><a href="/products" onClick={() => setCartOpen(false)}>مشاهده محصولات <ArrowLeft size={14}/></a></div> : <>
                  <div className="header-cart-items">{items.slice(0, 4).map(item => <article className="header-cart-item" key={item.id}>
                    <a className="header-cart-item-main" href={'/products/' + encodeURIComponent(item.slug)} onClick={() => setCartOpen(false)}><Image src={item.imageUrl || '/images/hero-grocery.jpg'} alt={item.imageAlt || item.name} width={54} height={54} unoptimized/><span><b>{item.title || item.name}</b><small>{formatCount(item.quantity)} {item.unitName || 'واحد'}</small></span></a>
                    <div className="header-cart-item-actions"><button type="button" disabled={item.quantity <= 1} aria-label="کاهش تعداد" onClick={() => setQuantity(item.id, item.quantity - 1)}><Minus size={13}/></button><button type="button" aria-label="افزایش تعداد" onClick={() => setQuantity(item.id, item.quantity + 1)}><Plus size={13}/></button><button type="button" aria-label="حذف کالا" onClick={() => removeItem(item.id)}><Trash2 size={13}/></button></div>
                  </article>)}</div>
                  {items.length > 4 && <small className="header-cart-more">و {formatCount(items.length - 4)} قلم دیگر در سبد خرید</small>}
                  <div className="header-cart-totals"><div><span>تعداد کل</span><strong>{formatCount(count)} واحد</strong></div><div><span>مجموع مبلغ</span><strong>پس از استعلام قیمت</strong></div></div>
                  <div className="header-cart-actions"><a className="header-cart-view" href="/cart" onClick={() => setCartOpen(false)}>مشاهده سبد خرید</a><a className="header-cart-checkout" href="/cart#dehaat-cart-summary" onClick={() => setCartOpen(false)}>پرداخت نهایی <ArrowLeft size={15}/></a></div>
                </>}
                <div className="header-cart-weekly"><span><ListChecks size={15}/> سبد هفتگی <b>{formatCount(weekly.items.reduce((sum, item) => sum + item.quantity, 0))} واحد</b></span><a href="/weekly-basket" onClick={() => setCartOpen(false)}>مشاهده <ArrowLeft size={13}/></a></div>
                <small className="header-cart-disclaimer">مبلغ نهایی پس از استعلام قیمت و تأیید عرضه‌کننده مشخص می‌شود.</small>
              </section>}
            </div>
            <button className="mobile-menu-toggle" type="button" aria-label={mobileOpen ? 'بستن منو' : 'باز کردن منو'} onClick={() => setMobileOpen(v => !v)}>
              {mobileOpen ? <X size={23}/> : <Menu size={23}/>}
            </button>
          </div>
        </div>
      </div>

      <div className="nav-bar">
        <div className="container nav-inner">
          <nav className="desktop-nav" aria-label="دسته‌بندی‌های اصلی">
            {navItems.map(({title,icon:Icon,href,menu,accent}) => (
              <div className="nav-entry" key={title}>
                {menu ? (
                  <button className="nav-link" type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
                    <Icon size={16}/>{title}<ChevronDown size={14} className={menuOpen ? 'rotate' : ''}/>
                  </button>
                ) : (
                  <a className={'nav-link' + (accent ? ' nav-accent' : '')} href={href}><Icon size={16}/>{title}</a>
                )}
              </div>
            ))}
          </nav>
          {menuOpen && <div className="mega-menu" dir="rtl">
            <div className="mega-heading"><span className="mega-heading-icon"><Grid2X2 size={22}/></span><div><b>همه دسته‌بندی‌ها</b><small>برای مشاهده زیرمجموعه‌ها، یک دسته اصلی را انتخاب کنید</small></div><button type="button" onClick={() => setMenuOpen(false)} aria-label="بستن"><X size={18}/></button></div>
            <div className="mega-content">
              <section className="mega-panel mega-panel-root" aria-label="دسته‌های اصلی">
                <div className="mega-panel-title"><b>دسته‌های اصلی</b><small>{rootMenuCategories.length} گروه</small></div>
                {menuCategoriesLoading ? (
                  <div className="mega-state" role="status">در حال دریافت دسته‌بندی‌ها...</div>
                ) : menuCategoriesError ? (
                  <div className="mega-state" role="alert">{menuCategoriesError}<button type="button" onClick={retryMenuCategories}>تلاش مجدد</button></div>
                ) : rootMenuCategories.length ? (
                  <div className="mega-category-list">
                    {rootMenuCategories.map(category => {
                      const image = category.thumbnailUrl || category.imageUrl;
                      return <button
                        type="button"
                        className={'mega-category-option' + (activeMenuCategoryId === category._id ? ' is-active' : '')}
                        key={category._id}
                        aria-pressed={activeMenuCategoryId === category._id}
                        onClick={() => setActiveMenuCategoryId(category._id)}
                      >
                        <span className="mega-category-image">{image ? <Image src={image} alt="" width={38} height={38} unoptimized/> : <Package size={19}/>}</span>
                        <span className="mega-category-copy"><b>{category.name}</b>{category.shortDescription && <small>{category.shortDescription}</small>}</span>
                        <ArrowLeft size={15} className="mega-category-arrow"/>
                      </button>;
                    })}
                  </div>
                ) : (
                  <div className="mega-state">دسته‌بندی فعالی برای نمایش وجود ندارد.</div>
                )}
              </section>
              <section className="mega-panel mega-panel-children" aria-label="زیر دسته‌ها">
                <div className="mega-panel-title"><b>{selectedMenuCategory ? 'زیرمجموعه‌های ' + selectedMenuCategory.name : 'زیر دسته‌ها'}</b><small>لایه دوم</small></div>
                {!selectedMenuCategory ? (
                  <div className="mega-state">برای باز شدن لایه دوم، یک دسته را از ستون سمت راست انتخاب کنید.</div>
                ) : childMenuCategories.length ? (
                  <div className="mega-subcategory-list">
                    {childMenuCategories.map(category => {
                      const image = category.thumbnailUrl || category.imageUrl;
                      return <a href={menuCategoryHref(category)} className="mega-subcategory-item" key={category._id} onClick={close}>
                        <span className="mega-category-image">{image ? <Image src={image} alt="" width={38} height={38} unoptimized/> : <Package size={19}/>}</span>
                        <span className="mega-category-copy"><b>{category.name}</b>{category.shortDescription && <small>{category.shortDescription}</small>}</span>
                        <ArrowLeft size={15} className="mega-category-arrow"/>
                      </a>;
                    })}
                  </div>
                ) : (
                  <div className="mega-state">برای این دسته، زیرمجموعه فعالی ثبت نشده است.</div>
                )}
              </section>
            </div>
            <a className="mega-bottom" href="/products" onClick={close}>مشاهده همه گروه‌ها <ArrowLeft size={15}/></a>
          </div>}
          <button className="mobile-categories" type="button" onClick={() => setMobileOpen(v => !v)}><Grid2X2 size={17}/> دسته‌بندی کالاها <ChevronDown size={15}/></button>
        </div>
      </div>

      {mobileOpen && <div className="mobile-nav" dir="rtl">
        <div className="mobile-category-layout">
          <section className="mobile-category-panel" aria-label="دسته‌های اصلی">
            <strong>دسته‌های اصلی</strong>
            {menuCategoriesLoading ? <p>در حال دریافت دسته‌بندی‌ها...</p> : menuCategoriesError ? <p role="alert">{menuCategoriesError} <button type="button" onClick={retryMenuCategories}>تلاش مجدد</button></p> : rootMenuCategories.map(category => {
              const image = category.thumbnailUrl || category.imageUrl;
              return <button type="button" className={'mobile-category-option' + (activeMenuCategoryId === category._id ? ' is-active' : '')} key={category._id} aria-pressed={activeMenuCategoryId === category._id} onClick={() => setActiveMenuCategoryId(category._id)}>
                <span className="mobile-category-image">{image ? <Image src={image} alt="" width={28} height={28} unoptimized/> : <Package size={15}/>}</span>
                <span>{category.name}</span><ChevronDown size={13}/>
              </button>;
            })}
            {!menuCategoriesLoading && !menuCategoriesError && rootMenuCategories.length === 0 && <p>دسته‌بندی فعالی برای نمایش وجود ندارد.</p>}
          </section>
          <section className="mobile-category-panel" aria-label="زیر دسته‌ها">
            <strong>{selectedMenuCategory?.name || 'زیر دسته‌ها'}</strong>
            {!selectedMenuCategory ? <p>برای مشاهده زیرمجموعه‌ها، یک دسته اصلی را انتخاب کنید.</p> : childMenuCategories.length ? childMenuCategories.map(category => {
              const image = category.thumbnailUrl || category.imageUrl;
              return <a href={menuCategoryHref(category)} className="mobile-subcategory-item" key={category._id} onClick={close}>
                <span className="mobile-category-image">{image ? <Image src={image} alt="" width={28} height={28} unoptimized/> : <Package size={15}/>}</span>
                <span>{category.name}</span><ArrowLeft size={13}/>
              </a>;
            }) : <p>برای این دسته، زیرمجموعه فعالی ثبت نشده است.</p>}
          </section>
        </div>
        <a href="/services" onClick={close}><Truck size={18}/>مشاهده خدمات دهات<ArrowLeft size={15}/></a>
        <a href="/account" onClick={close}><Store size={18}/>ورود کسب‌وکارها و سرویس‌دهندگان<ArrowLeft size={15}/></a>
      </div>}
      {menuOpen && <button className="menu-scrim" aria-label="بستن منوی دسته‌بندی" onClick={() => setMenuOpen(false)}/>}

    </header>
      {mobileSearchOpen && <form className="mobile-search-panel" action="/products" dir="rtl">
        <Search size={19}/>
        <input autoFocus type="search" name="q" placeholder="نام محصول، برند یا فروشگاه را جستجو کنید..." aria-label="جستجوی محصولات"/>
        <button type="submit">جستجو</button>
        <button type="button" className="mobile-search-close" onClick={() => setMobileSearchOpen(false)} aria-label="بستن جستجو"><X size={17}/></button>
      </form>}

      <nav className="mobile-bottom-nav" aria-label="منوی اصلی موبایل" dir="rtl">
        <a href="/" className={pathname === '/' ? 'active' : ''} aria-current={pathname === '/' ? 'page' : undefined}>
          <House size={21}/><span>خانه</span>
        </a>
        <button type="button" className={mobileSearchOpen ? 'active' : ''} onClick={() => setMobileSearchOpen(value => !value)} aria-expanded={mobileSearchOpen}>
          <Search size={21}/><span>جستجو</span>
        </button>
        <a href="/products" className={pathname.startsWith('/products') ? 'active' : ''} aria-current={pathname.startsWith('/products') ? 'page' : undefined}>
          <Grid2X2 size={21}/><span>دسته‌بندی</span>
        </a>
        <a href="/cart" className={pathname.startsWith('/cart') ? 'active' : ''} aria-current={pathname.startsWith('/cart') ? 'page' : undefined}>
          <span className="mobile-bottom-cart-icon"><ShoppingCart size={21}/>{count > 0 && <i>{formatCount(count)}</i>}</span><span>سبد خرید</span>
        </a>
        <a href={accountSession ? '/account' : '/login'} className={pathname.startsWith('/account') || pathname.startsWith('/login') ? 'active' : ''} aria-current={pathname.startsWith('/account') || pathname.startsWith('/login') ? 'page' : undefined}>
          <CircleUserRound size={21}/><span>پروفایل</span>
        </a>
      </nav>
    </>
  );
}
