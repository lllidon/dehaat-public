import { useState } from 'react';
import { ArrowLeft, ArrowUpRight, BadgeCheck, Boxes, ClipboardCheck, ClipboardList, Package, RefreshCw, ShieldCheck, Truck, Wrench } from 'lucide-react';

const roleMeta = {
  producer: { title: 'تولید و عرضه محصولات', subtitle: 'محصولات، قیمت‌ها و موجودی کسب‌وکار خود را مدیریت کنید.', icon: Package },
  driver: { title: 'پنل راننده', subtitle: 'پیشنهادهای حمل، سفارش‌های جاری و وضعیت تحویل را پیگیری کنید.', icon: Truck },
  inspector: { title: 'پنل نظارت و بازرسی', subtitle: 'مأموریت‌های بازرسی و گزارش‌های میدانی را مدیریت کنید.', icon: ClipboardCheck },
  warehouse: { title: 'پنل انبارداری و سردخانه', subtitle: 'مأموریت‌های نگهداری، آماده‌سازی و تحویل کالا را پیگیری کنید.', icon: Boxes },
  serviceProvider: { title: 'خدمات تخصصی', subtitle: 'خدمات قابل ارائه، قیمت‌گذاری و مأموریت‌های تخصصی را مدیریت کنید.', icon: Wrench },
};

const statusLabels = {
  offered: 'پیشنهاد جدید',
  accepted: 'پذیرفته‌شده',
  quoted: 'قیمت ارسال‌شده',
  in_progress: 'در حال انجام',
  completed: 'تکمیل‌شده',
  declined: 'ردشده',
  cancelled: 'لغوشده',
};

export default function RoleDashboard({
  roles, profiles, assignments, listings, producerOrganizations, activeRole,
  onSelectRole, onOpenProfile, onRefresh, onLogout, onRespond, onSubmitQuote, onUpdateJob, busy,
}) {
  const availableRoles = Object.keys(roleMeta).filter(key => roles?.[key]);
  const selectedRole = availableRoles.includes(activeRole) ? activeRole : availableRoles[0];
  const selectedMeta = roleMeta[selectedRole] ?? roleMeta.serviceProvider;
  const Icon = selectedMeta.icon;
  const profileCategory = selectedRole === 'driver' ? 'transport' : selectedRole === 'inspector' ? 'inspector' : selectedRole === 'warehouse' ? 'warehouse' : null;
  const roleProfiles = profileCategory
    ? profiles.filter(profile => profile.providerCategory === profileCategory)
    : selectedRole === 'serviceProvider'
      ? profiles.filter(profile => !['producer', 'transport', 'inspector', 'warehouse'].includes(profile.providerCategory))
      : [];
  const profileIds = new Set(roleProfiles.map(profile => String(profile._id)));
  const roleAssignments = assignments.filter(item => profileIds.has(String(item.providerProfileId?._id ?? item.providerProfileId)));
  const offeredCount = roleAssignments.filter(item => item.status === 'offered').length;
  const activeCount = roleAssignments.filter(item => ['accepted', 'quoted', 'in_progress'].includes(item.status)).length;
  const completedCount = roleAssignments.filter(item => item.status === 'completed').length;
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const portalBase = import.meta.env.VITE_PORTAL_URL || (window.location.port === '5035' ? 'http://localhost:3000' : window.location.origin);

  function businessWorkspaceUrl(organization) {
    const target = new URL('/workspace/business', portalBase);
    target.searchParams.set('organizationCode', String(organization.code ?? '').toLowerCase());
    return target.toString();
  }

  function renderAssignments(title, description) {
    return (
      <section className="panel role-tasks">
        <div className="section-title">
          <div><h2>{title}</h2><p>{description}</p></div>
          {roleProfiles.length > 0 && <button className="secondary small" onClick={onOpenProfile}>ویرایش پرونده</button>}
          <ClipboardList size={20}/>
        </div>
        <div className="role-task-stats">
          <div><strong>{offeredCount}</strong><span>پیشنهاد جدید</span></div>
          <div><strong>{activeCount}</strong><span>در جریان</span></div>
          <div><strong>{completedCount}</strong><span>تکمیل‌شده</span></div>
        </div>
        {roleProfiles.length === 0 && (
          <div className="role-empty">
            <ShieldCheck size={26}/>
            <strong>پرونده تخصصی شما هنوز در پنل ثبت نشده است.</strong>
            <p>برای دریافت مأموریت، اطلاعات صلاحیت و محدوده فعالیت را تکمیل کنید تا پس از تأیید، درخواست‌های مرتبط به شما تخصیص داده شوند.</p>
            <button className="primary" onClick={onOpenProfile}>تکمیل پرونده {selectedRole === 'driver' ? 'راننده' : selectedRole === 'inspector' ? 'بازرس' : 'انباردار'}</button>
          </div>
        )}
        {roleProfiles.length > 0 && roleAssignments.length === 0 && (
          <p className="empty">در حال حاضر مأموریت فعالی برای این پروفایل ثبت نشده است.</p>
        )}
        <div className="assignment-list">
          {roleAssignments.map(item => (
            <article className="assignment" key={item._id}>
              <div>
                <strong>{item.requestId?.title || (selectedRole === 'driver' ? 'درخواست حمل' : selectedRole === 'warehouse' ? 'درخواست انبارداری' : selectedRole === 'inspector' ? 'مأموریت بازرسی' : 'درخواست خدمت')}</strong>
                <small>{item.requestId?.serviceCode || '—'} · {item.requestId?.location?.label || 'موقعیت مشخص نشده'}</small>
                <span className={'status ' + item.status}>{statusLabels[item.status] || item.status}</span>
                {item.requestId?.scheduledFrom && <small>زمان برنامه‌ریزی‌شده: {new Date(item.requestId.scheduledFrom).toLocaleString('fa-IR')}</small>}
              </div>
              <div className="assignment-actions">
                {item.status === 'offered' && <>
                  <button className="primary small" disabled={busy} onClick={() => onRespond(item._id, 'accept')}>پذیرش مأموریت</button>
                  <button className="secondary small" disabled={busy} onClick={() => onRespond(item._id, 'decline')}>رد پیشنهاد</button>
                </>}
                {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') === String(item._id) &&
                  <button className="primary small" disabled={busy} onClick={() => onUpdateJob(item._id, 'in_progress')}>شروع عملیات</button>}
                {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') !== String(item._id) &&
                  <div className="quote-editor">
                    <input type="number" min="1" placeholder="مبلغ پیشنهادی" value={quoteDrafts[item._id]?.amountMinor || ''} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], amountMinor: event.target.value } }))}/>
                    <input maxLength="3" placeholder="IRR" value={quoteDrafts[item._id]?.currencyCode || 'IRR'} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], currencyCode: event.target.value.toUpperCase() } }))}/>
                    <input placeholder="واحد (اختیاری)" value={quoteDrafts[item._id]?.unitCode || ''} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], unitCode: event.target.value } }))}/>
                    <button className="primary small" disabled={busy} onClick={() => onSubmitQuote(item._id, quoteDrafts[item._id] || {})}>ارسال پیشنهاد قیمت</button>
                  </div>}
                {item.status === 'quoted' && <span className="quote-summary">پیشنهاد: {Number(item.quotedAmountMinor ?? 0).toLocaleString('fa-IR')} {item.quoteCurrencyCode || 'IRR'}</span>}
                {item.status === 'in_progress' &&
                  <button className="primary small" disabled={busy} onClick={() => onUpdateJob(item._id, 'completed')}>ثبت اتمام عملیات</button>}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <main className="workspace">
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><ShieldCheck size={20}/></span><div><strong>دهات</strong><small>فضای کاری اختصاصی شما</small></div></div>
        <div className="top-actions">
          <a className="portal-home" href="/workspace">بازگشت به پنل دهات</a>
          <button className="ghost" onClick={onRefresh} title="بروزرسانی"><RefreshCw size={17}/></button>
          <button className="ghost" onClick={onLogout} title="خروج">خروج</button>
        </div>
      </header>

      <section className="welcome role-welcome">
        <div><span className="eyebrow">DEHAAT WORKSPACE</span><h1>{selectedMeta.title}</h1><p>{selectedMeta.subtitle}</p></div>
        <div className="welcome-mark"><Icon size={42}/></div>
      </section>

      {availableRoles.length > 1 && (
        <nav className="role-switcher" aria-label="محیط‌های کاری مجاز">
          {availableRoles.map(key => {
            const Meta = roleMeta[key];
            const RoleIcon = Meta.icon;
            return <button key={key} className={'role-switch-card ' + (key === selectedRole ? 'active' : '')} onClick={() => onSelectRole(key)}>
              <RoleIcon size={22}/><span><strong>{Meta.title}</strong><small>{Meta.subtitle}</small></span><ArrowLeft size={16}/>
            </button>;
          })}
        </nav>
      )}

      {selectedRole === 'producer' && (
        <section className="producer-organizations">
          {producerOrganizations.length === 0 && (
            <div className="panel role-empty">
              <Package size={28}/>
              <strong>فضای تولیدکنندگی فعال است؛ اطلاعات دسته‌بندی هنوز دریافت نشده است.</strong>
              <p>برای نمایش محصولات مجاز، باید پروفایل تولیدکننده و دسته‌بندی‌های تأییدشده سازمان در هسته مرکزی ثبت و تأیید شده باشد.</p>
              <a className="secondary" href="/account">مشاهده وضعیت مجوزها <ArrowUpRight size={16}/></a>
            </div>
          )}
          {producerOrganizations.map(({ organization, authorization, error }) => {
            const approved = authorization?.approved === true && (authorization.productCategoryCodes ?? []).length > 0;
            const profileStatus = authorization?.profileStatus ?? 'missing';
            const statusLabel = approved ? 'مجوز تولید فعال'
              : error ? 'خطا در بررسی مجوز'
                : profileStatus === 'missing' ? 'پرونده تخصصی ثبت نشده'
                  : profileStatus === 'draft' ? 'پیش‌نویس پرونده'
                    : profileStatus === 'pending_review' ? 'در انتظار تأیید مدیریت'
                      : profileStatus === 'rejected' ? 'نیازمند اصلاح'
                        : profileStatus === 'suspended' ? 'مجوز تعلیق شده'
                          : profileStatus === 'approved' ? 'دسته‌بندی مجاز ثبت نشده'
                            : 'مجوز تولیدکنندگی پیدا نشد';
            const statusDescription = error || (profileStatus === 'missing'
              ? 'برای این سازمان هنوز پرونده تخصصی تولیدکننده ثبت نشده است.'
              : profileStatus === 'draft' ? 'پرونده تولیدکننده ذخیره شده اما هنوز برای بررسی ارسال نشده است.'
                : profileStatus === 'pending_review' ? 'پرونده ارسال شده و در انتظار بررسی مدیریت است.'
                  : profileStatus === 'rejected' ? 'پرونده تولیدکننده نیازمند اصلاح و ارسال مجدد است.'
                    : profileStatus === 'suspended' ? 'مجوز پروفایل تولیدکننده تعلیق شده است.'
                      : profileStatus === 'approved' ? 'پرونده تأیید شده است، اما دسته‌بندی قابل عرضه‌ای در آن ثبت نشده است.'
                        : 'وضعیت پرونده تولیدکننده از هسته مرکزی دریافت نشد.');
            return <article className="panel producer-org-card" key={organization.id}>
              <div className="producer-org-heading">
                <div className="producer-org-icon"><Package size={25}/></div>
                <div><strong>{organization.name}</strong><small>کد کسب‌وکار: {organization.code || '—'}</small></div>
                <span className={'status ' + (approved ? 'approved' : error ? 'rejected' : 'pending_review')}>{statusLabel}</span>
              </div>
              <div className="approved-categories">
                <strong>دسته‌بندی‌های مجاز برای عرضه</strong>
                {approved
                  ? <div className="category-chips">{(authorization.productCategories?.length ? authorization.productCategories : authorization.productCategoryCodes.map(code => ({ code, name: code }))).map(category => <span key={category.code}>{category.name}</span>)}</div>
                  : <p>{statusDescription}</p>}
              </div>
              <div className="producer-actions">
                <a className={approved ? 'primary' : 'secondary disabled-link'} href={approved ? businessWorkspaceUrl(organization) : undefined} aria-disabled={!approved} onClick={event => { if (!approved) event.preventDefault(); }}>
                  ورود به مدیریت محصولات، قیمت و موجودی <ArrowUpRight size={17}/>
                </a>
              </div>
            </article>;
          })}
          <div className="producer-workflow-note">
            <BadgeCheck size={18}/>
            <span>ثبت محصول فقط در دسته‌بندی‌های تأییدشده انجام می‌شود. قیمت‌گذاری، موجودی و گردش انبار در فضای کاری همان کسب‌وکار مدیریت خواهد شد.</span>
          </div>
        </section>
      )}

      {selectedRole === 'driver' && renderAssignments('سفارش‌های حمل و مأموریت‌های جاری', 'پیشنهادهای حمل، سفارش‌های پذیرفته‌شده و عملیات تحویل')}
      {selectedRole === 'inspector' && renderAssignments('مأموریت‌های نظارت و بازرسی', 'بازرسی‌های تخصیص‌یافته و وضعیت انجام گزارش‌ها')}
      {selectedRole === 'warehouse' && renderAssignments('مأموریت‌های انبارداری و سردخانه', 'درخواست‌های نگهداری، آماده‌سازی و تحویل کالا')}
      {selectedRole === 'serviceProvider' && (
        <section className="panel service-entry">
          <div className="service-entry-icon"><Wrench size={28}/></div>
          <div><h2>مدیریت خدمات تخصصی</h2><p>{listings.length} خدمت فعال · {assignments.length} مأموریت ثبت‌شده</p></div>
          <button className="primary" onClick={onOpenProfile}>ورود به مدیریت خدمات <ArrowLeft size={17}/></button>
        </section>
      )}

      <footer>سامانه خدمات دهات · نمایش بخش‌ها بر اساس مجوزهای فعال حساب مرکزی</footer>
    </main>
  );
}
