import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, ShieldCheck, Pencil, Trash2, LockKeyhole } from 'lucide-react';
import { api } from '../lib/api';
import PageHeader from '../components/PageHeader';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import FormField from '../components/FormField';
import { ErrorBanner, SuccessBanner } from '../components/Feedback';
import { useAuth } from '../context/AuthContext';

export default function RolesPage() {
  const { user, can } = useAuth();
  const [roles,setRoles] = useState([]);
  const [groups,setGroups] = useState([]);
  const [available,setAvailable] = useState([]);
  const [loading,setLoading] = useState(true);
  const [modal,setModal] = useState(false);
  const [editing,setEditing] = useState(null);
  const [form,setForm] = useState({name:'',description:'',permissions:[]});
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');

  const grantablePermissions = useMemo(() => {
    const own = user?.permissions || [];
    return own.includes('*') ? available : available.filter(item => own.includes(item.key));
  }, [user,available]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.get('/roles');
      setRoles(result.items || []);
      setGroups(result.permissionGroups || []);
      setAvailable(result.availablePermissions || []);
      setError('');
    } catch (err) {
      setError(err.message || 'دریافت نقش‌ها ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({name:'',description:'',permissions:[]});
    setError('');
    setModal(true);
  }

  function openEdit(role) {
    if (role.isSystem) return;
    setEditing(role);
    setForm({name:role.name || '',description:role.description || '',permissions:(role.permissions || []).filter(key=>grantablePermissions.some(item=>item.key===key))});
    setError('');
    setModal(true);
  }

  function togglePermission(key,checked) {
    setForm(current => ({
      ...current,
      permissions:checked
        ? [...new Set([...current.permissions,key])]
        : current.permissions.filter(item=>item!==key),
    }));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (!form.permissions.length) throw new Error('حداقل یک مجوز برای نقش انتخاب کنید.');
      const payload = {name:form.name.trim(),description:form.description.trim(),permissions:form.permissions};
      if (editing) await api.patch(`/roles/${encodeURIComponent(editing.code)}`,payload);
      else await api.post('/roles',payload);
      setModal(false);
      setSuccess(editing ? 'نقش به‌روزرسانی شد.' : 'نقش سفارشی ایجاد شد.');
      await load();
    } catch (err) {
      setError(err.message || 'ذخیره نقش ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(role) {
    if (role.isSystem) return;
    if (!window.confirm(`نقش «${role.name}» حذف شود؟ اگر به کاربری اختصاص داشته باشد، سرور اجازه حذف نمی‌دهد.`)) return;
    try {
      await api.delete(`/roles/${encodeURIComponent(role.code)}`);
      setSuccess('نقش حذف شد.');
      await load();
    } catch (err) {
      setError(err.message || 'حذف نقش ناموفق بود.');
    }
  }

  const columns = [
    {key:'name',label:'نقش',render:r=><div className="person-cell"><span className="person-avatar"><ShieldCheck size={17}/></span><div><strong>{r.name}</strong><small dir="ltr">{r.code}</small></div></div>},
    {key:'description',label:'توضیحات',render:r=>r.description||'—'},
    {key:'permissions',label:'تعداد مجوز',render:r=><strong>{(r.permissions||[]).includes('*')?'همه':(r.permissions||[]).length}</strong>},
    {key:'type',label:'نوع',render:r=><span className="source-pill">{r.isSystem?'سیستمی':'سفارشی'}</span>},
    {key:'status',label:'وضعیت',render:r=><span className={`status-pill ${r.isActive===false?'status-void':'status-paid'}`}>{r.isActive===false?'غیرفعال':'فعال'}</span>},
    {key:'actions',label:'عملیات',render:r=>r.isSystem?<span className="muted-text"><LockKeyhole size={14}/> ثابت</span>:<div className="row-actions"><button className="icon-button" title="ویرایش نقش" onClick={()=>openEdit(r)}><Pencil size={15}/></button><button className="icon-button danger-hover" title="حذف نقش" onClick={()=>remove(r)}><Trash2 size={15}/></button></div>},
  ];

  return <>
    <PageHeader eyebrow="امنیت و مجوزها" title="نقش‌ها و دسترسی‌ها" description="نقش‌های سیستمی را مشاهده و نقش‌های سفارشی را با مجوزهای قابل واگذاری تعریف کنید."
      actions={<button className="button button-primary" onClick={openCreate} disabled={!can('roles.manage')}><Plus size={17}/> نقش سفارشی</button>}/>
    <SuccessBanner>{success}</SuccessBanner><ErrorBanner>{error}</ErrorBanner>
    <div className="section-intro"><div className="section-icon"><ShieldCheck size={20}/></div><div><strong>محدوده واگذاری مجوز</strong><span>فقط مجوزهایی که کاربر جاری حق واگذاری آن‌ها را دارد در فرم قابل انتخاب هستند. نقش‌های سیستمی قابل ویرایش نیستند.</span></div></div>
    <DataTable columns={columns} rows={roles} loading={loading} empty="نقشی برای نمایش وجود ندارد."/>
    <Modal open={modal} onClose={()=>setModal(false)} title={editing?'ویرایش نقش سفارشی':'ایجاد نقش سفارشی'} description="نام و مجوزهای لازم را انتخاب کنید." size="large">
      <form className="form-layout" onSubmit={save}>
        <FormField label="نام نقش" name="roleName" value={form.name} onChange={v=>setForm(current=>({...current,name:v}))} required/>
        <div className="form-full"><FormField label="توضیحات" name="roleDescription" type="textarea" value={form.description} onChange={v=>setForm(current=>({...current,description:v}))}/></div>
        <div className="form-full role-permission-groups">
          <strong>مجوزهای قابل واگذاری</strong>
          {groups.map(group=>{
            const permissions=(group.permissions||[]).filter(permission=>grantablePermissions.some(item=>item.key===permission.key));
            if(!permissions.length)return null;
            return <section className="role-permission-group" key={group.key}>
              <h3>{group.label}</h3>
              <div className="role-permission-grid">
                {permissions.map(permission=><label key={permission.key} className="role-permission-item">
                  <input type="checkbox" checked={form.permissions.includes(permission.key)} onChange={event=>togglePermission(permission.key,event.target.checked)}/>
                  <span>{permission.label}</span><small dir="ltr">{permission.key}</small>
                </label>)}
              </div>
            </section>;
          })}
          {!grantablePermissions.length&&<p className="muted-text">مجوز قابل واگذاری در دسترس نیست.</p>}
        </div>
        <div className="form-full"><ErrorBanner>{error}</ErrorBanner></div>
        <div className="form-actions form-full"><button type="button" className="button button-ghost" onClick={()=>setModal(false)}>انصراف</button><button className="button button-primary" disabled={saving||!grantablePermissions.length}>{saving?'در حال ذخیره...':'ذخیره نقش'}</button></div>
      </form>
    </Modal>
  </>;
}
