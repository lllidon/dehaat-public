'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building2, LoaderCircle, LogOut, ShieldCheck, Truck, Wheat } from 'lucide-react';
import { coreRequest, type AccountUpgradeSnapshot } from '@/lib/core-api';

const roleLabels: Record<string, string> = {
  producer: 'تولیدکننده',
  business_owner: 'مالک کسب‌وکار',
  service_provider: 'ارائه‌دهنده خدمات',
  driver: 'راننده',
  inspector: 'ناظر و بازرس',
};

export default function WorkspaceHub() {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<AccountUpgradeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    coreRequest<AccountUpgradeSnapshot>('/customer/account-upgrade').then(data => {
      if (!active) return;
      if (!data.workspaceAccess) {
        router.replace('/account');
        return;
      }
      setSnapshot(data);
    }).catch(reason => {
      if (active) {
        setError(reason instanceof Error ? reason.message : 'دریافت دسترسی فضای کاری انجام نشد.');
        router.replace('/login');
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  if (loading || !snapshot) {
    return <main className="workspace-hub"><div className="account-loading"><LoaderCircle className="spin" size={26}/> در حال بررسی مجوزهای پنل دهات...</div>{error && <p>{error}</p>}</main>;
  }

  const approvedOrganizations = snapshot.organizations.filter(item => item.status === 'approved');
  const producerOrganizations = approvedOrganizations.filter(item => item.type === 'producer');
  const businessOrganizations = approvedOrganizations.filter(item => item.type !== 'producer');
  const roles = [...new Set(snapshot.activeRoles.filter(role => role !== 'dehaat_workspace'))];
  const serviceRoles = ['producer', 'service_provider', 'driver', 'inspector'];
  const hasServiceAccess = roles.some(role => serviceRoles.includes(role));
  const hasBusinessAccess = roles.includes('business_owner');
  const inspectorNeedsScope = snapshot.requests.some(request => request.status === 'approved' && request.requestedRoles.includes('inspector') && !roles.includes('inspector'));

  return (
    <main className="workspace-hub">
      <header className="workspace-hub-header">
        <Link href="/" className="auth-brand">
          <Image src="/images/dehaat-logo.png" alt="دهات" width={48} height={48}/>
          <span><b>دهات</b><small>فضای کاری یکپارچه</small></span>
        </Link>
        <Link href="/account" className="account-home-link">حساب کاربری <ArrowLeft size={15}/></Link>
      </header>

      <section className="workspace-hub-content">
        <div className="workspace-hub-welcome">
          <span className="workspace-hub-mark"><ShieldCheck size={28}/></span>
          <div><small>DEHAAT WORKSPACE</small><h1>پنل دهات</h1><p>امکانات حرفه‌ای شما بر اساس مجوزهای تأییدشده فعال شده‌اند.</p></div>
        </div>

        <div className="workspace-role-tags">{roles.map(role => <span key={role}>{roleLabels[role] || role}</span>)}</div>

        <div className="workspace-module-grid">
          {hasBusinessAccess && businessOrganizations.map(organization => (
            <a className="workspace-module-card" key={organization.id} href={'/workspace/business?organizationCode=' + encodeURIComponent(organization.code)}>
              <span><Building2 size={25}/></span>
              <div><small>کسب‌وکار و تولید</small><b>مدیریت کالا، سفارش و انبار</b><p>{organization.name}</p></div>
              <ArrowLeft size={18}/>
            </a>
          ))}
          {hasServiceAccess && roles.includes('producer') && producerOrganizations.length > 0
            ? producerOrganizations.map(organization => (
              <a className="workspace-module-card" key={'producer-' + organization.id} href={'/workspace/services?organizationCode=' + encodeURIComponent(organization.code) + '&providerCategory=producer'}>
                <span><Wheat size={25}/></span>
                <div><small>فضای کاری تولیدکننده</small><b>مدیریت پروفایل تولید و عرضه</b><p>{organization.name}</p></div>
                <ArrowLeft size={18}/>
              </a>
            ))
            : hasServiceAccess && (
              <a className="workspace-module-card" href="/workspace/services">
                <span><Truck size={25}/></span>
                <div><small>خدمات و لجستیک</small><b>مدیریت خدمات و مأموریت‌ها</b><p>پروفایل ارائه‌دهنده، خدمات و درخواست‌های تخصیص‌یافته</p></div>
                <ArrowLeft size={18}/>
              </a>
            )}
          {inspectorNeedsScope && (
            <div className="workspace-module-card workspace-module-static">
              <span><ShieldCheck size={25}/></span>
              <div><small>درخواست نظارت تأیید شده</small><b>تکمیل محدوده بازرسی</b><p>برای فعال‌شدن دسترسی بازرسی، مدیریت باید محدوده جغرافیایی شما را در هسته دهات تعیین کند.</p></div>
            </div>
          )}

        </div>

        <p className="workspace-hub-security"><ShieldCheck size={15}/> تمام بخش‌ها در همین وب‌سایت دهات و با نشست یکپارچه باز می‌شوند؛ مجوز هر عملیات در API مالک کنترل می‌شود.</p>
      </section>
    </main>
  );
}
