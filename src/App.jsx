import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppShell from './components/AppShell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CustomersPage from './pages/CustomersPage';
import ProductsPage from './pages/ProductsPage';
import ProducerProfilePage from './pages/ProducerProfilePage';
import ServiceRequestsPage from './pages/ServiceRequestsPage';
import InvoicesPage from './pages/InvoicesPage';
import InventoryPage from './pages/InventoryPage';
import AccountingPage from './pages/AccountingPage';
import UsersPage from './pages/UsersPage';
import RolesPage from './pages/RolesPage';
import SettingsPage from './pages/SettingsPage';
import NotFoundPage from './pages/NotFoundPage';

function Protected({ children, permission, anyPermission }) {
  const { user, loading, can } = useAuth();
  if (loading) return <div className="screen-loader"><span className="spinner" />در حال بررسی نشست...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (permission && !can(permission)) return <Navigate to="/forbidden" replace />;
  if (anyPermission?.length && !anyPermission.some(key => can(key))) return <Navigate to="/forbidden" replace />;
  return children;
}

function AccessDenied() {
  return <section className="panel-card access-denied">
    <strong>دسترسی مجاز نیست</strong>
    <p>نقش فعلی شما اجازه مشاهده این بخش را ندارد.</p>
  </section>;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/" element={<Protected><AppShell /></Protected>}>
        <Route index element={<Protected anyPermission={["dashboard.read","invoices.read","customers.read","catalog.read","inventory.read","accounting.read","procurement.manage","users.manage","roles.manage","settings.manage"]}><DashboardPage /></Protected>} />
        <Route path="customers" element={<Protected permission="customers.read"><CustomersPage /></Protected>} />
        <Route path="products" element={<Protected permission="catalog.read"><ProductsPage /></Protected>} />
        <Route path="producer-profile" element={<Protected permission="producer.profile.read"><ProducerProfilePage /></Protected>} />
        <Route path="service-requests" element={<Protected permission="service.requests.create"><ServiceRequestsPage /></Protected>} />
        <Route path="invoices" element={<Protected anyPermission={["invoices.read","procurement.manage"]}><InvoicesPage /></Protected>} />
        <Route path="inventory" element={<Protected permission="inventory.read"><InventoryPage /></Protected>} />
        <Route path="accounting" element={<Protected permission="accounting.read"><AccountingPage /></Protected>} />
        <Route path="users" element={<Protected permission="users.manage"><UsersPage /></Protected>} />
        <Route path="roles" element={<Protected permission="roles.manage"><RolesPage /></Protected>} />
        <Route path="settings" element={<Protected anyPermission={["settings.manage","users.manage"]}><SettingsPage /></Protected>} />
        <Route path="forbidden" element={<AccessDenied />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
