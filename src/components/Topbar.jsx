import { LogOut, UserCircle2, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { roleLabel } from '../lib/format';

export default function Topbar() {
  const { user, logout, business } = useAuth();
  const { theme, toggleTheme } = useTheme();
  return (
    <header className="topbar">
      <div className="topbar-context">
        <span className="context-dot" />
        <span>{business?.name || business?.businessName || 'پنل مدیریت کسب‌وکار'}</span>
      </div>
      <div className="topbar-actions">
        <button className="icon-button theme-toggle" onClick={toggleTheme}
          title={theme === 'dark' ? 'فعال‌سازی تم روشن' : 'فعال‌سازی تم تیره'}
          aria-label={theme === 'dark' ? 'تم روشن' : 'تم تیره'}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="user-chip">
          <div className="user-avatar"><UserCircle2 size={20} /></div>
          <div><strong>{user?.name || user?.username || 'کاربر'}</strong><span>{user?.roleName || roleLabel(user?.role)}</span></div>
        </div>
        <button className="icon-button logout-button" onClick={logout} title="خروج از حساب" aria-label="خروج"><LogOut size={18} /></button>
      </div>
    </header>
  );
}
