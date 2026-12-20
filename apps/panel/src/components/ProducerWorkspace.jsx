import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, ArrowUpFromLine, BadgeCheck, Banknote, BarChart3,
  Boxes, Check, ChevronDown, ChevronLeft, CircleDollarSign, ClipboardList, Clock3, Eye, History,
  LayoutDashboard, LogOut, Menu, Package, Plus, RefreshCw, RotateCcw, Save, Search, ShieldCheck,
  SlidersHorizontal, HelpCircle, Truck, UserRound, Wallet, Warehouse, X,
} from 'lucide-react';
import { api, coreApi } from '../lib/api';
import ProducerDispatch from './ProducerDispatch';
import RoleNavigation from './RoleNavigation';
import HelpDialog from './HelpDialog';
import ProducerCatalogRequests from './ProducerCatalogRequests';

const PRODUCER_QUALITY_OPTIONS = Object.freeze([
  { code: '1', label: 'کیفیت عالی', sortOrder: 1, isActive: true },
  { code: '2', label: 'کیفیت خوب', sortOrder: 2, isActive: true },
  { code: '3', label: 'کیفیت متوسط', sortOrder: 3, isActive: true },
  { code: '4', label: 'مخصوص آبگیری', sortOrder: 4, isActive: true },
]);

const SECONDARY_SELLING_UNIT_OPTIONS = Object.freeze([
  { value: 'جعبه', label: 'جعبه' },
  { value: 'کارتن', label: 'کارتن' },
  { value: 'سبد', label: 'سبد' },
  { value: 'صندوق', label: 'صندوق' },
  { value: 'کیسه', label: 'کیسه' },
  { value: 'گونی', label: 'گونی' },
  { value: 'بسته', label: 'بسته' },
  { value: 'پالت', label: 'پالت' },
  { value: 'سینی', label: 'سینی' },
  { value: 'ظرف', label: 'ظرف' },
  { value: 'شانه', label: 'شانه' },
  { value: 'عدد', label: 'عدد' },
  { value: 'بطری', label: 'بطری' },
  { value: 'بشکه', label: 'بشکه' },
]);

const formatNumber = value => Number(value ?? 0).toLocaleString('fa-IR', { maximumFractionDigits: 3 });
const formatRatio = value => Number(value ?? 0).toLocaleString('fa-IR', { maximumFractionDigits: 6 });
const formatPercent = value => Number(value ?? 0).toLocaleString('fa-IR', { maximumFractionDigits: 2 });
const wholesaleThresholdsForUnit = unitCode => {
  const unit = String(unitCode ?? '').trim().toLowerCase();
  const kilogramsPerBaseUnit = { kg: 1, kilogram: 1, kilograms: 1, g: 0.001, gram: 0.001, grams: 0.001, ton: 1000, tonne: 1000, tonnes: 1000, t: 1000 };
  const kgPerUnit = kilogramsPerBaseUnit[unit];
  return kgPerUnit ? [100 / kgPerUnit, 1000 / kgPerUnit] : [100, 1000];
};
const getBulkPriceSummary = (stock, unitCode) => {
  const [firstThreshold, secondThreshold] = wholesaleThresholdsForUnit(unitCode);
  const basePrice = Number(stock?.priceAmount ?? 0);
  const firstDiscount = Number(stock?.bulkDiscount100Percent ?? 10);
  const secondDiscount = Number(stock?.bulkDiscount1000Percent ?? 20);
  const rows = [];
  if (firstDiscount > 0) rows.push(`از ${formatNumber(firstThreshold)} ${unitCode}: ${formatNumber(Math.ceil(basePrice * (100 - firstDiscount) / 100))} ریال (${formatPercent(firstDiscount)}٪ تخفیف)`);
  if (secondDiscount > 0) rows.push(`از ${formatNumber(secondThreshold)} ${unitCode}: ${formatNumber(Math.ceil(basePrice * (100 - secondDiscount) / 100))} ریال (${formatPercent(secondDiscount)}٪ تخفیف)`);
  return rows.join(' · ');
};
const normalizeIntegerInput = value => String(value ?? '')
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  .replace(/[^\d]/g, '');
function canConfirmPickup(order, meta) {
  return order?.shippingMethod === 'customer_pickup'
    && meta?.paymentStatus === 'paid'
    && ['ready_for_dispatch', 'in_fulfillment'].includes(meta.orderStatus)
    && ['ready', 'fulfilled'].includes(meta.fulfillmentStatus)
    && !['requested', 'approved', 'processing', 'partially_refunded', 'refunded'].includes(meta.refundStatus);
}

function PickupConfirmation({ token, organizationId, orderCode, onConfirmed }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  async function confirm(event) {
    event.preventDefault();
    if (busy || confirmed || code.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      const path = '/member/logistics/seller-orders/' + encodeURIComponent(orderCode)
        + '/pickup/confirm?organizationId=' + encodeURIComponent(organizationId);
      await coreApi(path, token, { method: 'POST', body: { code } });
      setConfirmed(true);
      setCode('');
    } catch (reason) {
      setError(reason.message || 'ثبت تحویل حضوری ناموفق بود.');
      return;
    } finally {
      setBusy(false);
    }
    await onConfirmed();
  }

  return <section className="dispatch-board">
    <h3>تأیید تحویل حضوری</h3>
    {confirmed ? <p role="status">تحویل حضوری ثبت شد.</p> : <form className="dispatch-code" onSubmit={confirm}>
      <label>کد ۶ رقمی مشتری
        <input type="text" dir="ltr" inputMode="numeric" autoComplete="off" required
          pattern="[0-9]{6}" maxLength={6} value={code} disabled={busy}
          onChange={event => setCode(normalizeIntegerInput(event.target.value).slice(0, 6))}/>
      </label>
      <button className="primary small" disabled={busy || code.length !== 6}>
        {busy ? 'در حال ثبت…' : 'ثبت تحویل'}
      </button>
    </form>}
    {error && <p className="dispatch-alert error" role="alert">{error}</p>}
  </section>;
}

const formatGroupedInteger = value => normalizeIntegerInput(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const formatMoney = (value, currency = 'IRR') => Number(value ?? 0).toLocaleString('fa-IR') + ' ' + currency;
const normalizeCode = value => String(value ?? '').trim().toUpperCase();
const makeIdempotencyKey = prefix => prefix + ':' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 10);
const findOfferQualityStock = (offer, qualityCode) => (
  Array.isArray(offer?.qualityStocks)
    ? offer.qualityStocks.find(stock => String(stock.qualityCode) === String(qualityCode))
    : null
) ?? null;
const defaultOfferQualityCode = offer => (
  PRODUCER_QUALITY_OPTIONS.find(option => findOfferQualityStock(offer, option.code))?.code ?? '1'
);
const getOfferQualityFormValues = (offer, qualityCode) => {
  const stock = findOfferQualityStock(offer, qualityCode);
  return {
    qualityCode,
    priceAmount: stock ? String(stock.priceAmount ?? '') : '',
    physicalQuantity: stock ? String(stock.physicalQuantity ?? 0) : '',
    bulkDiscount100Percent: String(stock?.bulkDiscount100Percent ?? 10),
    bulkDiscount1000Percent: String(stock?.bulkDiscount1000Percent ?? 20),
  };
};
const getOfferSecondaryRatio = offer => {
  const numerator = Number(offer?.secondaryToBaseNumerator);
  const denominator = Number(offer?.secondaryToBaseDenominator);
  return numerator > 0 && denominator > 0 ? numerator / denominator : 0;
};
const getQualityAvailableQuantity = stock => {
  const physical = Number(stock?.physicalQuantity ?? 0);
  const reserved = Number(stock?.reservedQuantity ?? 0);
  return Math.max(0, Number(stock?.availableQuantity ?? (physical - reserved)));
};
const getQualityReservedQuantity = stock => {
  const physical = Number(stock?.physicalQuantity ?? 0);
  return Math.max(0, Number(stock?.reservedQuantity ?? (physical - getQualityAvailableQuantity(stock))));
};
const getOfferAvailableQuantity = offer => {
  const qualityStocks = Array.isArray(offer?.qualityStocks) ? offer.qualityStocks : [];
  if (qualityStocks.length) {
    return qualityStocks.reduce((total, stock) => total + getQualityAvailableQuantity(stock), 0);
  }
  return Math.max(0, Number(offer?.availableQuantity ?? (
    Number(offer?.physicalQuantity ?? 0) - Number(offer?.reservedQuantity ?? 0)
  )));
};
const getOfferUnitFormValues = offer => ({
  secondaryUnitCode: String(offer?.secondaryUnitCode ?? ''),
  secondaryToBaseRatio: getOfferSecondaryRatio(offer) > 0 ? String(getOfferSecondaryRatio(offer)) : '',
});

const orderStatusLabels = {
  pending_acceptance: 'در انتظار تأیید فروشنده',
  accepted: 'تأیید شده',
  rejected: 'رد شده',
  preparing: 'در حال آماده‌سازی',
  ready_for_dispatch: 'آماده تحویل به راننده',
  in_fulfillment: 'در مسیر تحویل',
  partially_delivered: 'تحویل بخشی از سفارش',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
  return_requested: 'درخواست مرجوعی',
  returned: 'مرجوع شده',
  closed: 'بسته شده',
};
const paymentStatusLabels = {
  pending: 'در انتظار پرداخت',
  authorized: 'تأیید اولیه پرداخت',
  partially_paid: 'پرداخت جزئی',
  paid: 'پرداخت‌شده',
  failed: 'پرداخت ناموفق',
  cancelled: 'پرداخت لغوشده',
  partially_refunded: 'بازپرداخت جزئی',
  refunded: 'بازپرداخت‌شده',
};
const producerSettlementLabels = { pending: 'در انتظار تسویه مالی', posted: 'تسویه‌شده', not_applicable: 'نیازمند بررسی مالی' };
const shipmentStatusLabels = {
  not_ready: 'آماده ارسال نیست',
  ready: 'آماده ارسال',
  assigned: 'راننده تخصیص‌یافته',
  picked_up: 'تحویل راننده شده',
  in_transit: 'در مسیر',
  partially_delivered: 'تحویل جزئی',
  delivered: 'تحویل نهایی',
  failed: 'ارسال ناموفق',
  cancelled: 'ارسال لغوشده',
  returned: 'مرجوع شده',
};
const movementStatusLabels = { pending: 'در انتظار تکمیل', completed: 'ثبت‌شده', failed: 'ناموفق' };
const movementLabels = {
  opening: 'موجودی افتتاحیه',
  receipt: 'ورود کالا',
  adjustment_in: 'اصلاح افزایشی',
  adjustment_out: 'اصلاح کاهشی',
  damage: 'ضایعات و کسری',
  return_in: 'ورود کالای مرجوعی',
  order_reservation: 'رزرو سفارش',
  reservation_release: 'آزادسازی رزرو',
  order_dispatch: 'تحویل به راننده',
};
const movementOptions = [
  ['receipt', 'ورود کالا به انبار'],
  ['adjustment_in', 'اصلاح افزایشی موجودی'],
  ['adjustment_out', 'اصلاح کاهشی موجودی'],
  ['damage', 'ثبت ضایعات یا کسری'],
  ['return_in', 'ورود کالای مرجوعی'],
];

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

function orderBuyer(order) {
  const snapshot = order?.buyerSnapshot ?? {};
  return snapshot.displayName || snapshot.name || snapshot.fullName || snapshot.organizationName || snapshot.phone || 'مشتری بازارگاه';
}

function orderDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('fa-IR');
}

export default function ProducerWorkspace({ token, organization, organizations, onSelectOrganization, roles, onSelectRole, onOpenPermissions, onLogout }) {
  const organizationId = organization?.id;
  const [catalog, setCatalog] = useState({ categories: [], products: [], productCategoryCodes: [] });
  const [offers, setOffers] = useState([]);
  const [expandedOfferId, setExpandedOfferId] = useState(null);
  const [orders, setOrders] = useState([]);
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [movements, setMovements] = useState([]);
  const [priceBatches, setPriceBatches] = useState([]);
  const [form, setForm] = useState({ categoryCode: '', coreProductId: '', priceAmount: '', physicalQuantity: '', qualityCode: '1', secondaryUnitCode: '', secondaryToBaseRatio: '', bulkDiscount100Percent: '10', bulkDiscount1000Percent: '20' });
  const [productSearch, setProductSearch] = useState('');
  const [offerSearch, setOfferSearch] = useState('');
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('all');
  const [offerFormOpen, setOfferFormOpen] = useState(false);
  const [movementFormOpen, setMovementFormOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showOfferHelp, setShowOfferHelp] = useState(false);
  const [offerFormFeedback, setOfferFormFeedback] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState([]);
  const operationKeysRef = useRef({});
  const [orderFilter, setOrderFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderHistoryOpen, setOrderHistoryOpen] = useState(false);
  useEffect(()=>{if(selectedOrder?.order?.orderCode) requestAnimationFrame(()=>document.getElementById('producer-order-detail')?.scrollIntoView({behavior:'smooth',block:'start'}));},[selectedOrder?.order?.orderCode]);
  const [priceFactor, setPriceFactor] = useState('1.05');
  const [priceApplying, setPriceApplying] = useState(false);
  const [movementForm, setMovementForm] = useState({ coreProductId: '', movementType: 'receipt', quantity: '', qualityCode: '1', reason: '' });
  const [movementSaving, setMovementSaving] = useState(false);
  const [withdrawalForm, setWithdrawalForm] = useState({ amountMinor: '', destination: '', customerNote: '' });
  const [withdrawalSaving, setWithdrawalSaving] = useState(false);

  function getOperationKey(operation, prefix) {
    if (operationKeysRef.current[operation]) return operationKeysRef.current[operation];
    const key = makeIdempotencyKey(prefix);
    operationKeysRef.current[operation] = key;
    return key;
  }

  function clearOperationKey(operation) {
    delete operationKeysRef.current[operation];
  }

  async function load() {
    if (!organizationId) return;
    setCatalogLoading(true);
    setError('');
    setWarnings([]);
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
        const qualityCode = product?.id === current.coreProductId
          ? current.qualityCode
          : defaultOfferQualityCode(existing);
        return {
          ...current,
          categoryCode,
          coreProductId: product?.id ?? '',
          ...getOfferQualityFormValues(existing, qualityCode),
          ...getOfferUnitFormValues(existing),
        };
      });

      const extra = await Promise.allSettled([
        api('/producer-offers/me/orders?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me/wallet/transactions?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me/prices/batches?organizationId=' + encodeURIComponent(organizationId), { token }),
      ]);
      const nextWarnings = [];
      if (extra[0].status === 'fulfilled') {
        const rows = Array.isArray(extra[0].value?.items) ? extra[0].value.items : [];
        setOrders(rows);
      } else {
        setOrders([]);
        nextWarnings.push('دریافت سفارش‌های بازارگاه ناموفق بود: ' + (extra[0].reason?.message || 'خطای ارتباط'));
      }
      if (extra[1].status === 'fulfilled') {
        setWallet(extra[1].value?.wallet ?? null);
        setTransactions(Array.isArray(extra[1].value?.transactions) ? extra[1].value.transactions : []);
        setWithdrawals(Array.isArray(extra[1].value?.withdrawals) ? extra[1].value.withdrawals : []);
      } else {
        setWallet(null);
        setTransactions([]);
        setWithdrawals([]);
        nextWarnings.push('دریافت کیف پول و گردش حساب ناموفق بود: ' + (extra[1].reason?.message || 'خطای ارتباط'));
      }
      if (extra[2].status === 'fulfilled') {
        setPriceBatches(Array.isArray(extra[2].value) ? extra[2].value : []);
      } else {
        setPriceBatches([]);
        nextWarnings.push('دریافت سوابق قیمت‌گذاری گروهی ناموفق بود.');
      }

      try {
        const history = await api('/producer-offers/me/inventory/movements?organizationId=' + encodeURIComponent(organizationId) + '&limit=100', { token });
        setMovements(Array.isArray(history) ? history : []);
      } catch (reason) {
        setMovements([]);
        nextWarnings.push('دریافت سوابق گردش انبار ناموفق بود: ' + (reason.message || 'خطای ارتباط'));
      }
      setWarnings(nextWarnings);
    } catch (reason) {
      setError(reason.message || 'دریافت کاتالوگ و موجودی تولیدکننده ناموفق بود.');
    } finally {
      setCatalogLoading(false);
    }
  }

  useEffect(() => { load(); }, [organizationId, token]);

  useEffect(() => {
    if (!organizationId) return undefined;
    const refreshOperations = async () => {
      const [orderResult, offerResult, historyResult] = await Promise.allSettled([
        api('/producer-offers/me/orders?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me?organizationId=' + encodeURIComponent(organizationId), { token }),
        api('/producer-offers/me/inventory/movements?organizationId=' + encodeURIComponent(organizationId) + '&limit=100', { token }),
      ]);
      if (orderResult.status === 'fulfilled') {
        const rows = Array.isArray(orderResult.value?.items) ? orderResult.value.items : [];
        setOrders(rows);
      }
      if (offerResult.status === 'fulfilled' && Array.isArray(offerResult.value)) setOffers(offerResult.value);
      if (historyResult.status === 'fulfilled' && Array.isArray(historyResult.value)) setMovements(historyResult.value);
      const orderCode = selectedOrder?.order?.orderCode;
      if (orderCode) {
        try {
          const detail = await api('/producer-offers/me/orders/' + encodeURIComponent(orderCode) + '?organizationId=' + encodeURIComponent(organizationId), { token });
          setSelectedOrder(detail);
        } catch { /* Keep the last readable order snapshot while the API is recovering. */ }
      }
    };
    const timer = window.setInterval(() => { void refreshOperations(); }, 30000);
    return () => window.clearInterval(timer);
  }, [organizationId, token, selectedOrder?.order?.orderCode]);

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
  const legacySecondaryUnitCode = form.secondaryUnitCode && !SECONDARY_SELLING_UNIT_OPTIONS.some(option => option.value === form.secondaryUnitCode)
    ? form.secondaryUnitCode : '';
  const selectedQualityOptions = selectedProduct?.qualityOptions?.length ? selectedProduct.qualityOptions : PRODUCER_QUALITY_OPTIONS;
  const movementProduct = catalog.products.find(item => item.id === movementForm.coreProductId) ?? null;
  const movementQualityOptions = movementProduct?.qualityOptions?.length ? movementProduct.qualityOptions : PRODUCER_QUALITY_OPTIONS;
  const activeMovementQualityOptions = movementQualityOptions;
  const movementSelectableQualityOptions = movementForm.movementType === 'receipt' ? activeMovementQualityOptions : movementQualityOptions;
  const selectedMovementOffer = offers.find(item => item.coreProductId === movementForm.coreProductId);
  const selectedMovementStocks = Array.isArray(selectedMovementOffer?.qualityStocks) && selectedMovementOffer.qualityStocks.length
    ? selectedMovementOffer.qualityStocks
    : Number(selectedMovementOffer?.physicalQuantity ?? 0) > 0
      ? [{ qualityCode: '0', qualityLabel: 'طبقه‌بندی‌نشده', physicalQuantity: selectedMovementOffer.physicalQuantity }]
      : [];
  const legacyMovementQualityOptions = selectedMovementStocks.filter(stock =>
    !PRODUCER_QUALITY_OPTIONS.some(option => option.code === String(stock.qualityCode)) && Number(stock.physicalQuantity) > 0,
  );
  const showLegacyMovementQualityOptions = ['adjustment_out', 'damage'].includes(movementForm.movementType);
  const selectedCategory = catalog.categories.find(item => normalizeCode(item.code) === normalizeCode(form.categoryCode)) ?? null;
  const inventoryQualityRows = offers.flatMap(offer => {
    const buckets = Array.isArray(offer.qualityStocks) && offer.qualityStocks.length
      ? offer.qualityStocks
      : [{ qualityCode: '0', qualityLabel: 'طبقه‌بندی‌نشده', physicalQuantity: offer.physicalQuantity, reservedQuantity: offer.reservedQuantity, availableQuantity: offer.availableQuantity }];
    return buckets.map(stock => ({ offer, stock }));
  });
  const matchesSearch = (values, query) => values.some(value => String(value ?? '').toLocaleLowerCase('fa').includes(query.trim().toLocaleLowerCase('fa')));
  const filteredOffers = offers.filter(offer => matchesSearch([offer.productName, offer.productSku, offer.categoryName], offerSearch));
  const filteredInventoryRows = inventoryQualityRows.filter(({ offer, stock }) => matchesSearch([offer.productName, offer.productSku, offer.categoryName, stock.qualityLabel], inventorySearch) && (inventoryFilter !== 'empty' || getQualityAvailableQuantity(stock) <= 0));
  const salesByQuality = useMemo(() => {
    const groups = new Map();
    for (const row of orders) {
      const status = row.meta?.orderStatus;
      if (!['delivered', 'partially_delivered'].includes(status)) continue;
      for (const item of row.items ?? []) {
        const quantityMilli = Number(item.quantityMilli ?? 0);
        const deliveredMilli = Number(item.deliveredQuantityMilli ?? (status === 'delivered' ? quantityMilli : 0));
        if (deliveredMilli <= 0) continue;
        const qualityCode = String(item.qualityCode ?? '0');
        const qualityLabel = String(item.qualityLabel ?? (qualityCode === '0' ? 'طبقه‌بندی‌نشده' : qualityCode));
        const currencyCode = String(row.order?.currencyCode ?? row.currencyCode ?? 'IRR');
        const key = String(item.sourceProductId ?? item.productId ?? item.productSku ?? item.lineSku ?? item.productName) + ':' + qualityCode + ':' + currencyCode;
        const group = groups.get(key) ?? {
          productName: item.productName || item.productSku || 'محصول',
          productSku: item.productSku || '—',
          lineSku: item.lineSku || (item.productSku ? item.productSku + qualityCode : '—'),
          qualityCode,
          qualityLabel,
          currencyCode,
          quantity: 0,
          salesMinor: 0,
          orderCodes: new Set(),
        };
        group.quantity += deliveredMilli / 1000;
        const ratio = quantityMilli > 0 ? Math.min(1, deliveredMilli / quantityMilli) : 1;
        group.salesMinor += Math.round(Number(item.lineSellerSubtotalMinor ?? 0) * ratio);
        group.orderCodes.add(row.order?.orderCode || row.orderCode);
        groups.set(key, group);
      }
    }
    return [...groups.values()].map(item => ({ ...item, orderCount: item.orderCodes.size })).sort((a,b) => a.productName.localeCompare(b.productName, 'fa'));
  }, [orders]);
  const salesCurrencyCodes = [...new Set(salesByQuality.map(item => item.currencyCode))];
  const salesAmountLabel = salesCurrencyCodes.length <= 1
    ? formatMoney(salesByQuality.reduce((sum,item)=>sum+item.salesMinor,0), salesCurrencyCodes[0] || 'IRR')
    : 'چند ارز';
  const selectedOffer = offers.find(item => item.coreProductId === form.coreProductId) ?? null;
  const selectedQualityStock = findOfferQualityStock(selectedOffer, form.qualityCode);
  const registeredCount = offers.length;
  const stockedOfferCount = offers.filter(item => getOfferAvailableQuantity(item) > 0).length;
  const pendingOrders = orders.filter(row => row.meta?.orderStatus === 'pending_acceptance');
  const activeOrders = orders.filter(row => ['accepted', 'preparing', 'ready_for_dispatch', 'in_fulfillment', 'partially_delivered'].includes(row.meta?.orderStatus));
  const availableBalance = Number(wallet?.availableMinor ?? 0);
  const reservedBalance = Number(wallet?.reservedMinor ?? 0);
  const zeroStockCount = offers.filter(item => Number(item.physicalQuantity) - Number(item.reservedQuantity) <= 0).length;
  const orderFilterGroups = [
    { id: 'all', label: 'همه سفارش‌ها', count: orders.length },
    { id: 'pending', label: 'در انتظار تأیید', count: pendingOrders.length },
    { id: 'active', label: 'در حال انجام', count: activeOrders.length },
    { id: 'closed', label: 'پایان‌یافته', count: orders.filter(row => ['delivered', 'rejected', 'closed'].includes(row.meta?.orderStatus)).length },
    { id: 'cancelled', label: 'لغوشده', count: orders.filter(row => row.meta?.orderStatus === 'cancelled').length },
  ];
  const normalizeOrderSearch = value => String(value ?? '').replace(/[۰-۹٠-٩]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.includes(digit) ? String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)) : String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).trim().toLocaleLowerCase('fa');
  const orderSearchTerm = normalizeOrderSearch(orderSearch);
  const filteredOrders = orders.filter(row => {
    const status = row.meta?.orderStatus;
    const inFilter = orderFilter === 'all' || (orderFilter === 'pending' ? status === 'pending_acceptance' : orderFilter === 'active' ? ['accepted', 'preparing', 'ready_for_dispatch', 'in_fulfillment', 'partially_delivered'].includes(status) : orderFilter === 'cancelled' ? status === 'cancelled' : ['delivered', 'rejected', 'closed'].includes(status));
    return inFilter && (!orderSearchTerm || [row.order?.orderCode, orderBuyer(row.order ?? {})].some(value => normalizeOrderSearch(value).includes(orderSearchTerm)));
  });
  const priceFactorNumber = Number(priceFactor);
  const priceFactorValid = Number.isFinite(priceFactorNumber) && priceFactorNumber >= 0.1 && priceFactorNumber <= 5;
  const pricePreview = offers.slice(0, 5).map(offer => ({
    ...offer,
    nextPrice: priceFactorValid ? Math.ceil(Number(offer.priceAmount) * priceFactorNumber) : null,
  }));

  function chooseProduct(coreProductId) {
    const existing = offers.find(item => item.coreProductId === coreProductId);
    const qualityCode = defaultOfferQualityCode(existing);
    setForm(current => ({
      ...current,
      coreProductId,
      ...getOfferQualityFormValues(existing, qualityCode),
      ...getOfferUnitFormValues(existing),
    }));
  }

  function chooseCategory(categoryCode) {
    const nextProducts = productsForCategory(catalog.categories, catalog.products, categoryCode);
    const product = nextProducts[0];
    const existing = offers.find(item => item.coreProductId === product?.id);
    const qualityCode = defaultOfferQualityCode(existing);
    setProductSearch('');
    setForm(current => ({
      ...current,
      categoryCode,
      coreProductId: product?.id ?? '',
      ...getOfferQualityFormValues(existing, qualityCode),
      ...getOfferUnitFormValues(existing),
    }));
  }

  function editOffer(offer, qualityCode = null) {
    setProductSearch('');
    const selectedCode = qualityCode == null ? defaultOfferQualityCode(offer) : String(qualityCode);
    setForm({
      categoryCode: offer.categoryCode,
      coreProductId: offer.coreProductId,
      ...getOfferQualityFormValues(offer, selectedCode),
      ...getOfferUnitFormValues(offer),
    });
    setExpandedOfferId(null);
    setOfferFormOpen(true);
    setActiveTab('products');
    requestAnimationFrame(() => document.getElementById('producer-offer-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function renderOfferDetails(offer, detailsId) {
    const qualityStocks = Array.isArray(offer?.qualityStocks) ? offer.qualityStocks : [];
    const secondaryRatio = getOfferSecondaryRatio(offer);
    return (
      <section id={detailsId} className="producer-offer-details">
        <div className="producer-offer-details-heading">
          <div>
            <strong>جزئیات قیمت و موجودی</strong>
            {offer.secondaryUnitCode && secondaryRatio > 0 && (
              <small>هر ۱ {offer.secondaryUnitCode} = {formatRatio(secondaryRatio)} {offer.unitCode}</small>
            )}
          </div>
        </div>
        {qualityStocks.length ? (
          <div className="producer-quality-details-grid">
            {qualityStocks.map(stock => {
              const available = getQualityAvailableQuantity(stock);
              const reserved = getQualityReservedQuantity(stock);
              const bulkSummary = getBulkPriceSummary(stock, offer.unitCode);
              return (
                <article className="producer-quality-details-card" key={stock.qualityCode}>
                  <div className="producer-quality-details-title">
                    <strong>{stock.qualityLabel || ('کیفیت ' + stock.qualityCode)}</strong>
                    <small>کد {stock.qualityCode}</small>
                  </div>
                  <div className="producer-quality-details-metric">
                    <small>قیمت هر {offer.unitCode} اصلی</small>
                    <strong>{formatNumber(stock.priceAmount)} ریال</strong>
                  </div>
                  <div className="producer-quality-details-metric">
                    <small>موجودی فیزیکی</small>
                    <strong>{formatNumber(stock.physicalQuantity)} {offer.unitCode}</strong>
                  </div>
                  <div className="producer-quality-details-metric">
                    <small>رزروشده</small>
                    <strong>{formatNumber(reserved)} {offer.unitCode}</strong>
                  </div>
                  <div className="producer-quality-details-metric">
                    <small>موجودی آزاد</small>
                    <strong>{formatNumber(available)} {offer.unitCode}</strong>
                  </div>
                  {bulkSummary && <p className="producer-quality-details-bulk"><b>قیمت عمده:</b> {bulkSummary}</p>}
                  <button type="button" className="secondary small" onClick={() => editOffer(offer, stock.qualityCode)}>ویرایش این کیفیت</button>
                </article>
              );
            })}
          </div>
        ) : <p className="producer-offer-details-empty">برای این محصول هنوز کیفیتی ثبت نشده است.</p>}
      </section>
    );
  }
  function chooseQuality(qualityCode) {
    setForm(current => ({
      ...current,
      ...getOfferQualityFormValues(selectedOffer, qualityCode),
    }));
  }

  async function save(event) {
    event.preventDefault();
    setOfferFormFeedback({ type: 'loading', text: 'در حال بررسی اطلاعات و آماده‌سازی ثبت...' });
    if (!form.coreProductId) {
      setOfferFormFeedback({ type: 'error', text: 'ابتدا یک محصول از دسته‌بندی مجاز انتخاب کنید.' });
      return;
    }
    if (!Number.isSafeInteger(Number(form.priceAmount)) || Number(form.priceAmount) < 1) {
      setOfferFormFeedback({ type: 'error', text: 'قیمت این کیفیت باید عدد صحیح و بزرگ‌تر از صفر باشد.' });
      return;
    }
    const bulkDiscount100Percent = Number(form.bulkDiscount100Percent);
    const bulkDiscount1000Percent = Number(form.bulkDiscount1000Percent);
    if (!Number.isFinite(bulkDiscount100Percent) || bulkDiscount100Percent < 0 || bulkDiscount100Percent > 80 ||
        !Number.isFinite(bulkDiscount1000Percent) || bulkDiscount1000Percent < bulkDiscount100Percent || bulkDiscount1000Percent > 80 ||
        !/^\d+(?:\.\d{1,2})?$/.test(String(form.bulkDiscount100Percent)) ||
        !/^\d+(?:\.\d{1,2})?$/.test(String(form.bulkDiscount1000Percent))) {
      setOfferFormFeedback({ type: 'error', text: 'تخفیف عمده باید بین صفر تا ۸۰ درصد باشد و تخفیف یک‌تنی نمی‌تواند از تخفیف عمده کمتر باشد.' });
      return;
    }
    if (!selectedQualityStock && (
      form.physicalQuantity === '' ||
      !Number.isFinite(Number(form.physicalQuantity)) ||
      Number(form.physicalQuantity) < 0
    )) {
      setOfferFormFeedback({ type: 'error', text: 'موجودی افتتاحیه این کیفیت را به‌درستی وارد کنید.' });
      return;
    }
    const secondaryUnitCode = String(form.secondaryUnitCode ?? '').trim();
    const secondaryRatioText = String(form.secondaryToBaseRatio ?? '').trim();
    if (Boolean(secondaryUnitCode) !== Boolean(secondaryRatioText)) {
      setOfferFormFeedback({ type: 'error', text: 'برای تعریف واحد دوم، هم نام واحد و هم نسبت تبدیل را وارد کنید.' });
      return;
    }
    if (secondaryUnitCode) {
      const ratio = Number(secondaryRatioText);
      if (!Number.isFinite(ratio) || ratio < 0.000001 || ratio > 1000000 || !/^\d+(?:\.\d{1,6})?$/.test(secondaryRatioText)) {
        setOfferFormFeedback({ type: 'error', text: 'نسبت تبدیل باید عددی مثبت با حداکثر ۶ رقم اعشار باشد.' });
        return;
      }
    }
    setSaving(true);
    setOfferFormFeedback({ type: 'loading', text: 'در حال ثبت قیمت و کیفیت محصول...' });
    setError('');
    setMessage('');
    try {
      const selectedQualityLabel = selectedQualityOptions.find(option => option.code === form.qualityCode)?.label ?? form.qualityCode;
      await api('/producer-offers/me', {
        token,
        method: 'POST',
        body: {
          organizationId,
          coreProductId: form.coreProductId,
          ...(secondaryUnitCode
            ? { secondaryUnitCode, secondaryToBaseRatio: Number(secondaryRatioText) }
            : { clearSecondaryUnit: true }),
          qualityOffers: [{
            qualityCode: form.qualityCode || '1',
            priceAmount: Number(form.priceAmount),
            bulkDiscount100Percent,
            bulkDiscount1000Percent,
            ...(!selectedQualityStock ? { physicalQuantity: Number(form.physicalQuantity) } : {}),
          }],
        },
      });
      setOfferFormFeedback({
        type: 'success',
        text: selectedQualityStock
          ? `قیمت کیفیت «${selectedQualityLabel}» با موفقیت به‌روزرسانی شد.`
          : `کیفیت «${selectedQualityLabel}» با قیمت و موجودی مستقل به محصول اضافه شد.`,
      });
      await load();
    } catch (reason) {
      setOfferFormFeedback({ type: 'error', text: reason.message || 'ذخیره قیمت و موجودی کیفیت ناموفق بود.' });
    } finally {
      setSaving(false);
    }
  }

  async function openOrder(orderCode) {
    setOrderHistoryOpen(false);
    setError('');
    try {
      const detail = await api('/producer-offers/me/orders/' + encodeURIComponent(orderCode) + '?organizationId=' + encodeURIComponent(organizationId), { token });
      setSelectedOrder(detail);
    } catch (reason) {
      setError(reason.message || 'دریافت جزئیات سفارش ناموفق بود.');
    }
  }

  async function changeOrderStatus(orderCode, toStatus, shippingMethod) {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/producer-offers/me/orders/' + encodeURIComponent(orderCode) + '/status', {
        token,
        method: 'POST',
        body: {
          organizationId,
          toStatus,
          idempotencyKey: getOperationKey('order:' + orderCode + ':' + toStatus, 'dehaat-service:order:' + orderCode + ':' + toStatus),
        },
      });
      setMessage('وضعیت سفارش به‌روزرسانی شد.');
      if(toStatus==='ready_for_dispatch' && shippingMethod !== 'customer_pickup') {
        try {
          const dispatch=await coreApi('/member/logistics/seller-orders/'+encodeURIComponent(orderCode)+'?organizationId='+encodeURIComponent(organizationId),token);
          if(dispatch.request) setMessage('سفارش در مرکز لجستیک برای رانندگان سازگار منتشر شد.');
          else if(dispatch.reason) setMessage('وضعیت سفارش ثبت شد. '+dispatch.reason+' در جزئیات سفارش اطلاعات حمل را بررسی کنید.');
        } catch {setMessage('وضعیت سفارش ثبت شد؛ انتشار بار را در جزئیات سفارش بررسی کنید.');}
      }
      clearOperationKey('order:' + orderCode + ':' + toStatus);
      setSelectedOrder(null);
      await load();
      if(toStatus==='ready_for_dispatch') await openOrder(orderCode);
    } catch (reason) {
      setError(reason.message || 'تغییر وضعیت سفارش ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  async function saveMovement(event) {
    event.preventDefault();
    const quantity = Number(movementForm.quantity);
    if (!movementForm.coreProductId || !Number.isFinite(quantity) || quantity <= 0 || !movementForm.reason.trim()) {
      setError('محصول، مقدار مثبت و علت گردش انبار را تکمیل کنید.');
      return;
    }
    setMovementSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/producer-offers/me/inventory/movements', {
        token,
        method: 'POST',
        body: {
          organizationId,
          coreProductId: movementForm.coreProductId,
          movementType: movementForm.movementType,
          quantity,
          qualityCode: movementForm.qualityCode || '1',
          reason: movementForm.reason.trim(),
          idempotencyKey: getOperationKey('movement:' + movementForm.coreProductId + ':' + movementForm.qualityCode + ':' + movementForm.movementType + ':' + quantity + ':' + movementForm.reason, 'dehaat-service:stock'),
        },
      });
      clearOperationKey('movement:' + movementForm.coreProductId + ':' + movementForm.qualityCode + ':' + movementForm.movementType + ':' + quantity + ':' + movementForm.reason);
      setMovementForm(current => ({ ...current, quantity: '', reason: '' }));
      setMessage('گردش انبار ثبت و موجودی به‌روزرسانی شد.');
      await load();
    } catch (reason) {
      setError(reason.message || 'ثبت گردش انبار ناموفق بود.');
    } finally {
      setMovementSaving(false);
    }
  }

  async function applyPriceMultiplier(event) {
    event.preventDefault();
    if (!priceFactorValid || !offers.length) {
      setError('ضریب قیمت باید بین ۰٫۱ تا ۵ باشد و حداقل یک عرضه فعال وجود داشته باشد.');
      return;
    }
    const factorBps = Math.round(priceFactorNumber * 10000);
    setPriceApplying(true);
    setError('');
    setMessage('');
    try {
      const result = await api('/producer-offers/me/prices/multiplier', {
        token,
        method: 'POST',
        body: {
          organizationId,
          factorBps,
          idempotencyKey: getOperationKey('price:' + factorBps, 'dehaat-service:price-batch'),
        },
      });
      clearOperationKey('price:' + factorBps);
      setMessage('قیمت ' + formatNumber(result?.affectedCount ?? offers.length) + ' محصول با ضریب ' + priceFactorNumber.toLocaleString('fa-IR') + ' به‌روزرسانی شد. قیمت‌ها رو به بالا گرد شده‌اند.');
      await load();
    } catch (reason) {
      setError(reason.message || 'اعمال ضریب قیمت‌گذاری ناموفق بود.');
    } finally {
      setPriceApplying(false);
    }
  }

  async function requestWithdrawal(event) {
    event.preventDefault();
    if (wallet?.currencyCode !== 'IRR') { setError('کیف پول ریالی در دسترس نیست.'); return; }
    const amountMinor = Number(withdrawalForm.amountMinor);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      setError('مبلغ برداشت باید عدد صحیح و بزرگ‌تر از صفر باشد.');
      return;
    }
    if (!withdrawalForm.destination.trim()) {
      setError('شناسه مقصد تسویه را وارد کنید؛ اطلاعات کامل کارت بانکی را وارد نکنید.');
      return;
    }
    setWithdrawalSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/producer-offers/me/wallet/withdrawals', {
        token,
        method: 'POST',
        body: {
          organizationId,
          currencyCode: 'IRR',
          amountMinor,
          destination: withdrawalForm.destination.trim(),
          customerNote: withdrawalForm.customerNote.trim(),
          idempotencyKey: getOperationKey('withdrawal:IRR:' + amountMinor + ':' + withdrawalForm.destination + ':' + withdrawalForm.customerNote, 'dehaat-service:withdrawal'),
        },
      });
      clearOperationKey('withdrawal:IRR:' + amountMinor + ':' + withdrawalForm.destination + ':' + withdrawalForm.customerNote);
      setWithdrawalForm({ amountMinor: '', destination: '', customerNote: '' });
      setMessage('درخواست برداشت ثبت شد؛ مبلغ تا بررسی مالی در موجودی رزروشده قرار می‌گیرد.');
      await load();
    } catch (reason) {
      setError(reason.message || 'ثبت درخواست برداشت ناموفق بود.');
    } finally {
      setWithdrawalSaving(false);
    }
  }

  const tabs = [
    { id: 'overview', label: 'نمای کلی', description: 'خلاصه عملکرد، سفارش‌های باز و وضعیت انبار', icon: LayoutDashboard },
    { id: 'orders', label: 'سفارش‌ها', description: 'تأیید سفارش، رزرو موجودی و پیگیری تحویل', icon: ClipboardList, count: orders.length },
    { id: 'sales', label: 'گزارش فروش', description: 'گزارش فروش تحویل‌شده به تفکیک کیفیت', icon: BarChart3 },
    { id: 'inventory', label: 'مدیریت انبار', description: 'موجودی فیزیکی، رزروها و گردش انبار', icon: Warehouse, count: zeroStockCount },
    { id: 'pricing', label: 'قیمت‌گذاری', description: 'بازنگری قیمت و اعمال ضریب گروهی', icon: SlidersHorizontal },
    { id: 'finance', label: 'اعتبار و حساب', description: 'موجودی کیف پول، تراکنش‌ها و برداشت', icon: Wallet },
    { id: 'products', label: 'محصولات و عرضه', description: 'ثبت محصول، کیفیت، قیمت و موجودی عرضه', icon: Package, count: offers.length },
  ];
  const activeTabInfo = tabs.find(tab => tab.id === activeTab) || tabs[0];
  const filteredTabs = tabs.filter(tab =>
    (tab.label + ' ' + tab.description).toLocaleLowerCase('fa').includes(searchQuery.trim().toLocaleLowerCase('fa')),
  );
  const navigationGroups = [
    { title: 'داشبورد', items: tabs.filter(tab => tab.id === 'overview') },
    { title: 'سفارش و گزارش', items: tabs.filter(tab => ['orders', 'sales'].includes(tab.id)) },
    { title: 'مدیریت عرضه', items: tabs.filter(tab => ['products', 'pricing', 'inventory'].includes(tab.id)) },
    { title: 'امور مالی', items: tabs.filter(tab => tab.id === 'finance') },
  ];
  function selectTab(tabId) {
    setActiveTab(tabId);
    setSidebarOpen(false);
    setSearchOpen(false);
    setSearchQuery('');
  }

  return (
    <main className="workspace producer-workspace service-workspace-shell">
      {sidebarOpen && <button className="service-sidebar-backdrop" aria-label="بستن منوی کناری" onClick={() => setSidebarOpen(false)} />}
      <div className="service-workspace-frame">
        <aside className={'service-sidebar' + (sidebarOpen ? ' is-open' : '')} aria-label="منوی مرکز عملیات تولیدکننده">
          <div className="service-sidebar-brand">
            <span className="service-brand-mark"><Package size={22}/></span>
            <div><strong>دهات</strong><small>مرکز عملیات تولیدکنندگان</small></div>
            <span className="service-brand-live"><i/> فعال</span>
            <button type="button" className="service-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="بستن منوی کناری"><X size={18}/></button>
          </div>

          <div className="service-sidebar-account">
            <span><Boxes size={18}/></span>
            <div><strong>{organization?.name || 'سازمان تولیدکننده'}</strong><small>کد سازمان: {organization?.code || '—'}</small></div>
            <BadgeCheck size={15}/>
          </div>

          <nav className="service-sidebar-nav">
            {navigationGroups.map(group => (
              <div className="service-sidebar-group" key={group.title}>
                <small className="service-sidebar-label">{group.title}</small>
                {group.items.map(tab => {
                  const Icon = tab.icon;
                  return (
                    <button type="button" key={tab.id} className={'service-sidebar-link' + (activeTab === tab.id ? ' active' : '')} onClick={() => selectTab(tab.id)}>
                      <span className="service-sidebar-link-icon"><Icon size={18}/></span>
                      <span>{tab.label}</span>
                      {tab.count !== undefined && tab.count > 0
                        ? <small className="service-sidebar-count">{formatNumber(tab.count)}</small>
                        : <ChevronLeft size={15}/>}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="service-sidebar-group"><small className="service-sidebar-label">صلاحیت</small><button type="button" className="service-sidebar-link" onClick={onOpenPermissions}><span className="service-sidebar-link-icon"><BadgeCheck size={18}/></span><span>مجوزها و دسته‌بندی‌ها</span><ChevronLeft size={15}/></button></div>
          </nav>

          <div className="service-sidebar-bottom">
            <a className="service-sidebar-portal" href="/workspace"><ArrowRight size={16}/> بازگشت به فضای کاری دهات</a>
            <div className="service-sidebar-security"><span><ShieldCheck size={17}/></span><div><strong>اتصال امن به هسته دهات</strong><small>اطلاعات عرضه، سفارش و حساب با مجوز سازمان مدیریت می‌شود.</small></div><i/></div>
          </div>
        </aside>

        <div className="service-main">
          <div className="service-workspace-header"><header className="service-topbar">
            <button type="button" className="service-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="باز کردن منوی کناری" aria-expanded={sidebarOpen}><Menu size={20}/></button>
            <div className="service-topbar-context">
              <small>DEHAAT PRODUCER OPERATIONS</small>
              <strong>{activeTabInfo.label}</strong>
            </div>

            <div className="service-topbar-search-wrap" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }}>
              <div className="service-topbar-search">
                <Search size={17}/>
                <input
                  value={searchQuery}
                  onChange={event => { setSearchQuery(event.target.value); setSearchOpen(true); }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') setSearchOpen(false);
                    if (event.key === 'Enter' && filteredTabs[0]) selectTab(filteredTabs[0].id);
                  }}
                  placeholder="جستجو در بخش‌های مرکز عملیات..."
                  aria-label="جستجو در بخش‌های مرکز عملیات تولیدکننده"
                  aria-expanded={searchOpen}
                  aria-controls="producer-search-results"
                />
                <kbd>جستجو</kbd>
              </div>
              {searchOpen && (
                <div className="service-search-results" id="producer-search-results">
                  <small>{searchQuery.trim() ? 'نتایج جستجو' : 'دسترسی سریع'}</small>
                  {filteredTabs.length ? filteredTabs.map(tab => {
                    const Icon = tab.icon;
                    return <button type="button" key={tab.id} onClick={() => selectTab(tab.id)}>
                      <span><Icon size={17}/></span><div><strong>{tab.label}</strong><small>{tab.description}</small></div><ChevronLeft size={15}/>
                    </button>;
                  }) : <p>بخشی با این عنوان پیدا نشد.</p>}
                </div>
              )}
            </div>

            <div className="service-topbar-actions">
              <button type="button" className="service-topbar-icon" onClick={load} disabled={catalogLoading || saving || movementSaving} title="بروزرسانی اطلاعات" aria-label="بروزرسانی اطلاعات"><RefreshCw size={17}/></button>
              <a className="service-topbar-portal" href="/workspace">فضای کاری دهات <ArrowRight size={14}/></a>
              <div className="service-topbar-account"><span><UserRound size={17}/></span><div><strong>سازمان فعال</strong><small>{organization?.code || 'تولیدکننده'}</small></div></div>
              <button type="button" className="service-topbar-icon service-logout" onClick={onLogout} title="خروج از حساب" aria-label="خروج از حساب"><LogOut size={17}/></button>
            </div>
          </header><RoleNavigation roles={roles} activeRole="producer" onSelectRole={onSelectRole}/></div>

          <div className="service-main-content producer-service-content">
            {organizations?.length > 1 && <div className="service-organization-switch"><label htmlFor="producer-active-organization">کسب‌وکار فعال</label><select id="producer-active-organization" value={organization.id} onChange={event => onSelectOrganization(event.target.value)}>{organizations.map(item => <option key={item.id} value={item.id}>{item.name} · {item.code}</option>)}</select></div>}
            <section className="producer-workspace-hero producer-operations-hero service-page-hero">
              <div>
                <span className="eyebrow">DEHAAT · PRODUCER OPERATIONS</span>
                <h1>مرکز عملیات تولیدکننده</h1>
                <p>مدیریت یکپارچه عرضه، سفارش، موجودی، قیمت‌گذاری و امور مالی سازمان</p>
                <div className="service-hero-meta">
                  <span><BadgeCheck size={14}/> {organization?.name || 'سازمان تولیدکننده'}</span>
                  <span><ShieldCheck size={14}/> کد سازمان: {organization?.code || '—'}</span>
                </div>
              </div>
              <div className="producer-workspace-icon"><Boxes size={34}/></div>
            </section>

      <div className="producer-overview-stats producer-operations-stats workspace-overview-stats">
        <article><span className="producer-stat-icon overview-stat-icon"><ClipboardList size={18}/></span><div><strong>{formatNumber(orders.length)}</strong><small>کل سفارش‌های بازارگاه</small></div></article>
        <article><span className="producer-stat-icon overview-stat-icon"><Clock3 size={18}/></span><div><strong>{formatNumber(pendingOrders.length)}</strong><small>در انتظار تأیید</small></div></article>
        <article><span className="producer-stat-icon overview-stat-icon"><Warehouse size={18}/></span><div><strong>{formatNumber(stockedOfferCount)}</strong><small>محصول دارای موجودی آزاد</small></div></article>
        <article><span className="producer-stat-icon overview-stat-icon"><Wallet size={18}/></span><div><strong>{formatNumber(availableBalance)}</strong><small>اعتبار آزاد · {wallet?.currencyCode || 'IRR'}</small></div></article>
      </div>

      {error && <div className="alert producer-feedback"><span>{error}</span><button type="button" onClick={() => setError('')}>بستن</button></div>}
      {message && <div className="notice producer-feedback"><span>{message}</span><button type="button" onClick={() => setMessage('')}>بستن</button></div>}
      {warnings.map((warning, index) => <div className="producer-warning" key={index}><AlertTriangle size={16}/><span>{warning}</span></div>)}

      {activeTab === 'overview' && <>
        <div className="producer-operations-shortcuts">
          <button onClick={() => setActiveTab('products')}><span><Package size={21}/></span><strong>محصولات من</strong><small>{formatNumber(offers.length)} محصول ثبت‌شده</small><ChevronLeft size={17}/></button>
          <button onClick={() => setActiveTab('orders')}><span><ClipboardList size={21}/></span><strong>پیگیری سفارش‌ها</strong><small>{formatNumber(pendingOrders.length)} سفارش منتظر اقدام</small><ChevronLeft size={17}/></button>
          <button onClick={() => setActiveTab('inventory')}><span><Warehouse size={21}/></span><strong>مدیریت انبار</strong><small>{formatNumber(zeroStockCount)} محصول بدون موجودی آزاد</small><ChevronLeft size={17}/></button>
          <button onClick={() => setActiveTab('pricing')}><span><CircleDollarSign size={21}/></span><strong>تغییر گروهی قیمت</strong><small>اعمال ضریب روی همه عرضه‌ها</small><ChevronLeft size={17}/></button>
          <button onClick={() => setActiveTab('finance')}><span><Wallet size={21}/></span><strong>اعتبار و گردش حساب</strong><small>{formatMoney(availableBalance, wallet?.currencyCode || 'IRR')} موجودی آزاد</small><ChevronLeft size={17}/></button>
        </div>

        <div className="producer-overview-grid">
          <section className="panel producer-overview-panel">
            <div className="section-title"><div><h2>سفارش‌های نیازمند اقدام</h2><p>سفارش‌هایی که هنوز تأیید اولیه نشده‌اند.</p></div><ClipboardList size={20}/></div>
            {pendingOrders.length ? pendingOrders.slice(0, 5).map(row => {
              const order = row.order ?? {};
              return <article className="producer-mini-order" key={order.orderCode}>
                <div><strong>{order.orderCode}</strong><small>{orderBuyer(order)} · {orderDate(order.placedAt)}</small></div>
                <span>{formatMoney(order.sellerSubtotalMinor, order.currencyCode)}</span>
                <button className="secondary small" onClick={() => { setActiveTab('orders'); openOrder(order.orderCode); }}>بررسی سفارش</button>
              </article>;
            }) : <div className="producer-empty-inline"><Check size={19}/><span>سفارش تأییدنشده‌ای وجود ندارد.</span></div>}
          </section>
          <section className="panel producer-overview-panel">
            <div className="section-title"><div><h2>وضعیت انبار</h2><p>خلاصه موجودی فیزیکی، رزرو و موجودی آزاد.</p></div><Warehouse size={20}/></div>
            {offers.slice(0, 5).map(offer => {
              const available = Math.max(0, Number(offer.physicalQuantity) - Number(offer.reservedQuantity));
              return <div className="producer-stock-summary" key={offer._id}>
                <div><strong>{offer.productName}</strong><small>{offer.unitCode} · {formatNumber(available)} آزاد</small></div>
                <div className="producer-stock-bar"><i style={{ width: Math.min(100, Number(offer.physicalQuantity) ? available / Number(offer.physicalQuantity) * 100 : 0) + '%' }}/></div>
              </div>;
            })}
            {!offers.length && <div className="producer-empty-inline"><Package size={19}/><span>هنوز محصولی برای عرضه ثبت نشده است.</span></div>}
          </section>
        </div>

        <section className="panel producer-workflow-note producer-inventory-rule">
          <ShieldCheck size={19}/>
          <span>قاعده انبار دهات: تأیید سفارش، موجودی را رزرو می‌کند؛ با ثبت تحویل به راننده، موجودی فیزیکی کسر می‌شود. در صورت لغو قبل از تحویل، رزرو آزاد خواهد شد.</span>
        </section>
      </>}

      {activeTab === 'orders' && <>
        <section className="panel producer-section-panel">
          <div className="producer-orders-heading"><div><span className="producer-orders-eyebrow">مدیریت سفارش‌ها</span><h2>سفارش‌های دریافتی</h2><p>سفارش‌ها را بررسی کنید و مرحله بعدی هر سفارش را انجام دهید.</p></div><span className="producer-orders-heading-icon"><ClipboardList size={23}/></span></div>
          <nav className="producer-order-filter-tabs" aria-label="فیلتر وضعیت سفارش">
            {orderFilterGroups.map(group => <button type="button" key={group.id} className={orderFilter === group.id ? 'active' : ''} aria-pressed={orderFilter === group.id} onClick={() => setOrderFilter(group.id)}>{group.label}<span>{formatNumber(group.count)}</span></button>)}
          </nav>
          <div className="producer-order-toolbar"><label className="producer-order-search"><Search size={18}/><input aria-label="جستجوی سفارش" placeholder="جستجوی شماره سفارش یا نام مشتری" value={orderSearch} onChange={event => setOrderSearch(event.target.value)}/></label><span>{formatNumber(filteredOrders.length)} سفارش</span>{(orderSearch || orderFilter !== 'all') && <button type="button" className="producer-order-clear" onClick={() => { setOrderSearch(''); setOrderFilter('all'); }}>پاک کردن فیلترها</button>}</div>
          {filteredOrders.length ? <div className="producer-order-list" role="region" aria-label="فهرست سفارش‌ها؛ برای دیدن همه ستون‌ها به طرفین پیمایش کنید" tabIndex={0}>
            {filteredOrders.map(row => {
              const order = row.order ?? {};
              const meta = row.meta ?? {};
              const code = order.orderCode;
              const status = meta.orderStatus ?? 'pending_acceptance';
              return <article className={'producer-order-card' + (status === 'pending_acceptance' ? ' needs-action' : '') + (selectedOrder?.order?.orderCode === code ? ' is-selected' : '')} key={code}>
                <div className="producer-order-card-head">
                  <div><small>شماره سفارش</small><strong dir="ltr">{code}</strong><small>{orderBuyer(order)} · {orderDate(order.placedAt)}</small></div>
                  <span className={'producer-order-status status-' + status}>{orderStatusLabels[status] || status}</span>
                </div>
                <div className="producer-order-facts">
                  <div><small>مبلغ فروشنده</small><strong>{formatMoney(order.sellerSubtotalMinor, order.currencyCode)}</strong></div>
                  <div><small>تعداد ردیف</small><strong>{formatNumber(row.items?.length ?? order.itemsCount)}</strong></div>
                  <div><small>پرداخت</small><strong>{paymentStatusLabels[meta.paymentStatus] || meta.paymentStatus || '—'}</strong></div>
                  <div><small>ارسال</small><strong>{shipmentStatusLabels[meta.shipmentStatus] || meta.shipmentStatus || '—'}</strong></div>
                  {['delivered','closed'].includes(status) && <div><small>تسویه فروش</small><strong>{producerSettlementLabels[meta.producerSettlementStatus] || 'ثبت نشده'}</strong></div>}
                </div>
                {status === 'pending_acceptance' && order.paymentTerms === 'prepaid' && meta.paymentStatus !== 'paid' && <p className="producer-order-payment-hint">تأیید سفارش پس از تکمیل پرداخت امکان‌پذیر است.</p>}
                <div className="producer-order-card-foot">
                  <button className="secondary small producer-order-details-button" aria-label={'مشاهده جزئیات سفارش ' + code} onClick={() => openOrder(code)}><Eye size={16}/> جزئیات و پیگیری</button>
                  {status === 'pending_acceptance' && <>
                    <button className="primary small" disabled={saving || (order.paymentTerms === 'prepaid' && meta.paymentStatus !== 'paid')} onClick={() => changeOrderStatus(code, 'accepted')}><Check size={14}/> تأیید و رزرو موجودی</button>
                    <button className="danger small producer-order-reject" disabled={saving} onClick={() => changeOrderStatus(code, 'rejected')}><X size={14}/> رد سفارش</button>
                  </>}
                  {status === 'accepted' && <button className="primary small" disabled={saving} onClick={() => changeOrderStatus(code, 'preparing')}>شروع آماده‌سازی</button>}
                  {status === 'preparing' && <button className="primary small" disabled={saving} onClick={() => changeOrderStatus(code, 'ready_for_dispatch', order.shippingMethod)}><Truck size={14}/> {order.shippingMethod === 'customer_pickup' ? 'آماده تحویل حضوری' : 'آماده تحویل به راننده'}</button>}
                  {status === 'ready_for_dispatch' && ['platform_express','platform_shared','platform_weekly','platform_logistics'].includes(order.shippingMethod) && <button className="primary small" onClick={()=>openOrder(code)}><Truck size={14}/> {meta.shipmentStatus==='assigned'?'پیگیری راننده':'ثبت بار و پیگیری حمل'}</button>}
                  {canConfirmPickup(order, meta) && <button className="primary small" onClick={() => openOrder(code)}>ثبت تحویل حضوری</button>}
                </div>
              </article>;
            })}
          </div> : <div className="producer-empty-offers"><ClipboardList size={28}/><strong>{catalogLoading ? 'در حال دریافت سفارش‌ها...' : orders.length ? 'سفارشی با این شرایط پیدا نشد' : 'سفارشی برای نمایش وجود ندارد'}</strong><p>{orders.length ? 'جستجو یا فیلتر وضعیت را تغییر دهید.' : 'سفارش‌های جدید این سازمان در این بخش نمایش داده می‌شوند.'}</p>{orders.length > 0 && <button type="button" className="secondary small" onClick={() => { setOrderSearch(''); setOrderFilter('all'); }}>نمایش همه سفارش‌ها</button>}</div>}
        </section>

        {selectedOrder && <section id="producer-order-detail" className="panel producer-order-detail">
          <div className="section-title"><div><h2>جزئیات سفارش {selectedOrder.order?.orderCode}</h2><p>سوابق تغییر وضعیت و ردیف‌های سفارش</p></div><button className="secondary small" onClick={() => setSelectedOrder(null)}><X size={15}/> بستن</button></div>
          <div className="producer-order-detail-summary">
            <span>وضعیت سفارش: <b>{orderStatusLabels[selectedOrder.meta?.orderStatus] || selectedOrder.meta?.orderStatus || '—'}</b></span>
            <span>وضعیت پرداخت: <b>{paymentStatusLabels[selectedOrder.meta?.paymentStatus] || selectedOrder.meta?.paymentStatus || '—'}</b></span>
            {['delivered','closed'].includes(selectedOrder.meta?.orderStatus) && <span>تسویه فروش: <b>{producerSettlementLabels[selectedOrder.meta?.producerSettlementStatus] || 'ثبت نشده'}</b></span>}
            <span>{selectedOrder.order?.shippingMethod === 'customer_pickup'
              ? 'روش تحویل: حضوری'
              : <>وضعیت حمل: <b>{shipmentStatusLabels[selectedOrder.meta?.shipmentStatus] || selectedOrder.meta?.shipmentStatus || '—'}</b></>}</span>
          </div>
          {['platform_express','platform_shared','platform_weekly','platform_logistics'].includes(selectedOrder.order?.shippingMethod)&&['ready_for_dispatch','in_fulfillment','delivered'].includes(selectedOrder.meta?.orderStatus)&&<ProducerDispatch key={selectedOrder.order.orderCode} token={token} orderCode={selectedOrder.order.orderCode} organizationId={organizationId} onRetryReady={()=>changeOrderStatus(selectedOrder.order.orderCode,'ready_for_dispatch')}/>}
          {canConfirmPickup(selectedOrder.order, selectedOrder.meta) && <PickupConfirmation
            key={organizationId + ':' + selectedOrder.order.orderCode} token={token}
            organizationId={organizationId} orderCode={selectedOrder.order.orderCode}
            onConfirmed={async () => {
              setMessage('تحویل حضوری ثبت شد.');
              await load();
              await openOrder(selectedOrder.order.orderCode);
            }}/>}
          <h3 className="producer-order-detail-title">اقلام سفارش <span>{formatNumber(selectedOrder.items?.length ?? 0)}</span></h3>
          <div className="producer-order-lines">
            {(selectedOrder.items ?? []).map(item => <div key={item._id || item.lineNo}>
              <div><strong>{item.productName}</strong><small>شناسه نهایی: {item.lineSku || ((item.productSku) ? item.productSku + (item.qualityCode || '0') : '—')} · کیفیت {item.qualityLabel || item.qualityCode || '—'}</small></div>
              <span>{formatNumber(Number(item.quantityMilli) / 1000)} {item.unitCode}</span>
              <b>{formatMoney(item.lineSellerSubtotalMinor, selectedOrder.order?.currencyCode)}</b>
            </div>)}
          </div>
          <div className="producer-order-history-action"><button type="button" className="secondary small" onClick={() => setOrderHistoryOpen(true)}><History size={16}/> مشاهده تاریخچه سفارش <span>{formatNumber(selectedOrder.events?.length ?? 0)}</span></button></div>
          <HelpDialog open={orderHistoryOpen} onClose={() => setOrderHistoryOpen(false)} title={'تاریخچه سفارش ' + (selectedOrder.order?.orderCode || '')} description="مراحل ثبت‌شده، تغییر وضعیت‌ها و توضیحات این سفارش">
            <div className="producer-order-events producer-order-history-dialog">
              {(selectedOrder.events ?? []).map(event => <div key={event._id}>
                <i/><span><strong>{({'wallet.payment.completed': 'پرداخت سفارش', 'order.status.changed': 'تغییر وضعیت سفارش', seller_shipment_ready: 'ثبت آمادگی ارسال', seller_fulfillment_status_changed: 'تغییر وضعیت آماده‌سازی', seller_order_status_changed: 'تغییر وضعیت سفارش'})[event.eventType] || event.eventType || event.scope}</strong><small>{orderStatusLabels[event.fromStatus] || paymentStatusLabels[event.fromStatus] || shipmentStatusLabels[event.fromStatus] || event.fromStatus || '—'} ← {orderStatusLabels[event.toStatus] || paymentStatusLabels[event.toStatus] || shipmentStatusLabels[event.toStatus] || event.toStatus || '—'} · {orderDate(event.occurredAt)}</small>{event.reason && <small>{event.reason}</small>}</span>
              </div>)}
              {!selectedOrder.events?.length && <p>هنوز رویدادی برای این سفارش ثبت نشده است.</p>}
            </div>
          </HelpDialog>
        </section>}
      </>}

      {activeTab === 'sales' && <>
        <section className="producer-inventory-kpis">
          <article><BarChart3 size={19}/><span><small>فروش تحویل‌شده</small><strong>{salesAmountLabel}</strong></span></article>
          <article><Boxes size={19}/><span><small>مقدار تحویل‌شده</small><strong>{formatNumber(salesByQuality.reduce((sum,item)=>sum+item.quantity,0))}</strong></span></article>
          <article><ClipboardList size={19}/><span><small>ردیف محصول/کیفیت</small><strong>{formatNumber(salesByQuality.length)}</strong></span></article>
          <article><Check size={19}/><span><small>سفارش‌های دارای تحویل</small><strong>{formatNumber(new Set(salesByQuality.flatMap(item=>Array.from(item.orderCodes||[]))).size)}</strong></span></article>
        </section>
        <section className="panel producer-section-panel">
          <div className="section-title"><div><h2>گزارش فروش به تفکیک کیفیت</h2><p>مقدار و مبلغ فروش بر اساس ردیف‌های تحویل‌شده سفارش‌های بازارگاه؛ هر کیفیت زیر همان محصول مادر گزارش می‌شود.</p></div><BarChart3 size={21}/></div>
          {salesByQuality.length ? <div className="producer-inventory-table-wrap">
            <table className="producer-inventory-table">
              <thead><tr><th>محصول</th><th>کیفیت</th><th>مقدار تحویل‌شده</th><th>تعداد سفارش</th><th>فروش فروشنده</th></tr></thead>
              <tbody>{salesByQuality.map(item=><tr key={item.productSku+':'+item.qualityCode}>
                <td><strong>{item.productName}</strong><small>{item.lineSku || (item.productSku ? item.productSku + item.qualityCode : item.productSku)}</small></td>
                <td><span className="producer-quality-pill">{item.qualityLabel} · {item.qualityCode}</span></td>
                <td>{formatNumber(item.quantity)}</td>
                <td>{formatNumber(item.orderCount)}</td>
                <td><b>{formatMoney(item.salesMinor,item.currencyCode)}</b></td>
              </tr>)}</tbody>
            </table>
          </div> : <div className="producer-empty-offers"><BarChart3 size={28}/><strong>فروش تحویل‌شده‌ای برای گزارش وجود ندارد</strong><p>پس از تحویل سفارش‌ها، مقدار و مبلغ فروش به تفکیک کیفیت در این قسمت نمایش داده می‌شود.</p></div>}
          <small className="producer-report-note">گزارش بر اساس آخرین سفارش‌های دریافتی از هسته مرکزی محاسبه می‌شود؛ سفارش‌های در انتظار تحویل در مبلغ فروش لحاظ نمی‌شوند.</small>
        </section>
      </>}

      {activeTab === 'inventory' && <>
        <section className="producer-inventory-kpis">
          <article><Warehouse size={19}/><span><small>تعداد اقلام عرضه‌شده</small><strong>{formatNumber(offers.length)}</strong></span></article>
          <article><Boxes size={19}/><span><small>کیفیت‌های ثبت‌شده</small><strong>{formatNumber(inventoryQualityRows.length)}</strong></span></article>
          <article><Clock3 size={19}/><span><small>کیفیت بدون موجودی آزاد</small><strong>{formatNumber(inventoryQualityRows.filter(({stock}) => getQualityAvailableQuantity(stock) <= 0).length)}</strong></span></article>
          <article><Check size={19}/><span><small>محصول دارای موجودی آزاد</small><strong>{formatNumber(stockedOfferCount)}</strong></span></article>
        </section>
        <div className={"producer-inventory-layout" + (!movementFormOpen ? " single-column" : "")}>
          <section className="panel producer-section-panel">
            <div className="section-title"><div><h2>موجودی محصولات</h2><p>موجودی هر کیفیت و واحد را بررسی و گردش آن را ثبت کنید.</p></div><button type="button" className="primary small" onClick={() => { setMovementFormOpen(true); requestAnimationFrame(() => document.getElementById('producer-movement-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}><Plus size={16}/> ثبت گردش</button></div>
            <div className="producer-list-tools"><label><Search size={17}/><input aria-label="جستجوی موجودی" placeholder="جستجوی محصول، کد یا کیفیت" value={inventorySearch} onChange={event => setInventorySearch(event.target.value)}/></label><select aria-label="فیلتر موجودی" value={inventoryFilter} onChange={event => setInventoryFilter(event.target.value)}><option value="all">همه موجودی‌ها</option><option value="empty">بدون موجودی آزاد</option></select><small>{formatNumber(filteredInventoryRows.length)} ردیف</small></div>
            <div className="producer-inventory-table-wrap">
              <table className="producer-inventory-table">
                <thead><tr><th>محصول</th><th>کیفیت</th><th>فیزیکی</th><th>رزرو</th><th>آزاد</th><th>عملیات</th></tr></thead>
                <tbody>{filteredInventoryRows.map(({offer,stock}) => <tr key={offer._id+':'+stock.qualityCode}>
                  <td><strong>{offer.productName}</strong><small>{offer.productSku}{stock.qualityCode} · {offer.categoryName}</small></td>
                  <td><span className="producer-quality-pill">{stock.qualityLabel} · {stock.qualityCode}</span></td>
                  <td>{formatNumber(stock.physicalQuantity)} {offer.unitCode}</td>
                  <td>{formatNumber(stock.reservedQuantity)} {offer.unitCode}</td>
                  <td><b className={Number(stock.availableQuantity ?? Number(stock.physicalQuantity)-Number(stock.reservedQuantity)) <= 0 ? 'stock-zero' : 'stock-available'}>{formatNumber(stock.availableQuantity ?? Math.max(0, Number(stock.physicalQuantity)-Number(stock.reservedQuantity)))} {offer.unitCode}</b></td>
                  <td><button className="secondary small" onClick={() => { setMovementForm(current => ({ ...current, coreProductId: offer.coreProductId, qualityCode: stock.qualityCode, movementType: PRODUCER_QUALITY_OPTIONS.some(option => option.code === String(stock.qualityCode)) ? current.movementType : 'adjustment_out' })); setMovementFormOpen(true); requestAnimationFrame(() => document.getElementById('producer-movement-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}><Plus size={14}/> گردش انبار</button></td>
                </tr>)}</tbody>
              </table>
              {!offers.length ? <div className="producer-empty-inline"><Package size={19}/> ابتدا محصول را در بخش محصولات و عرضه ثبت کنید. <button type="button" className="secondary small" onClick={() => setActiveTab('products')}>محصولات و عرضه</button></div> : !filteredInventoryRows.length && <div className="producer-empty-inline">موردی با این جستجو یا فیلتر پیدا نشد.</div>}
            </div>
          </section>
          {movementFormOpen && <section id="producer-movement-form" className="panel producer-section-panel">
            <div className="section-title"><div><h2>ثبت گردش موجودی</h2><p>ورود، اصلاح، ضایعات یا مرجوعی را با علت ثبت کنید.</p></div><button type="button" className="secondary small" onClick={() => setMovementFormOpen(false)}>بستن</button></div>
            <form className="producer-movement-form" onSubmit={saveMovement}>
              <label>محصول
                <select required value={movementForm.coreProductId} onChange={event => {
                  setMovementForm(current => ({ ...current, coreProductId: event.target.value, qualityCode: PRODUCER_QUALITY_OPTIONS[0].code }));
                }}>
                  <option value="">انتخاب محصول</option>{offers.map(offer => <option key={offer._id} value={offer.coreProductId}>{offer.productName} · {offer.unitCode}</option>)}
                </select>
              </label>
              <label>کیفیت
                <select required value={movementForm.qualityCode} onChange={event => setMovementForm(current => ({ ...current, qualityCode: event.target.value }))}>
                  {showLegacyMovementQualityOptions&&legacyMovementQualityOptions.map(stock=><option key={stock.qualityCode} value={stock.qualityCode}>{stock.qualityLabel} · {stock.qualityCode} (قدیمی)</option>)}
                  {movementSelectableQualityOptions.map(option => <option key={option.code} value={option.code}>{option.label}{option.isActive===false?' (غیرفعال)':''} · {option.code}</option>)}
                </select>
              </label>
              <label>نوع گردش
                <select value={movementForm.movementType} onChange={event => setMovementForm(current => {
                  const movementType = event.target.value;
                  const activeQuality = PRODUCER_QUALITY_OPTIONS[0];
                  return { ...current, movementType, qualityCode: movementType==='receipt' ? (activeQuality?.code || '0') : current.qualityCode };
                })}>
                  {movementOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>مقدار
                <input required type="number" min="0.000001" step="0.000001" value={movementForm.quantity} onChange={event => setMovementForm(current => ({ ...current, quantity: event.target.value }))} placeholder="مقدار بر اساس واحد پایه"/>
              </label>
              <label>علت یا توضیح
                <textarea required rows="3" value={movementForm.reason} onChange={event => setMovementForm(current => ({ ...current, reason: event.target.value }))} placeholder="شماره رسید، علت اصلاح یا توضیح ضایعات..."/>
              </label>
              <button className="primary" disabled={movementSaving || !offers.length}><Save size={16}/>{movementSaving ? 'در حال ثبت...' : 'ثبت گردش انبار'}</button>
            </form>
          </section>}
        </div>
        <section className="panel producer-section-panel">
          <div className="section-title"><div><h2>دفتر گردش انبار</h2><p>تاریخچه تغییرات موجودی به همراه مانده قبل و بعد از عملیات</p></div><History size={20}/></div>
          <div className="producer-movement-history">
            {movements.length ? movements.slice(0, 30).map(item => <article key={item._id}>
              <span className={'movement-type movement-' + item.movementType}>{['receipt', 'adjustment_in', 'return_in', 'opening'].includes(item.movementType) ? <ArrowDownToLine size={16}/> : <ArrowUpFromLine size={16}/>}</span>
              <div><strong>{item.productName} · {item.productSku ? item.productSku + (item.qualityCode || '0') : '—'} · {movementLabels[item.movementType] || item.movementType}</strong><small>{item.qualityLabel || 'طبقه‌بندی‌نشده'} · کیفیت {item.qualityCode || '0'} · {item.reason || '—'} {item.orderCode ? ' · سفارش ' + item.orderCode : ''}</small><small>{orderDate(item.createdAt)} · {movementStatusLabels[item.status] || item.status}</small></div>
              <div className="movement-quantity"><b>{formatNumber(item.quantity)} {item.unitCode}</b><small>{formatNumber(item.physicalBefore)} ← {formatNumber(item.physicalAfter)} فیزیکی</small><small>{formatNumber(item.reservedBefore)} ← {formatNumber(item.reservedAfter)} رزروشده</small></div>
            </article>) : <div className="producer-empty-inline"><History size={18}/> سابقه گردش انباری ثبت نشده است.</div>}
          </div>
        </section>
      </>}

      {activeTab === 'pricing' && <>
        <div className="producer-pricing-layout">
          <section className="panel producer-section-panel">
            <div className="section-title"><div><h2>ضریب تغییر گروهی قیمت</h2><p>یک ضریب روی تمام قیمت‌های فعال سازمان اعمال می‌شود.</p></div><SlidersHorizontal size={21}/></div>
            <form className="producer-multiplier-form" onSubmit={applyPriceMultiplier}>
              <label>ضریب جدید
                <div className="producer-factor-input"><input type="number" min="0.1" max="5" step="0.01" value={priceFactor} onChange={event => setPriceFactor(event.target.value)}/><b>×</b></div>
                <small>مثلاً ۱٫۰۵ یعنی افزایش ۵ درصدی؛ ۰٫۹۵ یعنی کاهش ۵ درصدی. محدوده مجاز ۰٫۱ تا ۵ برابر است.</small>
              </label>
              <div className="producer-factor-presets">
                {[['1.05','۵٪ افزایش'],['1.1','۱۰٪ افزایش'],['1.15','۱۵٪ افزایش'],['0.95','۵٪ کاهش'],['1','بدون تغییر']].map(([value,label]) => <button type="button" key={value} className={priceFactor === value ? 'active' : ''} onClick={() => setPriceFactor(value)}>{label}</button>)}
              </div>
              <div className="producer-multiplier-summary"><strong>{formatNumber(offers.length)} محصول</strong><span>قیمت‌ها با گرد کردن رو به بالا به ریال صحیح تغییر می‌کنند.</span></div>
              <button className="primary" disabled={priceApplying || !offers.length || !priceFactorValid}><CircleDollarSign size={16}/>{priceApplying ? 'در حال اعمال روی محصولات...' : 'اعمال ضریب روی همه قیمت‌ها'}</button>
            </form>
          </section>
          <section className="panel producer-section-panel">
            <div className="section-title"><div><h2>پیش‌نمایش قیمت جدید</h2><p>نمونه‌ای از قیمت‌های فعلی و قیمت محاسبه‌شده</p></div><Eye size={20}/></div>
            <div className="producer-price-preview">
              {pricePreview.map(item => <div key={item._id}>
                <strong>{item.productName}</strong><small>{formatMoney(item.priceAmount)}</small><b>{item.nextPrice == null ? '—' : formatMoney(item.nextPrice)}</b>
              </div>)}
              {!offers.length && <div className="producer-empty-inline"><Package size={18}/> ابتدا عرضه محصولات را ثبت کنید.</div>}
            </div>
          </section>
        </div>
        <section className="panel producer-section-panel">
          <div className="section-title"><div><h2>تاریخچه تغییرات گروهی قیمت</h2><p>سوابق اعمال ضریب برای این سازمان</p></div><History size={20}/></div>
          <div className="producer-price-batches">
            {priceBatches.length ? priceBatches.map(batch => <article key={batch._id}>
              <div><strong>ضریب {formatNumber(Number(batch.factorBps) / 10000)}×</strong><small>{orderDate(batch.createdAt)}</small></div>
              <b>{formatNumber(batch.affectedCount)} محصول</b>
            </article>) : <div className="producer-empty-inline"><History size={18}/> هنوز تغییر گروهی قیمتی ثبت نشده است.</div>}
          </div>
        </section>
      </>}

      {activeTab === 'finance' && <>
        <section className="producer-wallet-kpis">
          <article className="wallet-primary-balance"><Wallet size={22}/><div><small>موجودی آزاد کیف پول</small><strong>{formatMoney(availableBalance, wallet?.currencyCode || 'IRR')}</strong></div></article>
          <article><Clock3 size={19}/><div><small>موجودی رزروشده</small><strong>{formatMoney(reservedBalance, wallet?.currencyCode || 'IRR')}</strong></div></article>
          <article><BadgeCheck size={19}/><div><small>سقف اعتبار</small><strong>{formatMoney(wallet?.creditLimitMinor, wallet?.currencyCode || 'IRR')}</strong></div></article>
          <article><CircleDollarSign size={19}/><div><small>اعتبار قابل استفاده</small><strong>{formatMoney(wallet?.creditAvailableMinor, wallet?.currencyCode || 'IRR')}</strong></div></article>
        </section>
        <div className="producer-finance-layout">
          <section className="panel producer-section-panel">
            <div className="section-title"><div><h2>درخواست برداشت</h2><p>مبلغ از موجودی آزاد رزرو می‌شود و پس از بررسی مالی تسویه خواهد شد.</p></div><ArrowUpFromLine size={20}/></div>
            <form className="producer-movement-form" onSubmit={requestWithdrawal}>
              <label>مبلغ برداشت (ریال)
                <input required type="number" min="1" step="1" max={Math.max(0, availableBalance)} value={withdrawalForm.amountMinor} onChange={event => setWithdrawalForm(current => ({ ...current, amountMinor: event.target.value }))} placeholder="مبلغ صحیح"/>
              </label>
              <label>شناسه مقصد تسویه
                <input required maxLength="300" value={withdrawalForm.destination} onChange={event => setWithdrawalForm(current => ({ ...current, destination: event.target.value }))} placeholder="شناسه توکنی یا مقصد تأییدشده"/>
                <small>شماره کامل کارت یا اطلاعات محرمانه بانکی را وارد نکنید.</small>
              </label>
              <label>توضیحات
                <textarea rows="3" value={withdrawalForm.customerNote} onChange={event => setWithdrawalForm(current => ({ ...current, customerNote: event.target.value }))} placeholder="توضیحات اختیاری برای واحد مالی"/>
              </label>
              <button className="primary" disabled={withdrawalSaving || wallet?.currencyCode !== 'IRR' || !availableBalance}><Banknote size={16}/>{withdrawalSaving ? 'در حال ثبت...' : 'ثبت درخواست برداشت'}</button>
            </form>
          </section>
          <section className="panel producer-section-panel">
            <div className="section-title"><div><h2>وضعیت کیف پول</h2><p>وضعیت حساب در هسته مالی مرکزی دهات</p></div><ShieldCheck size={20}/></div>
            <div className="producer-wallet-status">
              <span className={'wallet-state ' + (wallet?.status || 'unknown')}>{wallet?.status === 'active' ? 'فعال' : wallet?.status === 'frozen' ? 'مسدود' : wallet?.status === 'closed' ? 'بسته' : 'نامشخص'}</span>
              <small>شناسه کیف پول: {wallet?._id || '—'}</small>
              <small>واحد مالی: {wallet?.currencyCode || 'IRR'}</small>
              <p>سقف اعتبار توسط مدیریت مالی تعیین می‌شود. ثبت و تأیید واریزها و تسویه سفارش‌ها فقط از مسیر مجاز هسته مالی انجام می‌شود؛ این صفحه مانده، گردش حساب و درخواست برداشت را نمایش می‌دهد.</p>
            </div>
          </section>
        </div>
        <section className="panel producer-section-panel">
          <div className="section-title"><div><h2>گردش حساب و کیف پول</h2><p>آخرین تراکنش‌های ثبت‌شده و تغییرات مانده</p></div><History size={20}/></div>
          <div className="producer-wallet-transactions">
            {transactions.length ? transactions.map(item => <article key={item._id}>
              <span className={'wallet-transaction-icon ' + item.direction}>{item.direction === 'credit' ? <ArrowDownToLine size={16}/> : item.direction === 'debit' ? <ArrowUpFromLine size={16}/> : <RotateCcw size={16}/>}</span>
              <div><strong>{item.description || item.transactionType}</strong><small>{item.referenceType || '—'} {item.referenceId ? ' · ' + item.referenceId : ''}</small><small>{orderDate(item.occurredAt)}</small></div>
              <b className={item.direction === 'credit' ? 'positive' : item.direction === 'debit' ? 'negative' : ''}>{item.direction === 'credit' ? '+' : item.direction === 'debit' ? '−' : ''}{formatMoney(item.amountMinor, item.currencyCode)}</b>
            </article>) : <div className="producer-empty-inline"><History size={18}/> تراکنشی برای این کیف پول ثبت نشده است.</div>}
          </div>
        </section>
        <section className="panel producer-section-panel">
          <div className="section-title"><div><h2>درخواست‌های برداشت</h2><p>وضعیت درخواست‌های تسویه ثبت‌شده برای این کیف پول</p></div><Banknote size={20}/></div>
          <div className="producer-wallet-transactions">
            {withdrawals.length ? withdrawals.map(item => <article key={item._id}>
              <span className="wallet-transaction-icon debit"><ArrowUpFromLine size={16}/></span>
              <div><strong>درخواست برداشت · {item.status === 'pending' ? 'در انتظار بررسی' : item.status === 'approved' ? 'تأییدشده' : item.status === 'paid' ? 'پرداخت‌شده' : item.status === 'rejected' ? 'ردشده' : item.status}</strong><small>{item.destination || 'مقصد ثبت‌شده'} · {orderDate(item.requestedAt || item.createdAt)}</small><small>{item.reviewNote || item.customerNote || '—'}</small></div>
              <b>{formatMoney(item.amountMinor, item.currencyCode || 'IRR')}</b>
            </article>) : <div className="producer-empty-inline"><History size={18}/> درخواست برداشتی ثبت نشده است.</div>}
          </div>
        </section>
      </>}

      {activeTab === 'products' && <>
        <div className="producer-products-heading"><div><h2>محصولات و عرضه</h2><p>محصولات، قیمت و موجودی را بررسی یا ویرایش کنید.</p></div><button type="button" className="primary" onClick={() => { setOfferFormOpen(true); requestAnimationFrame(() => document.getElementById('producer-offer-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}><Plus size={16}/> ثبت عرضه محصول</button></div>
        <details className="producer-catalog-accordion"><summary>دسته‌بندی‌ها و درخواست محصول جدید</summary>
        <ProducerCatalogRequests key={organizationId} token={token} organizationId={organizationId} onChanged={load} />
        <section className="panel producer-categories-panel">
          <div className="section-title">
            <div><h2>دسته‌بندی‌های مجاز عرضه</h2><p>دسته‌بندی‌های تأییدشده شما</p></div>
            <ShieldCheck size={21}/>
          </div>
          <div className="producer-category-chips">
            {catalog.categories.filter(category => category.approved).map(category => <span key={category.code}>{category.name}<small>{category.code}</small></span>)}
            {!catalog.categories.length && <p className="empty">{catalogLoading ? 'در حال دریافت دسته‌بندی‌ها...' : 'دسته‌بندی مجاز فعالی در کاتالوگ مرکزی پیدا نشد.'}</p>}
          </div>
        </section>

        </details>
        <div className="producer-workspace-grid producer-products-layout">
          {offerFormOpen && <section id="producer-offer-form" className="panel producer-offer-form-panel">
            <div className="section-title producer-offer-form-heading">
              <div><h2>ثبت یا ویرایش عرضه محصول</h2><p>انتخاب محصول، تعیین کیفیت و ثبت قیمت و موجودی</p></div>
              <div className="producer-form-heading-actions">
                <button type="button" className="producer-help-trigger" onClick={() => setShowOfferHelp(true)}>
                  <HelpCircle size={16}/> راهنمای ثبت عرضه
                </button>
                <button type="button" className="secondary small" onClick={() => setOfferFormOpen(false)}>بستن</button>
              </div>
            </div>
            <form className="producer-offer-form producer-offer-form-enhanced" onSubmit={save} noValidate>
              <label>دسته‌بندی مجاز
                <select value={form.categoryCode} onChange={event => chooseCategory(event.target.value)} disabled={catalogLoading || !catalog.categories.length}>
                  <option value="">انتخاب دسته‌بندی</option>
                  {catalog.categories.map(category => <option key={category.code} value={category.code}>{'　'.repeat(Math.max(0, category.level - 1))}{category.name}</option>)}
                </select>
              </label>
              <div className="producer-product-picker">
                <div className="producer-product-picker-heading">
                  <div><strong>انتخاب محصول از کاتالوگ دهات</strong><small>{selectedCategory ? 'محصولات دسته «' + selectedCategory.name + '» و زیرشاخه‌ها' : 'ابتدا دسته‌بندی را انتخاب کنید'}</small></div>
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
                        <button type="button" key={product.id} className={'producer-product-card' + (active ? ' selected' : '')} onClick={() => chooseProduct(product.id)}>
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
                    <small>{visibleProducts.length && productSearch ? 'عبارت جستجو را تغییر دهید.' : 'محصولات منتشرشده در دسته‌بندی انتخابی و زیرشاخه‌ها نمایش داده می‌شوند.'}</small>
                  </div>
                )}
              </div>

              {selectedProduct && <div className="producer-selected-product producer-selected-product-enhanced">
                <span className="producer-selected-product-icon"><Check size={17}/></span>
                <div><small>محصول انتخاب‌شده</small><strong>{selectedProduct.name}</strong><span>{selectedProduct.sku} · واحد پایه: {selectedProduct.baseUnitCode || 'تعریف نشده'}</span></div>
              </div>}

              <section className="producer-secondary-unit-section">
                <div className="producer-secondary-unit-heading">
                  <div><strong>واحد دوم فروش</strong><small>اختیاری</small></div>
                  <span>واحد اصلی: <b>{selectedProduct?.baseUnitCode || '—'}</b></span>
                </div>
                <div className="producer-secondary-unit-grid">
                  <label>واحد فروش
                    <select value={form.secondaryUnitCode} onChange={event => setForm(current => ({
                      ...current,
                      secondaryUnitCode: event.target.value,
                      secondaryToBaseRatio: event.target.value ? current.secondaryToBaseRatio : '',
                    }))}>
                      <option value="">بدون واحد دوم</option>
                      {legacySecondaryUnitCode && <option value={legacySecondaryUnitCode}>واحد قبلی: {legacySecondaryUnitCode}</option>}
                      {SECONDARY_SELLING_UNIT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                  {form.secondaryUnitCode && <label>تعداد واحد اصلی در هر {form.secondaryUnitCode}
                    <input required type="number" inputMode="decimal" min="0.000001" max="1000000" step="0.000001"
                      value={form.secondaryToBaseRatio}
                      onChange={event => setForm(current => ({ ...current, secondaryToBaseRatio: event.target.value }))}
                      placeholder="مثلاً ۱۰"/>
                  </label>}
                </div>
                {selectedProduct && form.secondaryUnitCode && Number(form.secondaryToBaseRatio) > 0 && <div className="producer-secondary-unit-preview">
                  <span>هر ۱ {form.secondaryUnitCode} =</span>
                  <strong>{formatRatio(form.secondaryToBaseRatio)} {selectedProduct.baseUnitCode}</strong>
                  {Number(form.priceAmount) > 0 && <small>{formatNumber(Math.ceil(Number(form.priceAmount) * Number(form.secondaryToBaseRatio)))} ریال برای هر {form.secondaryUnitCode}</small>}
                </div>}
              </section>

              <label className="producer-quality-select">
                <span className="producer-quality-select-heading">
                  <span>کیفیت محصول</span>
                  <em className={selectedQualityStock ? 'is-registered' : 'is-new'}>{selectedQualityStock ? 'ثبت‌شده' : 'کیفیت جدید'}</em>
                </span>
                <select required value={form.qualityCode} onChange={event => chooseQuality(event.target.value)}>
                  {selectedQualityOptions.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
                </select>
              </label>
              <div className="producer-price-stock-grid">
                <label><span><CircleDollarSign size={15}/> قیمت عادی هر واحد اصلی ({selectedProduct?.baseUnitCode || 'واحد'}) (ریال)</span>
                  <div className="producer-input-with-unit"><input required type="text" inputMode="numeric" autoComplete="off" value={formatGroupedInteger(form.priceAmount)} onChange={event => setForm(current => ({ ...current, priceAmount: normalizeIntegerInput(event.target.value) }))} placeholder="مثلاً 1,250,000"/><small>ریال</small></div>
                </label>
                <label><span><Warehouse size={15}/> موجودی فیزیکی این کیفیت</span>
                  <div className="producer-input-with-unit"><input required={!selectedQualityStock} type="number" min="0" step="0.000001" value={form.physicalQuantity} disabled={Boolean(selectedQualityStock)} onChange={event => setForm(current => ({ ...current, physicalQuantity: event.target.value }))} placeholder="مقدار موجود در انبار یا محل تولید"/><small>{selectedProduct?.baseUnitCode || 'واحد'}</small></div>
                </label>
              </div>

              <section className="producer-bulk-pricing-section">
                <div className="producer-bulk-pricing-heading">
                  <strong>تخفیف عمده این کیفیت</strong>
                  <small>پیش‌فرض دهات: ۱۰٪ و ۲۰٪</small>
                </div>
                <div className="producer-bulk-pricing-grid">
                  <label>از {formatNumber(wholesaleThresholdsForUnit(selectedProduct?.baseUnitCode)[0])} {selectedProduct?.baseUnitCode || 'واحد'}
                    <div className="producer-bulk-input"><input type="number" min="0" max="80" step="0.01" value={form.bulkDiscount100Percent} onChange={event => setForm(current => ({ ...current, bulkDiscount100Percent: event.target.value }))}/><span>٪</span></div>
                  </label>
                  <label>از {formatNumber(wholesaleThresholdsForUnit(selectedProduct?.baseUnitCode)[1])} {selectedProduct?.baseUnitCode || 'واحد'} به بالا
                    <div className="producer-bulk-input"><input type="number" min="0" max="80" step="0.01" value={form.bulkDiscount1000Percent} onChange={event => setForm(current => ({ ...current, bulkDiscount1000Percent: event.target.value }))}/><span>٪</span></div>
                  </label>
                </div>
                {Number(form.priceAmount) > 0 && <div className="producer-bulk-pricing-preview">
                  <span>عادی <strong>{formatNumber(form.priceAmount)} ریال</strong></span>
                  <span>عمده <strong>{formatNumber(Math.ceil(Number(form.priceAmount) * (100 - Number(form.bulkDiscount100Percent || 0)) / 100))} ریال</strong></span>
                  <span>عمده ویژه <strong>{formatNumber(Math.ceil(Number(form.priceAmount) * (100 - Number(form.bulkDiscount1000Percent || 0)) / 100))} ریال</strong></span>
                </div>}
              </section>
              {offerFormFeedback && <div
                className={'producer-form-feedback ' + offerFormFeedback.type}
                role={offerFormFeedback.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
              >
                {offerFormFeedback.type === 'loading' && <RefreshCw size={15} className="producer-form-feedback-spinner"/>}
                {offerFormFeedback.type === 'success' && <Check size={16}/>}
                {offerFormFeedback.type === 'error' && <AlertTriangle size={16}/>}
                <span>{offerFormFeedback.text}</span>
                {offerFormFeedback.type !== 'loading' && <button type="button" onClick={() => setOfferFormFeedback(null)} aria-label="بستن پیام"><X size={15}/></button>}
              </div>}
              <button type="submit" className="primary producer-save-button" disabled={saving || catalogLoading}>
                {saving ? <><RefreshCw size={17} className="producer-form-feedback-spinner"/> در حال ذخیره...</> : <><Save size={17}/>{selectedOffer ? selectedQualityStock ? 'ذخیره قیمت این کیفیت' : 'افزودن کیفیت به محصول' : 'ثبت عرضه و کیفیت'}</>}
              </button>
            </form>
            {!catalogLoading && !catalog.products.length && <p className="producer-catalog-hint">در دسته‌بندی‌های مجاز، محصول منتشرشده‌ای در کاتالوگ مرکزی وجود ندارد. ابتدا محصول مرجع باید در کاتالوگ دهات تعریف و منتشر شود.</p>}
            <HelpDialog
              open={showOfferHelp}
              onClose={() => setShowOfferHelp(false)}
              title="راهنمای ثبت عرضه محصول"
              description="نکات واحد فروش، کیفیت، قیمت‌گذاری و موجودی"
            >
              <div className="producer-help-grid">
                <article className="producer-help-card">
                  <span className="producer-help-card-icon"><Package size={19}/></span>
                  <div><h3>واحد اصلی و واحد دوم</h3>
                    <p>واحد اصلی را دهات تعیین می‌کند و قابل تغییر نیست. واحد دوم اختیاری است و از فهرست انتخاب می‌شود.</p>
                    <ul>
                      <li>مثال: واحد اصلی «کیلوگرم»، واحد دوم «کارتن» و نسبت ۱۰.</li>
                      <li>یعنی هر کارتن دقیقاً معادل ۱۰ کیلوگرم است.</li>
                      <li>قیمت و موجودی همیشه بر اساس واحد اصلی ذخیره می‌شوند.</li>
                    </ul>
                  </div>
                </article>
                <article className="producer-help-card">
                  <span className="producer-help-card-icon"><BadgeCheck size={19}/></span>
                  <div><h3>کیفیت‌های مستقل</h3>
                    <p>هر محصول می‌تواند چهار کیفیت ثابت داشته باشد:</p>
                    <ul>
                      <li>کیفیت عالی، کیفیت خوب، کیفیت متوسط و مخصوص آبگیری.</li>
                      <li>برای هر کیفیت، قیمت و موجودی جداگانه ثبت می‌شود.</li>
                      <li>شناسه پایه محصول تکرار نمی‌شود؛ کیفیت در شناسه نهایی مشخص می‌شود.</li>
                    </ul>
                  </div>
                </article>
                <article className="producer-help-card">
                  <span className="producer-help-card-icon"><CircleDollarSign size={19}/></span>
                  <div><h3>قیمت عادی و تخفیف عمده</h3>
                    <p>قیمت عادی برای یک واحد اصلی ثبت می‌شود. تخفیف‌های عمده فقط به کیفیت انتخاب‌شده تعلق دارند.</p>
                    <ul>
                      <li>پله اول از آستانه ۱۰۰ کیلوگرم (با تبدیل به واحد پایه) آغاز می‌شود؛ پیشنهاد پیش‌فرض ۱۰٪ است.</li>
                      <li>پله دوم از ۱ تن آغاز می‌شود؛ پیشنهاد پیش‌فرض ۲۰٪ است.</li>
                      <li>تخفیف پله دوم نباید از پله اول کمتر باشد؛ هر پله با مقدار صفر غیرفعال می‌شود.</li>
                    </ul>
                  </div>
                </article>
                <article className="producer-help-card">
                  <span className="producer-help-card-icon"><Warehouse size={19}/></span>
                  <div><h3>موجودی انبار</h3>
                    <p>موجودی هر کیفیت جداگانه نگهداری می‌شود.</p>
                    <ul>
                      <li>هنگام افزودن کیفیت جدید، موجودی افتتاحیه همان کیفیت را ثبت کنید.</li>
                      <li>برای کیفیتی که قبلاً ثبت شده، موجودی از این فرم تغییر نمی‌کند.</li>
                      <li>افزایش، کاهش و اصلاح موجودی از بخش انبار انجام می‌شود.</li>
                    </ul>
                  </div>
                </article>
              </div>
              <div className="producer-help-note"><Boxes size={18}/><span>اگر واحد دوم فروش ندارید، گزینه «بدون واحد دوم» را انتخاب کنید. تعریف واحد دوم برای ثبت قیمت یا موجودی الزامی نیست.</span></div>
            </HelpDialog>
          </section>}

          <section className="panel producer-offers-panel">
            <div className="section-title"><div><h2>محصولات من</h2><p>برای مشاهده قیمت و موجودی هر کیفیت، محصول را باز کنید.</p></div><Boxes size={21}/></div>
            <div className="producer-list-tools"><label><Search size={17}/><input aria-label="جستجوی محصولات من" placeholder="جستجوی نام، کد یا دسته محصول" value={offerSearch} onChange={event => setOfferSearch(event.target.value)}/></label><small>{formatNumber(filteredOffers.length)} از {formatNumber(offers.length)} محصول</small></div>
            {filteredOffers.length ? (
              <div className="producer-offers-table-wrap">
                <table className="producer-offers-table">
                  <thead><tr><th>محصول</th><th>کیفیت‌های ثبت‌شده</th><th>قیمت هر واحد</th><th>موجودی آزاد</th><th>جزئیات</th></tr></thead>
                  <tbody>{filteredOffers.map(offer => {
                    const offerId = String(offer._id ?? offer.coreProductId);
                    const qualityStocks = Array.isArray(offer.qualityStocks) ? offer.qualityStocks : [];
                    const expanded = expandedOfferId === offerId;
                    return (
                      <Fragment key={offerId}>
                        <tr
                          className={'producer-offer-summary-row' + (expanded ? ' is-expanded' : '')}
                          tabIndex={0}
                          aria-label={'نمایش جزئیات ' + offer.productName}
                          aria-expanded={expanded}
                          aria-controls={'producer-offer-details-desktop-' + offerId}
                          onClick={() => setExpandedOfferId(current => current === offerId ? null : offerId)}
                          onKeyDown={event => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setExpandedOfferId(current => current === offerId ? null : offerId);
                            }
                          }}
                        >
                          <td className="producer-offer-product">
                            <strong>{offer.productName}</strong>
                            <small>{offer.categoryName} · {offer.productSku} · {offer.unitCode}</small>
                          </td>
                          <td>
                            <span className="producer-offer-quality-count">{formatNumber(qualityStocks.length)} کیفیت</span>
                            <small className="producer-offer-quality-labels">{qualityStocks.map(stock => stock.qualityLabel).filter(Boolean).join('، ') || 'کیفیتی ثبت نشده'}</small>
                          </td>
                          <td className="producer-offer-price-summary">{qualityStocks.length ? qualityStocks.map(stock => <small key={stock.qualityCode}>{stock.qualityLabel || ('کیفیت ' + stock.qualityCode)}: <b>{formatNumber(stock.priceAmount)} ریال</b></small>) : '—'}</td>
                          <td className="producer-offer-stock-summary">
                            <strong>{formatNumber(getOfferAvailableQuantity(offer))} {offer.unitCode}</strong>
                            <small>موجودی آزاد</small>
                          </td>
                          <td>
                            <div className="producer-offer-row-actions">
                              <button type="button" className="secondary small" onClick={event => { event.stopPropagation(); editOffer(offer); }}>ویرایش</button>
                              <ChevronDown className="producer-offer-expand-icon" size={17}/>
                            </div>
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="producer-offer-details-row">
                            <td colSpan={5}>{renderOfferDetails(offer, 'producer-offer-details-desktop-' + offerId)}</td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}</tbody>
                </table>
                <div className="producer-offers-mobile">{filteredOffers.map(offer => {
                  const offerId = String(offer._id ?? offer.coreProductId);
                  const qualityStocks = Array.isArray(offer.qualityStocks) ? offer.qualityStocks : [];
                  const expanded = expandedOfferId === offerId;
                  return (
                    <article className="producer-offer-mobile-card" key={offerId}>
                      <button
                        type="button"
                        className="producer-offer-mobile-summary"
                        aria-expanded={expanded}
                        aria-controls={'producer-offer-details-mobile-' + offerId}
                        onClick={() => setExpandedOfferId(current => current === offerId ? null : offerId)}
                      >
                        <span className="producer-offer-mobile-product">
                          <strong>{offer.productName}</strong>
                          <small>{offer.categoryName} · {offer.productSku} · {offer.unitCode}</small>
                        </span>
                        <span className="producer-offer-mobile-stock">
                          <strong>{formatNumber(getOfferAvailableQuantity(offer))}</strong>
                          <small>{offer.unitCode} آزاد</small>
                        </span>
                        <span className="producer-offer-mobile-quality">{formatNumber(qualityStocks.length)} کیفیت</span>
                        <ChevronDown className="producer-offer-expand-icon" size={17}/>
                      </button>
                      <div className="producer-mobile-prices">{qualityStocks.map(stock => <small key={stock.qualityCode}>{stock.qualityLabel || ('کیفیت ' + stock.qualityCode)}: <b>{formatNumber(stock.priceAmount)} ریال</b></small>)}</div>
                      {expanded && renderOfferDetails(offer, 'producer-offer-details-mobile-' + offerId)}
                    </article>
                  );
                })}</div>
              </div>
            ) : <div className="producer-empty-offers"><Boxes size={28}/><strong>{offers.length ? 'محصولی با این جستجو پیدا نشد' : 'هنوز عرضه‌ای ثبت نشده است'}</strong><p>{offers.length ? 'نام یا کد دیگری را جستجو کنید.' : 'برای شروع، عرضه محصول را ثبت کنید.'}</p>{!offers.length && <button type="button" className="primary small" onClick={() => { setOfferFormOpen(true); requestAnimationFrame(() => document.getElementById('producer-offer-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }}>ثبت عرضه محصول</button>}</div>}
          </section>
        </div>
      </>}

      <footer>سامانه سرویس‌دهندگان دهات · سفارش و کیف پول از هسته مرکزی · قیمت و موجودی عرضه در زیرسیستم سرویس‌دهندگان · گردش انبار و قیمت‌گذاری گروهی دارای سابقه حسابرسی هستند.</footer>
          </div>
        </div>
      </div>
    </main>
  );
}

