import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, Boxes, Check, ChevronLeft, Package, RefreshCw, Save,
  Search, ShieldCheck, Warehouse, CircleDollarSign,
} from 'lucide-react';
import { api } from '../lib/api';

const formatNumber = value => Number(value ?? 0).toLocaleString('fa-IR');
const normalizeCode = value => String(value ?? '').trim().toUpperCase();

function productsForCategory(categories, products, categoryCode) {
  const selected = categories.find(item => normalizeCode(item.code) === normalizeCode(categoryCode));
  if (!selected) return [];
  const allowedIds = new Set(
    categories
      .filter(item => String(item.id) === String(selected.id) ||
        (Array.isArray(item.ancestorIds) && item.ancestorIds.map(String).includes(String(selected.id))))
      .map(item => String(item.id)),
  );
  return products.filter(product =>
    allowedIds.has(String(product.categoryId ?? '')) ||
    normalizeCode(product.categoryCode) === normalizeCode(selected.code),
  );
}

export default function ProducerWorkspace({ token, organization, onBack, onLogout }) {
  const organizationId = organization?.id;
  const [catalog, setCatalog] = useState({ categories: [], products: [], productCategoryCodes: [] });
  const [offers, setOffers] = useState([]);
  const [form, setForm] = useState({ categoryCode: '', coreProductId: '', priceAmount: '', physicalQuantity: '' });
  const [productSearch, setProductSearch] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    if (!organizationId) return;
    setCatalogLoading(true);
    setError('');
    try {
      const [catalogData, offerData] = await Promise.all([
        api('/producer-offers/me/catalog?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me?organizationId=' + encodeURIComponent(organizationId), { token }),
      ]);
      const nextCatalog = {
        categories: Array.isArray(catalogData.categories) ? catalogData.categories : [],
        products: Array.isArray(catalogData.products) ? catalogData.products : [],
        productCategoryCodes: Array.isArray(catalogData.productCategoryCodes) ? catalogData.productCategoryCodes : [],
      };
      const nextOffers = Array.isArray(offerData) ? offerData : [];
      setCatalog(nextCatalog);
      setOffers(nextOffers);
      setForm(current => {
        const categoryCode = nextCatalog.categories.some(item => normalizeCode(item.code) === normalizeCode(current.categoryCode))
          ? current.categoryCode : (nextCatalog.categories[0]?.code ?? '');
        const matchingProducts = productsForCategory(nextCatalog.categories, nextCatalog.products, categoryCode);
        const product = matchingProducts.find(item => item.id === current.coreProductId) ?? matchingProducts[0];
        const existing = nextOffers.find(item => item.coreProductId === product?.id);
        return {
          ...current,
          categoryCode,
          coreProductId: product?.id ?? '',
          priceAmount: existing ? String(existing.priceAmount) : (product?.id === current.coreProductId ? current.priceAmount : ''),
          physicalQuantity: existing ? String(existing.physicalQuantity) : (product?.id === current.coreProductId ? current.physicalQuantity : ''),
        };
      });
    } catch (reason) {
      setError(reason.message || 'دریافت کاتالوگ و موجودی تولیدکننده ناموفق بود.');
    } finally {
      setCatalogLoading(false);
    }
  }

  useEffect(() => { load(); }, [organizationId, token]);

  const visibleProducts = useMemo(
    () => productsForCategory(catalog.categories, catalog.products, form.categoryCode),
    [catalog.categories, catalog.products, form.categoryCode],
  );
  const filteredProducts = useMemo(() => {
    const term = productSearch.trim().toLocaleLowerCase();
    if (!term) return visibleProducts;
    return visibleProducts.filter(item =>
      [item.name, item.title, item.sku, item.categoryName]
        .some(value => String(value ?? '').toLocaleLowerCase().includes(term)),
    );
  }, [visibleProducts, productSearch]);
  const selectedProduct = catalog.products.find(item => item.id === form.coreProductId) ?? null;
  const selectedCategory = catalog.categories.find(item => normalizeCode(item.code) === normalizeCode(form.categoryCode)) ?? null;
  const registeredCount = offers.length;
  const availableCount = offers.reduce((sum, item) => sum + Math.max(0, Number(item.physicalQuantity) - Number(item.reservedQuantity)), 0);

  function chooseProduct(coreProductId) {
    const existing = offers.find(item => item.coreProductId === coreProductId);
    setForm(current => ({
      ...current,
      coreProductId,
      priceAmount: existing ? String(existing.priceAmount) : '',
      physicalQuantity: existing ? String(existing.physicalQuantity) : '',
    }));
  }

  function chooseCategory(categoryCode) {
    const nextProducts = productsForCategory(catalog.categories, catalog.products, categoryCode);
    const product = nextProducts[0];
    const existing = offers.find(item => item.coreProductId === product?.id);
    setProductSearch('');
    setForm(current => ({
      ...current,
      categoryCode,
      coreProductId: product?.id ?? '',
      priceAmount: existing ? String(existing.priceAmount) : '',
      physicalQuantity: existing ? String(existing.physicalQuantity) : '',
    }));
  }

  function editOffer(offer) {
    setProductSearch('');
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
    if (!Number.isSafeInteger(Number(form.priceAmount)) || Number(form.priceAmount) < 1) {
      setError('قیمت باید عدد صحیح و بزرگ‌تر از صفر باشد.');
      return;
    }
    if (!Number.isFinite(Number(form.physicalQuantity)) || Number(form.physicalQuantity) < 0) {
      setError('موجودی فیزیکی را به‌درستی وارد کنید.');
      return;
    }
    setSaving(true);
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
      await load();
    } catch (reason) {
      setError(reason.message || 'ذخیره قیمت و موجودی محصول ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="workspace producer-workspace">
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><Package size={20}/></span><div><strong>دهات</strong><small>فضای مستقل تولیدکنندگان</small></div></div>
        <div className="top-actions">
          <button className="portal-home" onClick={onBack}><ArrowRight size={16}/> محیط‌های کاری مجاز</button>
          <button className="ghost" onClick={load} disabled={catalogLoading || saving} title="بروزرسانی"><RefreshCw size={17}/></button>
          <button className="ghost" onClick={onLogout} title="خروج">خروج</button>
        </div>
      </header>

      <section className="producer-workspace-hero">
        <div>
          <span className="eyebrow">PRODUCER WORKSPACE</span>
          <h1>مدیریت محصولات، قیمت و موجودی</h1>
          <p>{organization?.name || 'سازمان تولیدکننده'} · کد سازمان: {organization?.code || '—'}</p>
        </div>
        <div className="producer-workspace-icon"><Boxes size={34}/></div>
      </section>

      <div className="producer-overview-stats">
        <article><span className="producer-stat-icon"><ShieldCheck size={18}/></span><div><strong>{formatNumber(catalog.categories.filter(item => item.approved).length)}</strong><small>دسته‌بندی مجاز</small></div></article>
        <article><span className="producer-stat-icon"><Package size={18}/></span><div><strong>{formatNumber(catalog.products.length)}</strong><small>محصول مرجع قابل عرضه</small></div></article>
        <article><span className="producer-stat-icon"><Warehouse size={18}/></span><div><strong>{formatNumber(registeredCount)}</strong><small>عرضه ثبت‌شده</small></div></article>
        <article><span className="producer-stat-icon"><Boxes size={18}/></span><div><strong>{formatNumber(availableCount)}</strong><small>مجموع موجودی قابل عرضه</small></div></article>
      </div>

      {error && <div className="alert producer-feedback"><span>{error}</span><button type="button" onClick={() => setError('')}>بستن</button></div>}
      {message && <div className="notice producer-feedback"><span>{message}</span><button type="button" onClick={() => setMessage('')}>بستن</button></div>}

      <section className="panel producer-categories-panel">
        <div className="section-title">
          <div><h2>دسته‌بندی‌های مجاز عرضه</h2><p>دسته‌بندی‌های تأییدشده و تمام زیرشاخه‌های آن‌ها برای انتخاب محصول در دسترس هستند.</p></div>
          <ShieldCheck size={21}/>
        </div>
        <div className="producer-category-chips">
          {catalog.categories.filter(category => category.approved).map(category => <span key={category.code}>{category.name}<small>{category.code}</small></span>)}
          {!catalog.categories.length && <p className="empty">{catalogLoading ? 'در حال دریافت دسته‌بندی‌ها...' : 'دسته‌بندی مجاز فعالی در کاتالوگ مرکزی پیدا نشد.'}</p>}
        </div>
      </section>

      <div className="producer-workspace-grid">
        <section className="panel producer-offer-form-panel">
          <div className="section-title">
            <div><h2>ثبت یا ویرایش عرضه محصول</h2><p>محصول مرجع را انتخاب کنید و قیمت و موجودی فیزیکی را ثبت کنید.</p></div>
            <Package size={21}/>
          </div>
          <form className="producer-offer-form producer-offer-form-enhanced" onSubmit={save}>
            <label>دسته‌بندی مجاز
              <select value={form.categoryCode} onChange={event => chooseCategory(event.target.value)} disabled={catalogLoading || !catalog.categories.length}>
                <option value="">انتخاب دسته‌بندی</option>
                {catalog.categories.map(category => <option key={category.code} value={category.code}>{'　'.repeat(Math.max(0, category.level - 1))}{category.name}</option>)}
              </select>
            </label>

            <div className="producer-product-picker">
              <div className="producer-product-picker-heading">
                <div><strong>انتخاب محصول از کاتالوگ دهات</strong><small>{selectedCategory ? `محصولات دسته «${selectedCategory.name}» و زیرشاخه‌ها` : 'ابتدا دسته‌بندی را انتخاب کنید'}</small></div>
                <span>{formatNumber(visibleProducts.length)} محصول</span>
              </div>
              <label className="producer-product-search">
                <Search size={17}/>
                <input value={productSearch} onChange={event => setProductSearch(event.target.value)} placeholder="جستجو در نام یا کد محصول..." disabled={!visibleProducts.length}/>
              </label>
              {catalogLoading ? (
                <div className="producer-product-empty"><RefreshCw size={22}/><strong>در حال دریافت محصولات...</strong><small>کاتالوگ مرکزی دهات در حال بارگذاری است.</small></div>
              ) : filteredProducts.length ? (
                <div className="producer-product-grid">
                  {filteredProducts.map(product => {
                    const active = product.id === form.coreProductId;
                    return (
                      <button type="button" key={product.id} className={`producer-product-card${active ? ' selected' : ''}`} onClick={() => chooseProduct(product.id)}>
                        <span className="producer-product-image">
                          <Package size={25}/>
                          {product.imageUrl && <img src={product.imageUrl} alt="" onError={event => { event.currentTarget.style.display = 'none'; }}/>}
                          {active && <i><Check size={14}/></i>}
                        </span>
                        <span className="producer-product-info"><strong>{product.name}</strong><small>{product.categoryName || 'دسته‌بندی محصول'}</small></span>
                        <span className="producer-product-meta"><small>{product.sku || 'بدون کد کالا'}</small><b>{product.baseUnitCode || 'واحد نامشخص'}</b></span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="producer-product-empty">
                  <Package size={25}/>
                  <strong>{visibleProducts.length && productSearch ? 'محصولی با این عبارت پیدا نشد' : 'محصولی برای این دسته‌بندی ثبت نشده است'}</strong>
                  <small>{visibleProducts.length && productSearch ? 'عبارت جستجو را تغییر دهید.' : 'محصولات منتشرشده در دسته‌بندی انتخابی و زیرشاخه‌های آن نمایش داده می‌شوند. اگر فهرست خالی است، محصول مرجع باید در کاتالوگ مرکزی دهات منتشر شده باشد.'}</small>
                </div>
              )}
            </div>

            {selectedProduct && (
              <div className="producer-selected-product producer-selected-product-enhanced">
                <span className="producer-selected-product-icon"><Check size={17}/></span>
                <div><small>محصول انتخاب‌شده</small><strong>{selectedProduct.name}</strong><span>{selectedProduct.sku} · واحد پایه: {selectedProduct.baseUnitCode || 'تعریف نشده'}</span></div>
              </div>
            )}

            <div className="producer-price-stock-grid">
              <label><span><CircleDollarSign size={15}/> قیمت هر واحد (ریال)</span>
                <div className="producer-input-with-unit"><input required type="number" min="1" step="1" value={form.priceAmount} onChange={event => setForm(current => ({ ...current, priceAmount: event.target.value }))} placeholder="مثلاً 1250000"/><small>ریال</small></div>
              </label>
              <label><span><Warehouse size={15}/> موجودی فیزیکی</span>
                <div className="producer-input-with-unit"><input required type="number" min="0" step="0.000001" value={form.physicalQuantity} onChange={event => setForm(current => ({ ...current, physicalQuantity: event.target.value }))} placeholder="مقدار موجود در انبار یا محل تولید"/><small>{selectedProduct?.baseUnitCode || 'واحد'}</small></div>
              </label>
            </div>
            <button className="primary producer-save-button" disabled={saving || catalogLoading || !form.coreProductId || !form.priceAmount || form.physicalQuantity === ''}>
              <Save size={17}/>{saving ? 'در حال ذخیره...' : 'ذخیره قیمت و موجودی'}
            </button>
          </form>
          {!catalogLoading && !catalog.products.length && <p className="producer-catalog-hint">در دسته‌بندی‌های مجاز، محصول منتشرشده‌ای در کاتالوگ مرکزی وجود ندارد. ابتدا محصول مرجع باید در کاتالوگ دهات تعریف و منتشر شود.</p>}
        </section>

        <section className="panel producer-offers-panel">
          <div className="section-title"><div><h2>محصولات و موجودی ثبت‌شده</h2><p>{formatNumber(offers.length)} عرضه ثبت‌شده برای این سازمان</p></div><Boxes size={21}/></div>
          {offers.length ? (
            <div className="producer-offers-table-wrap">
              <table className="producer-offers-table">
                <thead><tr><th>محصول</th><th>قیمت واحد (ریال)</th><th>موجودی فیزیکی</th><th>موجودی آزاد</th><th>عملیات</th></tr></thead>
                <tbody>{offers.map(offer => <tr key={offer._id}>
                  <td><strong>{offer.productName}</strong><small>{offer.categoryName} · {offer.productSku}</small></td>
                  <td>{formatNumber(offer.priceAmount)}</td>
                  <td>{formatNumber(offer.physicalQuantity)} {offer.unitCode}</td>
                  <td>{formatNumber(offer.availableQuantity ?? Math.max(0, Number(offer.physicalQuantity) - Number(offer.reservedQuantity)))} {offer.unitCode}</td>
                  <td><button className="secondary small" onClick={() => editOffer(offer)}>ویرایش</button></td>
                </tr>)}</tbody>
              </table>
              <div className="producer-offers-mobile">{offers.map(offer => <article key={offer._id}>
                <strong>{offer.productName}</strong><small>{offer.categoryName} · {offer.productSku}</small>
                <div><span>قیمت واحد</span><b>{formatNumber(offer.priceAmount)} ریال</b></div>
                <div><span>موجودی فیزیکی</span><b>{formatNumber(offer.physicalQuantity)} {offer.unitCode}</b></div>
                <div><span>موجودی آزاد</span><b>{formatNumber(offer.availableQuantity ?? Math.max(0, Number(offer.physicalQuantity) - Number(offer.reservedQuantity)))} {offer.unitCode}</b></div>
                <button className="secondary small" onClick={() => editOffer(offer)}>ویرایش</button>
              </article>)}</div>
            </div>
          ) : <div className="producer-empty-offers"><Boxes size={28}/><strong>هنوز عرضه‌ای ثبت نشده است</strong><p>پس از انتخاب محصول و ثبت قیمت و موجودی، اطلاعات آن در این بخش نمایش داده می‌شود.</p></div>}
        </section>
      </div>
      <footer>سامانه مستقل سرویس‌دهندگان دهات · کاتالوگ مرجع از هسته مرکزی · قیمت و موجودی فیزیکی در پایگاه داده سرویس‌دهندگان ثبت می‌شود. اتصال رزرو و کسر خودکار موجودی به گردش سفارش، مرحله تکمیلی مستقلی است.</footer>
    </main>
  );
}
