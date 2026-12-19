'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity, ArrowLeft, Building2, CheckCircle2, CircleUserRound, ClipboardCheck,
  LoaderCircle, LogOut, MapPinned, ShieldCheck, ShoppingBag, Truck, UserRound, WalletCards,
} from 'lucide-react';
import AccountUpgradeCard from './account-upgrade-card';
import CustomerProfileManager from './customer-profile-manager';
import CustomerOrdersPanel from './customer-orders-panel';
import CustomerActivitiesPanel from './customer-activities-panel';
import CustomerWalletPanel from './customer-wallet-panel';
import { coreRequest, type AccountUpgradeSnapshot } from '@/lib/core-api';
import { useStoreCart } from '@/components/store-cart-provider';
import { useWeeklyBasket } from '@/components/weekly-basket-provider';

type CustomerSession = {
  member: { id: string; name: string; email?: string | null; phone?: string };
  customer: {
    id: string; firstName: string; lastName: string; mobile: string;
    email?: string | null; status: string; createdAt?: string;
  };
};
type CustomerWallet = {
  id: string;
  currencyCode: string;
  status: string;
  availableMinor: number;
  reservedMinor: number;
  creditLimitMinor: number;
  totalMinor: number;
  creditAvailableMinor: number;
  currency?: { name: string; symbol: string; decimals: number; isBase: boolean } | null;
};
type AccountTab = 'profile' | 'addresses' | 'wallet' | 'orders' | 'activities';
const ACCOUNT_TABS: Array<{ id: AccountTab; label: string; description: string; icon: typeof UserRound }> = [
  { id: 'profile', label: 'اطلاعات کاربری', description: 'مشخصات و دسترسی‌های حساب', icon: UserRound },
  { id: 'addresses', label: 'آدرس‌های من', description: 'مدیریت نشانی‌های تحویل', icon: MapPinned },
  { id: 'wallet', label: 'کیف پول من', description: 'موجودی، شارژ و گردش حساب', icon: WalletCards },
  { id: 'orders', label: 'سفارشات من', description: 'پیگیری خریدها و پرداخت‌ها', icon: ShoppingBag },
  { id: 'activities', label: 'فعالیت‌های من', description: 'تاریخچه بازدید و تعاملات', icon: Activity },
];
const formatWalletAmount = (value: number, decimals = 0) => new Intl.NumberFormat('fa-IR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: Math.max(0, Math.min(6, decimals)),
}).format(value / Math.pow(10, Math.max(0, Math.min(6, decimals))));

export default function CustomerAccount() {
  const router = useRouter();
  const { resetSessionCart } = useStoreCart();
  const { resetSession: resetWeeklySession } = useWeeklyBasket();
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [upgrade, setUpgrade] = useState<AccountUpgradeSnapshot | null>(null);
  const [wallet, setWallet] = useState<CustomerWallet | null>(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AccountTab>('profile');
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  const loadUpgrade = useCallback(async () => {
    const data = await coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade');
    setUpgrade(data);
  }, []);

  useEffect(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    if (requestedTab && ACCOUNT_TABS.some(tab => tab.id === requestedTab)) {
      setActiveTab(requestedTab as AccountTab);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadAccount() {
      try {
        const profile = await coreRequest<CustomerSession>('/customer/auth/me');
        const [upgradeData, walletData] = await Promise.all([
          coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade').catch(() => null),
          coreRequest<{ items: CustomerWallet[] }>('/customer/wallet').catch(() => ({ items: [] })),
        ]);
        if (!alive) return;
        setSession(profile);
        setUpgrade(upgradeData);
        const walletItems = walletData.items || [];
        setWallet(walletItems.find(item => item.currencyCode === 'IRR') || null);
        setWalletLoading(false);
      } catch (reason) {
        if (alive) {
          setWalletLoading(false);
          setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات حساب انجام نشد.');
          router.replace('/login');
        }
      } finally {
        if (alive) setLoading(false);
      }
    }
    void loadAccount();
    return () => { alive = false; };
  }, [router]);

  const refreshWallet = useCallback(async () => {
    try {
      const result = await coreRequest<{items:CustomerWallet[]}>('/customer/wallet');
      setWallet((result.items || []).find(item => item.currencyCode === 'IRR') || null);
    } catch { setWallet(null); }
    finally { setWalletLoading(false); }
  }, []);

  useEffect(() => {
    if (!session) return;
    void refreshWallet();
    const refresh = () => { if(document.visibilityState === 'visible') void refreshWallet(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange',refresh); };
  }, [session, activeTab, refreshWallet]);

  const logout = async () => {
    setLoggingOut(true);
    try {
      await coreRequest('/customer/auth/logout', { method: 'POST', body: '{}' });
    } finally {
      resetSessionCart();
      resetWeeklySession();
      router.replace('/login');
    }
  };

  if (loading) {
    return <main className="customer-account-page"><div className="account-loading"><LoaderCircle className="spin" size={28}/> در حال دریافت اطلاعات حساب...</div></main>;
  }
  if (!session) {
    return <main className="customer-account-page"><div className="account-loading">{error || 'در حال انتقال به صفحه ورود...'}</div></main>;
  }

  const customer = session.customer;
  const activeRoles = upgrade?.activeRoles ?? [];
  const approvedOrganizations = upgrade?.organizations.filter(item => item.status === 'approved') ?? [];
  const hasBusinessAccess = (activeRoles.includes('producer') || activeRoles.includes('business_owner')) && approvedOrganizations.length > 0;
  const hasServiceAccess = activeRoles.includes('service_provider') || activeRoles.includes('driver');
  const inspectorApproved = upgrade?.requests.some(request =>
    request.status === 'approved' && request.requestedRoles.includes('inspector')
  ) ?? false;
  const inspectorAccessActive = activeRoles.includes('inspector');
  const activeTabConfig = ACCOUNT_TABS.find(tab => tab.id === activeTab) || ACCOUNT_TABS[0];

  return (
    <main className="customer-account-page">
      <header className="account-topbar">
        <Link href="/" className="auth-brand">
          <Image src="/images/dehaat-logo.png" alt="دهات" width={48} height={48}/>
          <span><b>دهات</b><small>حساب کاربری من</small></span>
        </Link>
        <div className="account-top-actions">
          <Link href="/" className="account-home-link">بازگشت به وب‌سایت <ArrowLeft size={15}/></Link>
          <button type="button" className="account-logout" onClick={logout} disabled={loggingOut}>
            {loggingOut ? <LoaderCircle className="spin" size={16}/> : <LogOut size={16}/>} خروج
          </button>
        </div>
      </header>

      <section className="account-container">
        <div className="account-welcome">
          <span className="account-welcome-icon"><CircleUserRound size={27}/></span>
          <div><small>حساب مرکزی دهات</small><h1>سلام، {customer.firstName} عزیز</h1><p>مدیریت اطلاعات، نشانی‌ها، سفارش‌ها و فعالیت‌های حساب شما.</p></div>
          <span className="account-status"><CheckCircle2 size={14}/> حساب فعال</span>
        </div>

        <div className="account-dashboard-layout">
          <aside className="account-side-menu" aria-label="منوی حساب مشتری">
            <section className="account-credit-card">
              <div className="account-credit-heading"><span><WalletCards size={16}/></span><small>اعتبار مشتری</small></div>
              {walletLoading ? <div className="account-credit-loading"><LoaderCircle className="spin" size={15}/> در حال دریافت اعتبار...</div> : wallet ? <>
                <strong>{formatWalletAmount(wallet.availableMinor, wallet.currency?.decimals)} <small>{wallet.currency?.symbol || wallet.currencyCode}</small></strong>
                <div className="account-credit-details"><span>موجودی: {formatWalletAmount(wallet.availableMinor, wallet.currency?.decimals)}</span><span>رزروشده: {formatWalletAmount(wallet.reservedMinor, wallet.currency?.decimals)}</span></div>
              </> : <div className="account-credit-unavailable">کیف پول هنوز برای حساب شما فعال نشده است.</div>}
              {wallet && <small className="account-credit-caption">موجودی قابل استفاده</small>}
            </section>
            <nav className="account-side-nav">
              <small className="account-side-nav-label">مدیریت حساب</small>
              {ACCOUNT_TABS.map(tab => {
                const Icon = tab.icon;
                return <button type="button" key={tab.id} className={'account-side-nav-item' + (activeTab === tab.id ? ' active' : '')} onClick={() => setActiveTab(tab.id)}>
                  <span><Icon size={17}/></span><div><b>{tab.label}</b><small>{tab.description}</small></div><ArrowLeft size={14} className="account-side-nav-arrow"/>
                </button>;
              })}
            </nav>
          </aside>

          <div className="account-main-panel">
            <header className="account-tab-heading">
              <small>حساب مشتری دهات</small><h2>{activeTabConfig.label}</h2><p>{activeTabConfig.description}</p>
            </header>
            {activeTab === 'profile' && <>
              <CustomerProfileManager section="profile" onProfileUpdated={updated => setSession(current => current ? ({
                ...current,
                member: { ...current.member, name: updated.firstName + ' ' + updated.lastName, email: updated.email },
                customer: { ...current.customer, ...updated },
              }) : current)}/>
              {(hasBusinessAccess || hasServiceAccess || inspectorApproved) && (
                <section className="account-services">
                  <header>
                    <div><small>دسترسی‌های تأییدشده</small><h2>خدمات فعال حساب شما</h2><p>برای ورود، بخش موردنظر را مستقیماً انتخاب کنید.</p></div>
                    <ShieldCheck size={22}/>
                  </header>
                  <div className="account-service-grid">
                    {hasBusinessAccess && approvedOrganizations.map(organization => (
                      <Link className="account-service-link" key={organization.id} href={'/workspace/business?organizationCode=' + encodeURIComponent(organization.code)}>
                        <span><Building2 size={21}/></span>
                        <div><small>مدیریت کسب‌وکار و تولید</small><b>{organization.name}</b><em>ورود به کالا، سفارش‌ها و انبار</em></div>
                        <ArrowLeft size={17}/>
                      </Link>
                    ))}
                    {hasServiceAccess && (
                      <Link className="account-service-link" href="/workspace/services">
                        <span><Truck size={21}/></span>
                        <div><small>خدمات و لجستیک</small><b>پنل ارائه خدمات و حمل‌ونقل</b><em>پروفایل، خدمات و مأموریت‌ها</em></div>
                        <ArrowLeft size={17}/>
                      </Link>
                    )}
                    {inspectorApproved && !inspectorAccessActive && (
                      <div className="account-service-pending">
                        <span><ClipboardCheck size={21}/></span>
                        <div><small>درخواست نظارت و بازرسی تأیید شده</small><b>در انتظار تعیین محدوده دسترسی</b><em>پس از تعیین محدوده جغرافیایی توسط مدیریت، مجوز بازرسی فعال خواهد شد.</em></div>
                      </div>
                    )}
                    {inspectorAccessActive && (
                      <div className="account-service-pending active">
                        <span><ClipboardCheck size={21}/></span>
                        <div><small>مجوز نظارت و بازرسی</small><b>دسترسی تأیید و فعال شده است</b><em>مسیر اختصاصی پنل بازرسی پس از استقرار ماژول مربوطه به حساب اضافه می‌شود.</em></div>
                      </div>
                    )}
                  </div>
                </section>
              )}
              <AccountUpgradeCard snapshot={upgrade} onUpdated={loadUpgrade}/>
            </>}
            {activeTab === 'addresses' && <CustomerProfileManager section="addresses"/>}
            {activeTab === 'wallet' && <CustomerWalletPanel onBalanceChanged={refreshWallet}/>}
            {activeTab === 'orders' && <CustomerOrdersPanel onBalanceChanged={refreshWallet}/>}
            {activeTab === 'activities' && <CustomerActivitiesPanel/>}
          </div>
        </div>

        <div className="account-security-note"><ShieldCheck size={16}/> هویت و مجوزهای شما در هسته مرکزی دهات مدیریت می‌شوند.</div>
      </section>
      <footer className="account-footer">© دهات · حساب کاربری مشتریان</footer>
    </main>
  );
}
