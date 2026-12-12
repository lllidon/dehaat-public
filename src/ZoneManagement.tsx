import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Building2, Check, ChevronDown, ChevronLeft, MapPin, Pencil, Plus, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type UserSummary = { _id?: string; id?: string; email?: string; username?: string; firstName?: string; lastName?: string; phone?: string; isActive?: boolean };
type Zone = { _id: string; code: string; name: string; provinceCode: string; provinceName: string; description?: string; isActive: boolean; managerUserId?: UserSummary | string | null };
type Branch = { _id: string; zoneId: string; code: string; name: string; cityCode?: string; cityName?: string; address?: string; phone?: string; isActive: boolean; managerUserId?: UserSummary | string | null };
type Assignment = { _id: string; zoneId: string; branchId?: string | null; roleCode: string; permissions: string[]; status: string; userId: UserSummary | string };
type Option = { code: string; name: string; provinceCode?: string };
type RoleDefinition = { code: string; permissions: string[] };
type Editor = 'zone' | 'branch' | 'zone_manager' | 'branch_manager' | 'staff' | null;
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const roleNames: Record<string,string> = { zone_manager:'مدیر زون', branch_manager:'مدیر شعبه', sales:'فروش', warehouse:'انبارداری', finance:'امور مالی', branch_staff:'کاربر شعبه' };
const tr = (language: Language, fa: string, en: string) => language === 'fa' ? fa : en;
const idOf = (value: any) => String(value?._id || value?.id || value || '');
const userName = (value: UserSummary | string) => typeof value === 'string' ? value : [value.firstName,value.lastName].filter(Boolean).join(' ') || value.username || value.email || '—';
async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(Array.isArray(payload?.message) ? payload.message.join('، ') : String(payload?.message || payload?.error || 'HTTP '+response.status));
  return payload;
}
export default function ZoneManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [zones, Zones] = useState<Zone[]>([]);
  const [branches, Branches] = useState<Branch[]>([]);
  const [staff, Staff] = useState<Assignment[]>([]);
  const [roles, Roles] = useState<RoleDefinition[]>([]);
  const [provinces, Provinces] = useState<Option[]>([]);
  const [cities, Cities] = useState<Option[]>([]);
  const [zoneId, ZoneId] = useState('');
  const [branchId, BranchId] = useState('');
  const [editor, Editor] = useState<Editor>(null);
  const [editingZone, EditingZone] = useState(false);
  const [editingBranch, EditingBranch] = useState(false);
  const [busy, Busy] = useState(false);
  const [loading, Loading] = useState(true);
  const [error, ErrorText] = useState('');
  const [notice, Notice] = useState('');
  const [zoneDraft, ZoneDraft] = useState({ provinceCode:'', code:'', name:'', description:'' });
  const [branchDraft, BranchDraft] = useState({ code:'', name:'', cityCode:'', cityName:'', phone:'', address:'' });
  const [staffDraft, StaffDraft] = useState({ email:'', username:'', password:'', firstName:'', lastName:'', phone:'', roleCode:'sales', permissions:[] as string[] });
  const isAdmin = session.user.roles.includes('platform_admin');
  const isZoneManager = session.user.roles.includes('zone_manager');
  const isBranchManager = session.user.roles.includes('branch_manager');
  const tx = (fa:string,en:string)=>tr(language,fa,en);
  const selectedZone = zones.find(item=>item._id===zoneId);
  const selectedBranch = branches.find(item=>item._id===branchId);
  const loadZones = useCallback(async () => {
    try { const result=await request('/panel/structure/zones',session.accessToken); const rows=Array.isArray(result)?result:[]; Zones(rows); if(rows.length&&!rows.some((item:Zone)=>item._id===zoneId)) ZoneId(rows[0]._id); }
    catch(e){ErrorText(e instanceof Error?e.message:'دریافت زون‌ها ناموفق بود.');}
    finally{Loading(false);}
  },[session.accessToken,zoneId]);
  const loadBranches = useCallback(async () => {
    if(!zoneId){Branches([]);BranchId('');return;}
    try { const rows=await request('/panel/structure/zones/'+zoneId+'/branches',session.accessToken); const list=Array.isArray(rows)?rows:[]; Branches(list); if(branchId&&!list.some((item:Branch)=>item._id===branchId))BranchId(''); if(!branchId&&isBranchManager){const assigned=session.user.assignments?.find(item=>item.branchId);if(assigned)BranchId(assigned.branchId||'');} }
    catch(e){ErrorText(e instanceof Error?e.message:'دریافت شعب ناموفق بود.');}
  },[zoneId,branchId,session.accessToken,isBranchManager,session.user.assignments]);
  const loadStaff = useCallback(async () => {
    const params=new URLSearchParams();
    if(branchId)params.set('branchId',branchId); else if(zoneId)params.set('zoneId',zoneId);
    const suffix=params.toString();
    try { const rows=await request('/panel/structure/staff'+(suffix?'?'+suffix:''),session.accessToken); Staff(Array.isArray(rows)?rows:[]); }
    catch(e){ErrorText(e instanceof Error?e.message:'دریافت کاربران ناموفق بود.');}
  },[zoneId,branchId,session.accessToken]);
  useEffect(()=>{loadZones();},[loadZones]);
  useEffect(()=>{loadBranches();},[loadBranches]);
  useEffect(()=>{loadStaff();},[loadStaff]);
  useEffect(()=>{request('/geography/provinces',session.accessToken).then(rows=>Provinces(Array.isArray(rows)?rows:[])).catch(()=>{});request('/panel/structure/staff-roles',session.accessToken).then(rows=>Roles(Array.isArray(rows)?rows:[])).catch(()=>{});},[session.accessToken]);
  useEffect(()=>{if(!selectedZone?.provinceCode){Cities([]);return;}request('/geography/provinces/'+selectedZone.provinceCode+'/cities',session.accessToken).then(rows=>Cities(Array.isArray(rows)?rows:[])).catch(()=>Cities([]));},[selectedZone?.provinceCode,session.accessToken]);
  const roleDefinition = roles.find(item=>item.code===staffDraft.roleCode);
  const openEditor=(kind:Editor)=>{
    ErrorText('');Notice('');Editor(kind);EditingZone(false);EditingBranch(false);
    if(kind==='zone')ZoneDraft({provinceCode:'',code:'',name:'',description:''});
    if(kind==='branch')BranchDraft({code:'',name:'',cityCode:'',cityName:'',phone:'',address:''});
    if(kind==='zone_manager'||kind==='branch_manager'||kind==='staff'){
      const roleCode=kind==='zone_manager'?'zone_manager':kind==='branch_manager'?'branch_manager':'sales';
      const permissions=roles.find(item=>item.code===roleCode)?.permissions||[];
      StaffDraft({email:'',username:'',password:'',firstName:'',lastName:'',phone:'',roleCode,permissions});
    }
  };
  const editZone=()=>{if(!selectedZone)return;EditingZone(true);EditingBranch(false);ZoneDraft({provinceCode:selectedZone.provinceCode,code:selectedZone.code,name:selectedZone.name,description:selectedZone.description||'',isActive:selectedZone.isActive} as any);ErrorText('');Notice('');Editor('zone');};
  const editBranch=()=>{if(!selectedBranch)return;EditingBranch(true);EditingZone(false);BranchDraft({code:selectedBranch.code,name:selectedBranch.name,cityCode:selectedBranch.cityCode||'',cityName:selectedBranch.cityName||'',phone:selectedBranch.phone||'',address:selectedBranch.address||'',isActive:selectedBranch.isActive} as any);ErrorText('');Notice('');Editor('branch');};
  const submit=async(event:FormEvent)=>{
    event.preventDefault();Busy(true);ErrorText('');Notice('');
    try{
      if(editor==='zone'){
        if(editingZone){await request('/panel/structure/zones/'+zoneId,session.accessToken,{method:'PATCH',body:JSON.stringify({name:zoneDraft.name,description:zoneDraft.description,isActive:(zoneDraft as any).isActive})});await loadZones();await loadBranches();await loadStaff();Notice(tx('زون ویرایش شد.','Zone updated.'));}
        else{const created=await request('/panel/structure/zones',session.accessToken,{method:'POST',body:JSON.stringify({provinceCode:zoneDraft.provinceCode,code:zoneDraft.code||undefined,name:zoneDraft.name||undefined,description:zoneDraft.description||undefined})});await loadZones();ZoneId(created._id);Notice(tx('زون با موفقیت ایجاد شد.','Zone created.'));}
      }else if(editor==='branch'){
        if(editingBranch){await request('/panel/structure/branches/'+branchId,session.accessToken,{method:'PATCH',body:JSON.stringify({name:branchDraft.name,phone:branchDraft.phone||undefined,address:branchDraft.address||undefined,isActive:(branchDraft as any).isActive})});await loadBranches();await loadStaff();Notice(tx('شعبه ویرایش شد.','Branch updated.'));}
        else{const created=await request('/panel/structure/zones/'+zoneId+'/branches',session.accessToken,{method:'POST',body:JSON.stringify({code:branchDraft.code,name:branchDraft.name,cityCode:branchDraft.cityCode||undefined,cityName:cities.find(item=>item.code===branchDraft.cityCode)?.name||branchDraft.cityName||undefined,phone:branchDraft.phone||undefined,address:branchDraft.address||undefined})});await loadBranches();BranchId(created._id);Notice(tx('شعبه با موفقیت ایجاد شد.','Branch created.'));}
      }else{
        const roleCode=editor==='zone_manager'?'zone_manager':editor==='branch_manager'?'branch_manager':staffDraft.roleCode;
        const payload={...staffDraft,phone:staffDraft.phone||undefined,roleCode,zoneId,branchId:roleCode==='zone_manager'?undefined:(branchId||undefined)};
        await request('/panel/structure/staff',session.accessToken,{method:'POST',body:JSON.stringify(payload)});
        await loadZones();await loadBranches();await loadStaff();Notice(tx('کاربر و انتصاب سازمانی ایجاد شد.','Staff account and assignment created.'));
      }
      Editor(null);
    }catch(e){ErrorText(e instanceof Error?e.message:'ثبت اطلاعات ناموفق بود.');}
    finally{Busy(false);}
  };
  const updatePermissions=async(item:Assignment,permission:string,checked:boolean)=>{
    const permissions=checked?[...new Set([...item.permissions,permission])]:item.permissions.filter(value=>value!==permission);
    try{await request('/panel/structure/staff/'+item._id,session.accessToken,{method:'PATCH',body:JSON.stringify({permissions})});await loadStaff();Notice(tx('دسترسی‌ها به‌روزرسانی شد.','Permissions updated.'));}
    catch(e){ErrorText(e instanceof Error?e.message:'به‌روزرسانی دسترسی ناموفق بود.');}
  };
  const toggleStaff=async(item:Assignment)=>{
    try{await request('/panel/structure/staff/'+item._id,session.accessToken,{method:'PATCH',body:JSON.stringify({isActive:item.status!=='active'})});await loadStaff();await loadZones();await loadBranches();Notice(tx('وضعیت کاربر تغییر کرد.','Staff status updated.'));}
    catch(e){ErrorText(e instanceof Error?e.message:'تغییر وضعیت ناموفق بود.');}
  };
  const canCreateBranch=isAdmin||isZoneManager;
  const canCreateStaff=isAdmin||isBranchManager;
  const canManageAssignment=(item:Assignment)=>isAdmin||(isZoneManager&&item.roleCode==='branch_manager')||(isBranchManager&&item.branchId===branchId&&item.roleCode!=='branch_manager');
  const visibleRoles=useMemo(()=>roles.filter(role=>{
    if(isAdmin)return true;
    if(isBranchManager)return ['sales','warehouse','finance','branch_staff'].includes(role.code);
    return false;
  }),[roles,isAdmin,isZoneManager,isBranchManager]);
  return <div className="content branch-page">
    <div className="crumb">خانه ‹ ساختار سازمانی ‹ <b>زون‌ها و شعب</b></div>
    <div className="page-title"><div><small>مدیریت سلسله‌مراتبی</small><h1>زون‌ها و شعب</h1><p>ساختار استانی، مدیریت شعب و کاربران عملیاتی را در یک مسیر یکپارچه اداره کنید.</p></div><button className="outline" onClick={()=>{loadZones();loadBranches();loadStaff();}}><RefreshCw size={15}/> بروزرسانی</button></div>
    {error&&<div className="iam-alert error"><AlertCircle size={16}/>{error}<button onClick={()=>ErrorText('')}><X size={14}/></button></div>}
    {notice&&<div className="iam-alert success"><Check size={16}/>{notice}<button onClick={()=>Notice('')}><X size={14}/></button></div>}
    <div className="branch-summary">
      <article><span><MapPin size={18}/></span><div><small>زون‌های قابل دسترس</small><b>{zones.length.toLocaleString('fa-IR')}</b></div></article>
      <article><span><Building2 size={18}/></span><div><small>شعب زون انتخاب‌شده</small><b>{branches.length.toLocaleString('fa-IR')}</b></div></article>
      <article><span><Users size={18}/></span><div><small>انتصاب‌های قابل مشاهده</small><b>{staff.length.toLocaleString('fa-IR')}</b></div></article>
    </div>
    <section className="card branch-workspace">
      <header className="branch-card-head"><div><b>زون‌های استانی</b><small>هر استان فقط یک زون مرجع دارد.</small></div>{isAdmin&&<button className="primary" onClick={()=>openEditor('zone')}><Plus size={15}/> ایجاد زون</button>}</header>
      {loading?<div className="branch-empty">در حال دریافت اطلاعات...</div>:zones.length===0?<div className="branch-empty">هنوز زونی تعریف نشده است.</div>:<div className="branch-zone-list">{zones.map(zone=><button key={zone._id} className={zoneId===zone._id?'branch-zone active':'branch-zone'} onClick={()=>{ZoneId(zone._id);BranchId('')}}><span className="branch-zone-mark"><MapPin size={16}/></span><span className="branch-zone-copy"><b>{zone.name}</b><small>{zone.provinceName} · {zone.code}</small></span><span className={zone.isActive?'branch-status active':'branch-status'}>{zone.isActive?'فعال':'غیرفعال'}</span><ChevronLeft size={16}/></button>)}</div>}
      {selectedZone&&<div className="branch-detail">
        <div className="branch-detail-head"><div><small>زون انتخاب‌شده</small><h2>{selectedZone.name}</h2><p>{selectedZone.provinceName} · کد {selectedZone.code}</p></div><div className="branch-head-actions">{isAdmin&&<button className="outline" onClick={editZone}><Pencil size={13}/> ویرایش زون</button>}<div className="branch-manager-label"><ShieldCheck size={17}/><span><small>مدیر زون</small><b>{selectedZone.managerUserId?userName(selectedZone.managerUserId):'تعیین نشده'}</b></span></div></div></div>
        {isAdmin&&<button className="outline branch-action" onClick={()=>openEditor('zone_manager')}><Plus size={14}/> {selectedZone.managerUserId?'تغییر مدیر زون':'انتصاب مدیر زون'}</button>}
        <div className="branch-subhead"><div><b>شعب این زون</b><small>مدیر زون مسئول ایجاد و اداره شعب است.</small></div>{canCreateBranch&&<button className="outline" onClick={()=>openEditor('branch')}><Plus size={14}/> ایجاد شعبه</button>}</div>
        <div className="branch-cards">{branches.map(branch=><button key={branch._id} className={branchId===branch._id?'branch-card selected':'branch-card'} onClick={()=>BranchId(branch._id)}><span><Building2 size={18}/></span><div><b>{branch.name}</b><small>{branch.cityName||'شهر تعیین نشده'} · {branch.code}</small><small>مدیر: {branch.managerUserId?userName(branch.managerUserId):'تعیین نشده'}</small></div><ChevronLeft size={15}/></button>)}</div>
        {branches.length===0&&<div className="branch-empty compact">برای این زون هنوز شعبه‌ای ثبت نشده است.</div>}
        {branchId&&<div className="branch-staff-area">
          <div className="branch-subhead"><div><b>کاربران {selectedBranch?.name||'شعبه'}</b><small>کاربران فروش، انبار، مالی و مدیریت شعبه</small></div>{canCreateStaff&&<div className="branch-head-actions">{(isAdmin||isZoneManager)&&<><button className="outline" onClick={editBranch}><Pencil size={13}/> ویرایش شعبه</button><button className="outline" onClick={()=>openEditor('branch_manager')}><ShieldCheck size={14}/> {selectedBranch?.managerUserId?'تغییر مدیر شعبه':'انتصاب مدیر شعبه'}</button></>}<button className="primary" onClick={()=>openEditor('staff')}><Plus size={14}/> افزودن کاربر</button></div>}</div>
          {staff.length===0?<div className="branch-empty compact">کاربری برای این شعبه ثبت نشده است.</div>:<div className="branch-staff-list">{staff.map(item=>{const user=item.userId as UserSummary;const role=roles.find(value=>value.code===item.roleCode);return <article key={item._id} className="branch-staff-row"><div className="branch-staff-avatar">{userName(item.userId).slice(0,1)}</div><div className="branch-staff-main"><b>{userName(item.userId)}</b><small>{user?.email||'—'} · {roleNames[item.roleCode]||item.roleCode}</small>{canManageAssignment(item)?<details><summary>مجوزهای دسترسی ({item.permissions.length}) <ChevronDown size={12}/></summary><div className="branch-permission-list">{(role?.permissions||item.permissions).map(permission=><label key={permission}><input type="checkbox" checked={item.permissions.includes(permission)} onChange={event=>updatePermissions(item,permission,event.target.checked)}/><span>{permission}</span></label>)}</div></details>:<small className="branch-readonly-permissions">مجوزهای فعال: {item.permissions.join('، ')}</small>}</div><div className="branch-staff-actions"><span className={item.status==='active'?'branch-status active':'branch-status'}>{item.status==='active'?'فعال':'غیرفعال'}</span>{canManageAssignment(item)&&<button className="iam-icon-button" title="تغییر وضعیت" onClick={()=>toggleStaff(item)}><ShieldCheck size={15}/></button>}</div></article>})}</div>}
        </div>}
      </div>}
    </section>
    {editor&&<div className="catalog-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)Editor(null)}}><form className="catalog-main-editor branch-editor" onSubmit={submit}>
      <header><div><h2>{editor==='zone'?(editingZone?'ویرایش زون استانی':'ایجاد زون استانی'):editor==='branch'?(editingBranch?'ویرایش شعبه':'ایجاد شعبه'):editor==='zone_manager'?'انتصاب مدیر زون':editor==='branch_manager'?'انتصاب مدیر شعبه':'افزودن کاربر شعبه'}</h2><p>اطلاعات با کنترل دسترسی سمت سرور ثبت می‌شود.</p></div><button type="button" className="iam-icon-button" onClick={()=>Editor(null)}><X size={18}/></button></header>
      {editor==='zone'?<div className="iam-form-grid"><label className="required">استان<select required disabled={editingZone} value={zoneDraft.provinceCode} onChange={event=>ZoneDraft(old=>({...old,provinceCode:event.target.value}))}><option value="">انتخاب استان</option>{provinces.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label>کد زون<input disabled={editingZone} value={zoneDraft.code} onChange={event=>ZoneDraft(old=>({...old,code:event.target.value.toUpperCase()}))} placeholder="مثلاً MAZ"/></label><label>نام زون<input value={zoneDraft.name} onChange={event=>ZoneDraft(old=>({...old,name:event.target.value}))} placeholder="زون مازندران"/></label><label className="full">توضیحات<input value={zoneDraft.description} onChange={event=>ZoneDraft(old=>({...old,description:event.target.value}))}/></label>{editingZone&&<label>وضعیت<select value={(zoneDraft as any).isActive?'true':'false'} onChange={event=>ZoneDraft(old=>({...old,isActive:event.target.value==='true'} as any))}><option value="true">فعال</option><option value="false">غیرفعال</option></select></label>}</div>:editor==='branch'?<div className="iam-form-grid"><label className="required">کد شعبه<input required disabled={editingBranch} value={branchDraft.code} onChange={event=>BranchDraft(old=>({...old,code:event.target.value.toUpperCase()}))} placeholder="SARI"/></label><label className="required">نام شعبه<input required value={branchDraft.name} onChange={event=>BranchDraft(old=>({...old,name:event.target.value}))} placeholder="شعبه ساری"/></label><label>شهر<select disabled={editingBranch} value={branchDraft.cityCode} onChange={event=>BranchDraft(old=>({...old,cityCode:event.target.value,cityName:cities.find(item=>item.code===event.target.value)?.name||''}))}><option value="">انتخاب شهر</option>{cities.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label>تلفن<input value={branchDraft.phone} onChange={event=>BranchDraft(old=>({...old,phone:event.target.value}))}/></label><label className="full">نشانی<input value={branchDraft.address} onChange={event=>BranchDraft(old=>({...old,address:event.target.value}))}/></label>{editingBranch&&<label>وضعیت<select value={(branchDraft as any).isActive?'true':'false'} onChange={event=>BranchDraft(old=>({...old,isActive:event.target.value==='true'} as any))}><option value="true">فعال</option><option value="false">غیرفعال</option></select></label>}</div>:<><div className="iam-form-grid"><label className="required">نام<input required value={staffDraft.firstName} onChange={event=>StaffDraft(old=>({...old,firstName:event.target.value}))}/></label><label>نام خانوادگی<input value={staffDraft.lastName} onChange={event=>StaffDraft(old=>({...old,lastName:event.target.value}))}/></label><label className="required">ایمیل<input type="email" required value={staffDraft.email} onChange={event=>StaffDraft(old=>({...old,email:event.target.value}))}/></label><label className="required">نام کاربری<input required value={staffDraft.username} onChange={event=>StaffDraft(old=>({...old,username:event.target.value.toLowerCase()}))}/></label><label className="required">رمز عبور اولیه<input type="password" required minLength={12} value={staffDraft.password} onChange={event=>StaffDraft(old=>({...old,password:event.target.value}))}/></label><label>شماره همراه<input value={staffDraft.phone} onChange={event=>StaffDraft(old=>({...old,phone:event.target.value}))}/></label>{editor==='staff'&&<label>نقش شعبه<select value={staffDraft.roleCode} onChange={event=>{const roleCode=event.target.value;StaffDraft(old=>({...old,roleCode,permissions:roles.find(item=>item.code===roleCode)?.permissions||[]}))}}>{visibleRoles.map(role=><option key={role.code} value={role.code}>{roleNames[role.code]||role.code}</option>)}</select></label>}</div><div className="branch-permission-editor"><b>مجوزهای این انتصاب</b><small>مجوزهای پیش‌فرض نقش انتخاب‌شده را می‌توانید محدودتر کنید.</small><div className="branch-permission-list">{(roleDefinition?.permissions||[]).map(permission=><label key={permission}><input type="checkbox" checked={staffDraft.permissions.includes(permission)} onChange={event=>StaffDraft(old=>({...old,permissions:event.target.checked?[...old.permissions,permission]:old.permissions.filter(value=>value!==permission)}))}/><span>{permission}</span></label>)}</div></div></>}
      {error&&<div className="iam-alert error"><AlertCircle size={15}/>{error}</div>}
      <footer><button type="button" className="iam-secondary" onClick={()=>Editor(null)}>انصراف</button><button className="primary" disabled={busy}>{busy?'در حال ثبت...':'ثبت اطلاعات'}</button></footer>
    </form></div>}
  </div>;
}
