'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check, CheckCircle2, Home, LoaderCircle, MapPin, Pencil, Plus,
  Save, ShieldCheck, Star, Trash2, UserRound, X,
} from 'lucide-react';
import AddressMapPicker, { type GeoPoint } from './address-map-picker';
import { coreRequest } from '@/lib/core-api';

type CustomerProfile = {
  id: string;
  firstName: string;
  lastName: string;
  mobile: string;
  email?: string | null;
  status: string;
  createdAt?: string;
};
type Province = { code: string; name: string; latitude?: number | null; longitude?: number | null };
type City = { code: string; name: string; provinceCode: string; latitude?: number | null; longitude?: number | null };
type CustomerAddress = {
  id: string;
  title: string;
  type: 'home' | 'work' | 'farm' | 'garden' | 'warehouse' | 'shop' | 'factory' | 'other';
  provinceCode: string;
  cityCode: string;
  province: string;
  city: string;
  fullAddress: string;
  postalCode?: string;
  recipientName?: string;
  recipientMobile?: string;
  deliveryInstructions?: string;
  location: GeoPoint;
  isDefault: boolean;
};
type AddressDraft = {
  id?: string;
  title: string;
  type: CustomerAddress['type'];
  provinceCode: string;
  cityCode: string;
  fullAddress: string;
  postalCode: string;
  recipientName: string;
  recipientMobile: string;
  deliveryInstructions: string;
  location?: GeoPoint;
  isDefault: boolean;
};
type CustomerProfileManagerProps = {
  section: 'profile' | 'addresses';
  onProfileUpdated?: (profile: Pick<CustomerProfile, 'firstName' | 'lastName' | 'email'>) => void;
};

const ADDRESS_TYPES: Array<{ value: AddressDraft['type']; label: string }> = [
  { value: 'home', label: 'منزل' },
  { value: 'work', label: 'محل کار' },
  { value: 'farm', label: 'مزرعه' },
  { value: 'garden', label: 'باغ' },
  { value: 'warehouse', label: 'انبار' },
  { value: 'shop', label: 'فروشگاه' },
  { value: 'factory', label: 'کارگاه / کارخانه' },
  { value: 'other', label: 'سایر' },
];

const EMPTY_ADDRESS: AddressDraft = {
  title: '', type: 'home', provinceCode: '', cityCode: '', fullAddress: '',
  postalCode: '', recipientName: '', recipientMobile: '', deliveryInstructions: '',
  location: undefined, isDefault: false,
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export default function CustomerProfileManager({ section, onProfileUpdated }: CustomerProfileManagerProps) {
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [profileDraft, setProfileDraft] = useState({ firstName: '', lastName: '', email: '' });
  const [profileEditing, setProfileEditing] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [addressDraft, setAddressDraft] = useState<AddressDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingAddress, setSavingAddress] = useState(false);
  const [busyAddressId, setBusyAddressId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [citiesLoading, setCitiesLoading] = useState(false);

  const selectedProvince = useMemo(
    () => provinces.find(item => item.code === addressDraft?.provinceCode),
    [provinces, addressDraft?.provinceCode],
  );
  const selectedCity = useMemo(
    () => cities.find(item => item.code === addressDraft?.cityCode),
    [cities, addressDraft?.cityCode],
  );

  const loadAddresses = useCallback(async () => {
    const data = await coreRequest<CustomerAddress[]>('/customer/addresses');
    setAddresses(data);
  }, []);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [profileData, addressData, provinceData] = await Promise.all([
          section === 'profile' ? coreRequest<CustomerProfile>('/customer/profile') : Promise.resolve(null),
          section === 'addresses' ? coreRequest<CustomerAddress[]>('/customer/addresses') : Promise.resolve([]),
          section === 'addresses' ? coreRequest<Province[]>('/geography/provinces') : Promise.resolve([]),
        ]);
        if (!alive) return;
        if (profileData) {
          setProfile(profileData);
          setProfileDraft({
            firstName: profileData.firstName || '',
            lastName: profileData.lastName || '',
            email: profileData.email || '',
          });
        }
        setAddresses(addressData);
        setProvinces(provinceData);
      } catch (reason) {
        if (alive) setError(errorMessage(reason, 'دریافت اطلاعات حساب انجام نشد.'));
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, [section]);

  useEffect(() => {
    if (!addressDraft?.provinceCode) {
      setCities([]);
      return;
    }
    let alive = true;
    setCitiesLoading(true);
    coreRequest<City[]>('/geography/provinces/' + encodeURIComponent(addressDraft.provinceCode) + '/cities')
      .then(data => { if (alive) setCities(data); })
      .catch(reason => { if (alive) setError(errorMessage(reason, 'دریافت فهرست شهرها انجام نشد.')); })
      .finally(() => { if (alive) setCitiesLoading(false); });
    return () => { alive = false; };
  }, [addressDraft?.provinceCode]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (profileDraft.firstName.trim().length < 2 || profileDraft.lastName.trim().length < 2) {
      setError('نام و نام خانوادگی باید حداقل دو نویسه داشته باشند.');
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await coreRequest<CustomerProfile>('/customer/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: profileDraft.firstName.trim(),
          lastName: profileDraft.lastName.trim(),
          email: profileDraft.email.trim() || null,
        }),
      });
      setProfile(updated);
      setProfileDraft({
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email || '',
      });
      setProfileEditing(false);
      setNotice('اطلاعات پروفایل با موفقیت ذخیره شد.');
      onProfileUpdated?.({
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email,
      });
    } catch (reason) {
      setError(errorMessage(reason, 'ذخیره اطلاعات پروفایل انجام نشد.'));
    } finally {
      setProfileSaving(false);
    }
  };

  const openNewAddress = () => {
    setError('');
    setNotice('');
    setCities([]);
    setAddressDraft({ ...EMPTY_ADDRESS });
  };

  const openEditAddress = (address: CustomerAddress) => {
    setError('');
    setNotice('');
    setAddressDraft({
      id: address.id,
      title: address.title,
      type: address.type,
      provinceCode: address.provinceCode,
      cityCode: address.cityCode,
      fullAddress: address.fullAddress,
      postalCode: address.postalCode || '',
      recipientName: address.recipientName || '',
      recipientMobile: address.recipientMobile || '',
      deliveryInstructions: address.deliveryInstructions || '',
      location: address.location,
      isDefault: address.isDefault,
    });
  };

  const updateDraft = <K extends keyof AddressDraft>(key: K, value: AddressDraft[K]) => {
    setAddressDraft(current => current ? { ...current, [key]: value } : current);
  };

  const saveAddress = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!addressDraft) return;
    setError('');
    setNotice('');
    if (!addressDraft.provinceCode || !addressDraft.cityCode) {
      setError('استان و شهر را انتخاب کنید.');
      return;
    }
    if (!addressDraft.location) {
      setError('نقطه دقیق نشانی را روی نقشه انتخاب کنید.');
      return;
    }
    setSavingAddress(true);
    const { id, ...payload } = addressDraft;
    try {
      const saved = await coreRequest<CustomerAddress>(
        id ? '/customer/addresses/' + encodeURIComponent(id) : '/customer/addresses',
        { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) },
      );
      setAddressDraft(null);
      await loadAddresses();
      setNotice(id ? 'نشانی با موفقیت ویرایش شد.' : 'نشانی جدید با موفقیت ثبت شد.');
      if (saved.isDefault) {
        setAddresses(current => current.map(item => ({ ...item, isDefault: item.id === saved.id })));
      }
    } catch (reason) {
      setError(errorMessage(reason, 'ذخیره نشانی انجام نشد.'));
    } finally {
      setSavingAddress(false);
    }
  };

  const setDefault = async (addressId: string) => {
    setError('');
    setNotice('');
    setBusyAddressId(addressId);
    try {
      await coreRequest('/customer/addresses/' + encodeURIComponent(addressId) + '/default', { method: 'PATCH', body: '{}' });
      setAddresses(current => current.map(item => ({ ...item, isDefault: item.id === addressId })));
      setNotice('نشانی پیش‌فرض تغییر کرد.');
    } catch (reason) {
      setError(errorMessage(reason, 'تغییر نشانی پیش‌فرض انجام نشد.'));
    } finally {
      setBusyAddressId('');
    }
  };

  const removeAddress = async (address: CustomerAddress) => {
    if (!window.confirm('نشانی «' + address.title + '» از فهرست نشانی‌های شما حذف شود؟')) return;
    setError('');
    setNotice('');
    setBusyAddressId(address.id);
    try {
      await coreRequest('/customer/addresses/' + encodeURIComponent(address.id), { method: 'DELETE' });
      await loadAddresses();
      setNotice('نشانی حذف شد.');
    } catch (reason) {
      setError(errorMessage(reason, 'حذف نشانی انجام نشد.'));
    } finally {
      setBusyAddressId('');
    }
  };

  return (
    <section className="customer-profile-manager" aria-label={section === 'profile' ? 'اطلاعات کاربری' : 'نشانی‌های من'}>
      {error && <div className="profile-manager-alert error">{error}</div>}
      {notice && <div className="profile-manager-alert success"><CheckCircle2 size={15}/>{notice}</div>}

      {loading ? (
        <div className="profile-manager-loading"><LoaderCircle className="spin" size={22}/> {section === 'profile' ? 'در حال دریافت اطلاعات کاربری...' : 'در حال دریافت نشانی‌ها...'}</div>
      ) : (
        <>
          {section === 'profile' && <section className="profile-edit-card">
            <header>
              <div><span className="profile-section-icon"><UserRound size={18}/></span><div><h3>اطلاعات شخصی</h3><p>مشخصات حساب مشتری شما در هسته مرکزی دهات</p></div></div>
              {!profileEditing && <button type="button" className="profile-outline-button" onClick={() => setProfileEditing(true)}><Pencil size={14}/> ویرایش اطلاعات</button>}
            </header>
            {profileEditing ? (
              <form className="profile-edit-form" onSubmit={saveProfile}>
                <label><span>نام</span><input value={profileDraft.firstName} onChange={event => setProfileDraft(current => ({ ...current, firstName: event.target.value }))} required minLength={2} maxLength={80}/></label>
                <label><span>نام خانوادگی</span><input value={profileDraft.lastName} onChange={event => setProfileDraft(current => ({ ...current, lastName: event.target.value }))} required minLength={2} maxLength={80}/></label>
                <label className="profile-field-wide"><span>ایمیل</span><input type="email" dir="ltr" value={profileDraft.email} onChange={event => setProfileDraft(current => ({ ...current, email: event.target.value }))} placeholder="name@example.com" maxLength={254}/></label>
                <label className="profile-field-wide"><span>شماره موبایل تأییدشده</span><div className="profile-readonly-field" dir="ltr">{profile?.mobile || '—'} <ShieldCheck size={14}/></div><small className="profile-field-help">برای حفظ امنیت حساب، تغییر شماره موبایل از این بخش امکان‌پذیر نیست.</small></label>
                <div className="profile-form-actions">
                  <button type="button" className="profile-cancel-button" onClick={() => { setProfileEditing(false); setProfileDraft({ firstName: profile?.firstName || '', lastName: profile?.lastName || '', email: profile?.email || '' }); }}><X size={15}/> انصراف</button>
                  <button type="submit" className="profile-save-button" disabled={profileSaving}>{profileSaving ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} ذخیره تغییرات</button>
                </div>
              </form>
            ) : (
              <div className="profile-readonly-grid">
                <div><small>نام و نام خانوادگی</small><b>{profile?.firstName} {profile?.lastName}</b></div>
                <div><small>شماره موبایل تأییدشده</small><b dir="ltr">{profile?.mobile || '—'}</b></div>
                <div><small>ایمیل</small><b dir="ltr">{profile?.email || 'ثبت نشده'}</b></div>
              </div>
            )}
          </section>}

          {section === 'addresses' && <section className="customer-address-book">
            <header>
              <div><span className="profile-section-icon"><MapPin size={18}/></span><div><h3>دفترچه نشانی‌ها</h3><p>برای هر سفارش می‌توانید یکی از نشانی‌های ثبت‌شده را انتخاب کنید.</p></div></div>
              {!addressDraft && <button type="button" className="profile-add-button" onClick={openNewAddress}><Plus size={15}/> افزودن نشانی</button>}
            </header>

            {!addressDraft && addresses.length === 0 && (
              <div className="profile-empty-address"><Home size={25}/><b>هنوز نشانی‌ای ثبت نکرده‌اید</b><span>برای تحویل سفارش، اولین نشانی خود را اضافه کنید.</span><button type="button" onClick={openNewAddress}><Plus size={15}/> ثبت نشانی جدید</button></div>
            )}

            {!addressDraft && addresses.length > 0 && (
              <div className="customer-address-list">
                {addresses.map(address => (
                  <article className={'customer-address-card' + (address.isDefault ? ' is-default' : '')} key={address.id}>
                    <div className="customer-address-card-top">
                      <div><span className="address-title-icon"><MapPin size={16}/></span><div><b>{address.title}</b><small>{ADDRESS_TYPES.find(item => item.value === address.type)?.label || 'سایر'}</small></div></div>
                      {address.isDefault && <span className="address-default-badge"><Star size={12} fill="currentColor"/> نشانی پیش‌فرض</span>}
                    </div>
                    <div className="customer-address-location">{address.province}، {address.city}</div>
                    <p>{address.fullAddress}</p>
                    {address.postalCode && <small className="address-postal">کد پستی: <b dir="ltr">{address.postalCode}</b></small>}
                    <div className="customer-address-actions">
                      {!address.isDefault && <button type="button" onClick={() => void setDefault(address.id)} disabled={busyAddressId === address.id}><Check size={14}/> انتخاب پیش‌فرض</button>}
                      <button type="button" onClick={() => openEditAddress(address)}><Pencil size={14}/> ویرایش</button>
                      <button type="button" className="address-remove-button" onClick={() => void removeAddress(address)} disabled={busyAddressId === address.id}>{busyAddressId === address.id ? <LoaderCircle className="spin" size={14}/> : <Trash2 size={14}/>} حذف</button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {addressDraft && (
              <form className="customer-address-editor" onSubmit={saveAddress}>
                <div className="address-editor-title"><b>{addressDraft.id ? 'ویرایش نشانی' : 'ثبت نشانی جدید'}</b><button type="button" onClick={() => setAddressDraft(null)} aria-label="بستن"><X size={17}/></button></div>
                <div className="profile-edit-form">
                  <label><span>عنوان نشانی</span><input value={addressDraft.title} onChange={event => updateDraft('title', event.target.value)} placeholder="مثلاً منزل، محل کار یا باغ" required maxLength={80}/></label>
                  <label><span>نوع نشانی</span><select value={addressDraft.type} onChange={event => updateDraft('type', event.target.value as AddressDraft['type'])}>{ADDRESS_TYPES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
                  <label><span>استان</span><select value={addressDraft.provinceCode} onChange={event => setAddressDraft(current => current ? { ...current, provinceCode: event.target.value, cityCode: '', location: undefined } : current)} required><option value="">انتخاب استان</option>{provinces.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  <label><span>شهر</span><select value={addressDraft.cityCode} onChange={event => setAddressDraft(current => current ? { ...current, cityCode: event.target.value, location: undefined } : current)} required disabled={!addressDraft.provinceCode || citiesLoading}><option value="">{citiesLoading ? 'در حال دریافت شهرها...' : 'انتخاب شهر'}</option>{cities.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  <label className="profile-field-wide"><span>نشانی کامل</span><textarea value={addressDraft.fullAddress} onChange={event => updateDraft('fullAddress', event.target.value)} rows={3} maxLength={1000} placeholder="خیابان، کوچه، پلاک، واحد و ..." required/></label>
                  <label><span>کد پستی</span><input value={addressDraft.postalCode} onChange={event => updateDraft('postalCode', event.target.value)} dir="ltr" maxLength={20}/></label>
                  <label><span>نام تحویل‌گیرنده</span><input value={addressDraft.recipientName} onChange={event => updateDraft('recipientName', event.target.value)} maxLength={100}/></label>
                  <label><span>موبایل تحویل‌گیرنده</span><input value={addressDraft.recipientMobile} onChange={event => updateDraft('recipientMobile', event.target.value)} dir="ltr" maxLength={20}/></label>
                  <label className="profile-field-wide"><span>توضیحات تحویل (اختیاری)</span><textarea value={addressDraft.deliveryInstructions} onChange={event => updateDraft('deliveryInstructions', event.target.value)} rows={2} maxLength={500}/></label>
                  <div className="profile-field-wide">
                    <div className="qualification-map-heading"><b>موقعیت دقیق روی نقشه <i>*</i></b><small>پس از انتخاب استان و شهر، روی نقشه نقطه دقیق نشانی را مشخص کنید.</small></div>
                    <AddressMapPicker
                      cityKey={addressDraft.provinceCode + ':' + addressDraft.cityCode}
                      centerLatitude={selectedCity?.latitude ?? undefined}
                      centerLongitude={selectedCity?.longitude ?? undefined}
                      fallbackLatitude={selectedProvince?.latitude ?? undefined}
                      fallbackLongitude={selectedProvince?.longitude ?? undefined}
                      zoom={selectedCity ? 12 : 9}
                      location={addressDraft.location}
                      onChange={location => updateDraft('location', location)}
                    />
                  </div>
                  <label className="address-default-check"><input type="checkbox" checked={addressDraft.isDefault} onChange={event => updateDraft('isDefault', event.target.checked)}/><span>این نشانی به‌عنوان نشانی پیش‌فرض من ثبت شود.</span></label>
                  <div className="profile-form-actions profile-field-wide">
                    <button type="button" className="profile-cancel-button" onClick={() => setAddressDraft(null)}><X size={15}/> انصراف</button>
                    <button type="submit" className="profile-save-button" disabled={savingAddress}>{savingAddress ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} {addressDraft.id ? 'ذخیره ویرایش' : 'ثبت نشانی'}</button>
                  </div>
                </div>
              </form>
            )}
          </section>}
        </>
      )}
    </section>
  );
}
