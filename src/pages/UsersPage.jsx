import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Shield, UserRoundCog, Pencil, UserX } from 'lucide-react';
import { api } from '../lib/api';
import { getId } from '../lib/format';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import FormField from '../components/FormField';
import { ErrorBanner, SuccessBanner } from '../components/Feedback';
import { useAuth } from '../context/AuthContext';

const emptyForm = { username:'', name:'', password:'', role:'', phone:'', email:'', warehouseIds:[], isActive:true };

export default function UsersPage() {
  const { can } = useAuth();
  const [rows,setRows] = useState([]);
  const [roles,setRoles] = useState([]);
  const [warehouses,setWarehouses] = useState([]);
  const [loading,setLoading] = useState(true);
  const [search,setSearch] = useState('');
  const [modal,setModal] = useState(false);
  const [editing,setEditing] = useState(null);
  const [form,setForm] = useState(emptyForm);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [usersResult, rolesResult, warehouseResult] = await Promise.all([
        api.get(`/users?limit=100&search=${encodeURIComponent(search)}`),
        api.get('/roles'),
        can('warehouses.read') ? api.get('/warehouses') : Promise.resolve([]),
      ]);
      setRows(usersResult.items || []);
      setRoles((rolesResult.items || []).filter(role => role.isActive !== false));
      setWarehouses(warehouseResult || []);
      setError('');
    } catch (err) {
      setError(err.message || 'دریافت اطلاعات کاربران ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [search,can]);

  useEffect(() => { load(); }, [load]);

  const roleOptions = useMemo(() => roles
    .filter(role => role.code !== 'owner')
    .map(role => ({ value:role.code, label:role.name || role.code })), [roles]);

  function update(key,value) { setForm(current => ({ ...current, [key]:value })); }

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, role:roleOptions[0]?.value || '' });
    setError('');
    setModal(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      ...emptyForm,
      name:row.name || '',
      role:row.role || '',
      warehouseIds:(row.warehouseIds || []).map(String),
      isActive:row.isActive !== false,
    });
    setError('');
    setModal(true);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (!form.role || form.role === 'owner') throw new Error('یک نقش معتبر انتخاب کنید.');
      if (editing) {
        await api.patch(`/users/${getId(editing)}`, {
          name:form.name.trim(),
          role:form.role,
          isActive:form.isActive,
          warehouseIds:form.warehouseIds,
        });
      } else {
        if (form.password.length < 12) throw new Error('رمز عبور اولیه باید حداقل ۱۲ کاراکتر باشد.');
        await api.post('/users', {
          username:form.username.trim(),
          name:form.name.trim(),
          password:form.password,
          role:form.role,
          ...(form.phone.trim() ? { phone:form.phone.trim() } : {}),
          ...(form.email.trim() ? { email:form.email.trim() } : {}),
          warehouseIds:form.warehouseIds,
        });
      }
      setModal(false);
      setSuccess(editing ? 'اطلاعات کاربر به‌روزرسانی شد.' : 'کاربر جدید ایجاد شد.');
      await load();
    } catch (err) {
      setError(err.message || 'ذخیره کاربر ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  async function deactivate(row) {
    if (row.role === 'owner') return;
    if (!window.confirm(`دسترسی «${row.name}» غیرفعال شود؟`)) return;
    try {
      await api.delete(`/users/${getId(row)}`);
      setSuccess('دسترسی کاربر غیرفعال شد.');
      await load();
    } catch (err) {
      setError(err.message || 'غیرفعال‌سازی کاربر ناموفق بود.');
    }
  }

  const roleMap = new Map(roles.map(role => [role.code,role.name]));
  const columns = [
    { key:'name', label:'کاربر', render:r=><div className="person-cell"><span className="person-avatar"><UserRoundCog size={17}/></span><div><strong>{r.name}</strong><small>{r.username}</small></div></div> },
    { key:'role', label:'نقش', render:r=><span className="role-pill">{roleMap.get(r.role) || r.roleName || r.role || '—'}</span> },
    { key:'phone', label:'شماره تماس', render:r=>r.phone || '—' },
    { key:'status', label:'وضعیت', render:r=><span className={`status-pill ${r.isActive===false?'status-void':'status-paid'}`}>{r.isActive===false?'غیرفعال':'فعال'}</span> },
    { key:'actions', label:'عملیات', render:r=>r.role==='owner'
      ? <span className="muted-text">مالک کسب‌وکار</span>
      : <div className="row-actions">
          <button className="icon-button" title="ویرایش" onClick={()=>openEdit(r)}><Pencil size={15}/></button>
          {r.isActive!==false&&<button className="icon-button danger-hover" title="غیرفعال‌سازی" onClick={()=>deactivate(r)}><UserX size={16}/></button>}
        </div> },
  ];

  return <>
    <PageHeader eyebrow="مدیریت دسترسی" title="کاربران کسب‌وکار" description="برای هر همکار حساب مستقل بسازید و نقش و محدوده انبارهای مجاز را تعیین کنید."
      actions={<button className="button button-primary" onClick={openCreate} disabled={!roleOptions.length}><Plus size={17}/> کاربر جدید</button>}/>
    <SuccessBanner>{success}</SuccessBanner><ErrorBanner>{error}</ErrorBanner>
    <div className="section-intro"><div className="section-icon"><Shield size={20}/></div><div><strong>نقش‌ها از سرویس Business دریافت می‌شوند</strong><span>مالک اصلی از این فرم قابل ایجاد یا واگذاری نیست؛ مجوزها در سمت سرور اعمال می‌شوند.</span></div></div>
    <DataTable columns={columns} rows={rows} loading={loading} search={search} onSearch={setSearch} empty="کاربری پیدا نشد."/>
    <Modal open={modal} onClose={()=>setModal(false)} title={editing?'ویرایش کاربر':'ایجاد کاربر جدید'} description="اطلاعات کاربر و نقش دسترسی را تعیین کنید." size="large">
      <form className="form-layout" onSubmit={save}>
        {!editing&&<FormField label="نام کاربری" name="username" value={form.username} onChange={v=>update('username',v)} required/>}
        <FormField label="نام و نام خانوادگی" name="name" value={form.name} onChange={v=>update('name',v)} required/>
        {!editing&&<FormField label="رمز عبور اولیه" name="password" type="password" value={form.password} onChange={v=>update('password',v)} hint="حداقل ۱۲ کاراکتر" required/>}
        <FormField label="نقش" name="role" value={form.role} onChange={v=>update('role',v)} options={roleOptions} required/>
        {!editing&&<FormField label="شماره تماس" name="phone" value={form.phone} onChange={v=>update('phone',v)}/>}
        {!editing&&<FormField label="ایمیل" name="email" type="email" value={form.email} onChange={v=>update('email',v)}/>}
        {warehouses.length>0&&<label className="form-field"><span>انبارهای مجاز</span><select multiple value={form.warehouseIds} onChange={event=>update('warehouseIds',Array.from(event.target.selectedOptions).map(option=>option.value))}>{warehouses.map(warehouse=><option key={getId(warehouse)} value={getId(warehouse)}>{warehouse.name}</option>)}</select><small>برای انتخاب چند انبار از Ctrl یا Command استفاده کنید.</small></label>}
        {editing&&<FormField label="وضعیت حساب" name="isActive" value={String(form.isActive)} onChange={v=>update('isActive',v==='true')} options={[{value:'true',label:'فعال'},{value:'false',label:'غیرفعال'}]}/>}
        <div className="form-full"><ErrorBanner>{error}</ErrorBanner></div>
        <div className="form-actions form-full"><button type="button" className="button button-ghost" onClick={()=>setModal(false)}>انصراف</button><button className="button button-primary" disabled={saving}>{saving?'در حال ذخیره...':'ذخیره کاربر'}</button></div>
      </form>
    </Modal>
  </>;
}
