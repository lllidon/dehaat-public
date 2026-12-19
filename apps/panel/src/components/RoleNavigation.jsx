import { Boxes, ClipboardCheck, LayoutDashboard, Package, Truck, Wrench } from 'lucide-react';

export const roleMeta = {
  producer: { title: 'تولید و عرضه محصولات', subtitle: 'محصولات، قیمت‌ها و موجودی سازمان را مدیریت کنید.', icon: Package },
  driver: { title: 'مرکز لجستیک دهات', subtitle: 'سفارش‌های قابل حمل، پذیرش و مدیریت سفرهای راننده.', icon: Truck },
  inspector: { title: 'نظارت و بازرسی', subtitle: 'صلاحیت حرفه‌ای و مأموریت‌های بازرسی را مدیریت کنید.', icon: ClipboardCheck },
  warehouse: { title: 'انبارداری و سردخانه', subtitle: 'ظرفیت نگهداری و مأموریت‌های انبار را مدیریت کنید.', icon: Boxes },
  serviceProvider: { title: 'خدمات تخصصی', subtitle: 'خدمات قابل ارائه، قیمت‌گذاری و مأموریت‌های تخصصی را مدیریت کنید.', icon: Wrench },
};

const tabLabels = { producer: 'تولید و عرضه', driver: 'حمل‌ونقل', inspector: 'نظارت و بازرسی', warehouse: 'انبارداری', serviceProvider: 'خدمات تخصصی' };

export default function RoleNavigation({ roles, activeRole, onSelectRole }) {
  const keys = ['overview', ...Object.keys(roleMeta).filter(key => roles?.[key])];
  return <nav className="service-role-navigation" aria-label="حوزه‌های فعالیت">
    {keys.map(key => {
      const Icon = key === 'overview' ? LayoutDashboard : roleMeta[key].icon;
      return <button type="button" className={'service-role-tab' + (activeRole === key ? ' active' : '')} aria-current={activeRole === key ? 'page' : undefined} onClick={() => onSelectRole(key)} key={key}>
        <Icon size={19}/><span>{key === 'overview' ? 'نمای کلی' : tabLabels[key]}</span>
      </button>;
    })}
  </nav>;
}
