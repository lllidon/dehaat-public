import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Users, Package, ReceiptText, Warehouse,
  BookOpen, UserRoundCog, Leaf, ChevronLeft, Settings, ShieldCheck, Truck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { roleLabel } from '../lib/format';

const dashboardPermissions = ['dashboard.read','invoices.read','customers.read','catalog.read','inventory.read','accounting.read','procurement.manage','users.manage','roles.manage','settings.manage'];
const groups = [
  {
    label: 'مدیریت کسب‌وکار',
    links: [
      { to: '/', label: 'نمای کلی', icon: LayoutDashboard, permissionAny: dashboardPermissions },
      { to: '/customers', label: 'مشتریان', icon: Users, permission: 'customers.read' },
      { to: '/products', label: 'کالا و خدمات', icon: Package, permission: 'catalog.read' },
      { to: '/producer-profile', label: 'پروفایل تولیدکننده', icon: Leaf, permission: 'producer.profile.read', coreProducer: true },
      { to: '/service-requests', label: 'درخواست خدمات', icon: Truck, permission: 'service.requests.create' },
      { to: '/invoices', label: 'فروش و فاکتورها', icon: ReceiptText, permissionAny: ['invoices.read', 'procurement.manage'] },
    ],
  },
  {
    label: 'عملیات',
    links: [
      { to: '/inventory', label: 'انبار و موجودی', icon: Warehouse, permission: 'inventory.read' },
      { to: '/accounting', label: 'حسابداری', icon: BookOpen, permission: 'accounting.read' },
    ],
  },
  {
    label: 'مدیریت دسترسی',
    links: [
      { to: '/users', label: 'کاربران', icon: UserRoundCog, permission: 'users.manage' },
      { to: '/roles', label: 'نقش‌ها و دسترسی‌ها', icon: ShieldCheck, permission: 'roles.manage' },
      { to: '/settings', label: 'تنظیمات کسب‌وکار', icon: Settings, permissionAny: ['settings.manage','users.manage'] },
    ],
  },
];

export default function Sidebar({ open, onNavigate }) {
  const { user, business, can } = useAuth();
  const businessName = business?.name || business?.businessName || 'کسب‌وکار من';
  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-mark"><Leaf size={22} /></div>
        <div><strong>دهات</strong><span>پنل یکپارچه خدمات</span></div>
      </div>
      <a href="/workspace" className="portal-home-link">بازگشت به فضای کاری دهات</a>
      <div className="business-switcher">
        <div className="business-avatar">{businessName.slice(0, 1)}</div>
        <div className="business-meta"><strong>{businessName}</strong><span>{user?.roleName || roleLabel(user?.role)}</span></div>
        <ChevronLeft size={16} className="muted-icon" />
      </div>
      <nav className="side-nav">
        {groups.map(group => {
          const links = group.links.filter(link =>
            (!link.permission || can(link.permission)) &&
            (!link.permissionAny || link.permissionAny.some(permission => can(permission))) &&
            (!link.coreProducer || (user?.authMethod === 'sso' && business?.organizationType === 'producer'))
          );
          if (!links.length) return null;
          return <div className="nav-group" key={group.label}>
            <div className="nav-label">{group.label}</div>
            {links.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'} onClick={onNavigate}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              </NavLink>
            ))}
          </div>;
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="online-dot" />
        <span>اتصال به سامانه</span>
        <span className="online-status">فعال</span>
      </div>
    </aside>
  );
}
