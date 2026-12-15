import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Boxes, Package, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';

const formatNumber = value => Number(value ?? 0).toLocaleString('fa-IR');

export default function ProducerWorkspace({ token, organization, onBack, onLogout }) {
  const organizationId = organization?.id;
  const [catalog, setCatalog] = useState({ categories: [], products: [], productCategoryCodes: [] });
  const [offers, setOffers] = useState([]);
  const [form, setForm] = useState({ categoryCode: '', coreProductId: '', priceAmount: '', physicalQuantity: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    if (!organizationId) return;
    setBusy(true);
    setError('');
    try {
      const [catalogData, offerData] = await Promise.all([
        api('/producer-offers/me/catalog?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me?organizationId=' + encodeURIComponent(organizationId), { token }),
      ]);
      setCatalog({
        categories: Array.isArray(catalogData.categories) ? catalogData.categories : [],
        products: Array.isArray(catalogData.products) ? catalogData.products : [],
        productCategoryCodes: Array.isArray(catalogData.productCategoryCodes) ? catalogData.productCategoryCodes : [],
      });
      setOffers(Array.isArray(offerData) ? offerData : []);
      setForm(current => {
        const categories = Array.isArray(catalogData.categories) ? catalogData.categories : [];
        const products = Array.isArray(catalogData.products) ? catalogData.products : [];
        const categoryCode = categories.some(item => item.code === current.categoryCode)
          ? current.categoryCode : (categories[0]?.code ?? '');
        const product = products.find(item => item.id === current.coreProductId && item.categoryCode === categoryCode)
          ?? products.find(item => item.categoryCode === categoryCode);
        return { ...current, categoryCode, coreProductId: product?.id ?? '' };
      });
    } catch (reason) {
      setError(reason.message || 'دریافت کاتالوگ و موجودی تولیدکننده ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { load(); }, [organizationId, token]);

  const visibleProducts = useMemo(
    () => catalog.products.filter(item => item.categoryCode === form.categoryCode),
    [catalog.products, form.categoryCode],
  );
  const selectedProduct = catalog.products.find(item => item.id === form.coreProductId) ?? null;

  function chooseProduct(coreProductId) {
    const product = catalog.products.find(item => item.id === coreProductId);
    const existing = offers.find(item => item.coreProductId === coreProductId);
    setForm(current => ({
      ...current,
      coreProductId,
      priceAmount: existing ? String(existing.priceAmount) : current.priceAmount,
      physicalQuantity: existing ? String(existing.physicalQuantity) : current.physicalQuantity,
    }));
  }

  function editOffer(offer) {
    setForm({
      categoryCode: offer.categoryCode,
      coreProductId: offer.coreProductId,
      priceAmount: String(offer.priceAmount),
      physicalQuantity: String(offer.physicalQuantity),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save(event) {
    event.preventDefault();
    if (!form.coreProductId) {
      setError('ابتدا یک محصول از دسته‌بندی مجاز انتخاب کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/producer-offers/me', {
        token,
        method: 'POST',
        body: {
          organizationId,
          coreProductId: form.coreProductId,
          priceAmount: Number(form.priceAmount),
          physicalQuantity: Number(form.physicalQuantity),
        },
      });
      setMessage('قیمت و موجودی محصول با موفقیت ذخیره شد.');
      const [catalogData, offerData] = await Promise.all([
        api('/producer-offers/me/catalog?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me?organizationId=' + encodeURIComponent(organizationId), { token }),
      ]);
      setCatalog({
        categories: Array.isArray(catalogData.categories) ? catalogData.categories : [],
        products: Array.isArray(catalogData.products) ? catalogData.products : [],
        productCategoryCodes: Array.isArray(catalogData.productCategoryCodes) ? catalogData.productCategoryCodes : [],
      });
      setOffers(Array.isArray(offerData) ? offerData : []);
    } catch (reason) {
      setError(reason.message || 'ذخیره قیمت و موجودی محصول ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="workspace producer-workspace">
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><Package size={20}/></span><div><strong>دهات</strong><small>فضای مستقل تولیدکنندگان</small></div></div>
        <div className="top-actions">
          <button className="portal-home" onClick={onBack}><ArrowRight size={16}/> محیط‌های کاری مجاز</button>
          <button className="ghost" onClick={load} disabled={busy} title="بروزرسانی"><RefreshCw size={17}/></button>
          <button className="ghost" onClick={onLogout} title="خروج">خروج</button>
        </div>
      </header>

      <section className="producer-workspace-hero">
        <div>
          <span className="eyebrow">PRODUCER WORKSPACE · SERVICE PROVIDERS</span>
          <h1>مدیریت محصولات، قیمت و موجودی</h1>
          <p>{organization?.name || 'سازمان تولیدکننده'} · کد سازمان: {organization?.code || '—'}</p>
        </div>
        <div className="producer-workspace-icon"><Boxes size={34}/></div>
      </section>

      {error && <div className="alert">{error}</div>}
      {message && <div className="notice">{message}</div>}

      <section className="panel producer-categories-panel">
        <div className="section-title">
          <div><h2>دسته‌بندی‌های مجاز عرضه</h2><p>فقط دسته‌بندی‌های تأییدشده در درخواست صلاحیت تولیدکننده قابل استفاده هستند.</p></div>
          <ShieldCheck size={21}/>
        </div>
        <div className="producer-category-chips">
          {catalog.categories.filter(category => category.approved).map(category => <span key={category.code}>{category.name}<small>{category.code}</small></span>)}
          {!catalog.categories.length && <p className="empty">دسته‌بندی مجاز فعالی در کاتالوگ مرکزی پیدا نشد.</p>}
        </div>
      </section>

      <div className="producer-workspace-grid">
        <section className="panel producer-offer-form-panel">
          <div className="section-title"><div><h2>ثبت یا ویرایش عرضه محصول</h2><p>محصول مرجع را انتخاب کنید و قیمت و موجودی فیزیکی را وارد کنید.</p></div><Package size={21}/></div>
          <form className="producer-offer-form" onSubmit={save}>
            <label>دسته‌بندی مجاز
              <select value={form.categoryCode} onChange={event => {
                const categoryCode = event.target.value;
                const product = catalog.products.find(item => item.categoryCode === categoryCode);
                setForm(current => ({ ...current, categoryCode, coreProductId: product?.id ?? '', priceAmount: '', physicalQuantity: '' }));
              }}>
                <option value="">انتخاب دسته‌بندی</option>
                {catalog.categories.map(category => <option key={category.code} value={category.code}>{'　'.repeat(Math.max(0, category.level - 1))}{category.name}</option>)}
              </select>
            </label>
            <label>محصول از کاتالوگ دهات
              <select value={form.coreProductId} onChange={event => chooseProduct(event.target.value)} disabled={!visibleProducts.length}>
                <option value="">انتخاب محصول</option>
                {visibleProducts.map(product => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
              </select>
            </label>
            {selectedProduct && <div className="producer-selected-product"><span>واحد پایه محصول</span><strong>{selectedProduct.baseUnitCode || 'تعریف نشده'}</strong></div>}
            <label>قیمت هر واحد (ریال)
              <input required type="number" min="1" step="1" value={form.priceAmount} onChange={event => setForm(current => ({ ...current, priceAmount: event.target.value }))} placeholder="مثلاً 1250000"/>
            </label>
            <label>موجودی فیزیکی
              <input required type="number" min="0" step="0.000001" value={form.physicalQuantity} onChange={event => setForm(current => ({ ...current, physicalQuantity: event.target.value }))} placeholder="مقدار موجود در انبار یا محل تولید"/>
            </label>
            <button className="primary" disabled={busy || !form.coreProductId || !form.priceAmount || form.physicalQuantity === ''}>
              <Save size={16}/>{busy ? 'در حال ذخیره...' : 'ذخیره قیمت و موجودی'}
            </button>
          </form>
          {!catalog.products.length && <p className="producer-catalog-hint">در دسته‌بندی‌های مجاز، محصول منتشرشده‌ای در کاتالوگ مرکزی وجود ندارد. ابتدا محصول مرجع باید در کاتالوگ دهات تعریف و منتشر شود.</p>}
        </section>

        <section className="panel producer-offers-panel">
          <div className="section-title"><div><h2>محصولات و موجودی ثبت‌شده</h2><p>{offers.length.toLocaleString('fa-IR')} عرضه ثبت‌شده برای این سازمان</p></div><Boxes size={21}/></div>
          {offers.length ? (
            <div className="producer-offers-table-wrap">
              <table className="producer-offers-table">
                <thead><tr><th>محصول</th><th>قیمت واحد (ریال)</th><th>موجودی فیزیکی</th><th>رزروشده</th><th>قابل عرضه</th><th>عملیات</th></tr></thead>
                <tbody>{offers.map(offer => <tr key={offer._id}>
                  <td><strong>{offer.productName}</strong><small>{offer.categoryName} · {offer.productSku}</small></td>
                  <td>{formatNumber(offer.priceAmount)}</td>
                  <td>{formatNumber(offer.physicalQuantity)} {offer.unitCode}</td>
                  <td>{formatNumber(offer.reservedQuantity)} {offer.unitCode}</td>
                  <td>{formatNumber(offer.availableQuantity)} {offer.unitCode}</td>
                  <td><button className="secondary small" onClick={() => editOffer(offer)}>ویرایش</button></td>
                </tr>)}</tbody>
              </table>
              <div className="producer-offers-mobile">{offers.map(offer => <article key={offer._id}>
                <strong>{offer.productName}</strong><small>{offer.categoryName} · {offer.productSku}</small>
                <div><span>قیمت واحد</span><b>{formatNumber(offer.priceAmount)} ریال</b></div>
                <div><span>موجودی فیزیکی</span><b>{formatNumber(offer.physicalQuantity)} {offer.unitCode}</b></div>
                <div><span>رزروشده</span><b>{formatNumber(offer.reservedQuantity)} {offer.unitCode}</b></div>
                <div><span>قابل عرضه</span><b>{formatNumber(offer.availableQuantity)} {offer.unitCode}</b></div>
                <button className="secondary small" onClick={() => editOffer(offer)}>ویرایش</button>
              </article>)}</div>
            </div>
          ) : <p className="empty">هنوز محصولی برای عرضه ثبت نشده است.</p>}
        </section>
      </div>
      <footer>سامانه مستقل سرویس‌دهندگان دهات · کاتالوگ مرجع از هسته مرکزی · قیمت و موجودی در پایگاه داده سرویس‌دهندگان</footer>
    </main>
  );
}
