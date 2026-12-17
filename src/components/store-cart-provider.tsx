'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CatalogProduct } from '@/lib/catalog';
import { catalogMediaUrl, catalogProductImage, catalogUnitName } from '@/lib/catalog';
import { coreRequest } from '@/lib/core-api';

export type CartDeliveryMethod = 'platform_express' | 'platform_shared' | 'seller_delivery' | 'customer_pickup';
export type CartPaymentMethod = 'wallet' | 'online' | 'pay_on_delivery';
export type CustomerDeliveryAddress = {
  id: string;
  title: string;
  province: string;
  city: string;
  fullAddress: string;
  location: { type: 'Point'; coordinates: [number, number] };
  isDefault: boolean;
  updatedAt?: string | null;
};
export type StoreCartSellerSelection = {
  sellerType: 'producer' | 'business';
  sellerId: string;
  offerId: string;
  sellerName: string;
  sellerCode?: string;
  secondaryUnitCode?: string;
  secondaryToBaseNumerator?: number;
  secondaryToBaseDenominator?: number;
};

function cartItemKey(productId: string, unitCode: string, qualityCode: string, seller?: Partial<StoreCartSellerSelection>) {
  return [
    productId, unitCode, qualityCode, seller?.sellerType || '',
    seller?.sellerId || '', seller?.offerId || '',
  ].join('::');
}

export type StoreCartItem = {
  id: string;
  productId: string;
  slug: string;
  name: string;
  title: string;
  sku: string;
  productSku: string;
  qualityCode: string;
  qualityLabel: string;
  qualityOptions: Array<{ code: string; label: string; isActive?: boolean }>;
  sellerType?: 'producer' | 'business';
  sellerId?: string;
  offerId?: string;
  sellerName?: string;
  sellerCode?: string;
  imageUrl: string;
  imageAlt: string;
  categoryName: string;
  unitCode: string;
  unitName: string;
  baseUnitCode: string;
  unitOptions: Array<{ code: string; name: string; factorToBase?: number }>;
  quantity: number;
  isAvailable?: boolean;
};

type StoreCartState = {
  guestCartId: string;
  items: StoreCartItem[];
  deliveryMethod: CartDeliveryMethod;
  paymentMethod: CartPaymentMethod;
  note: string;
};

type CartApiItem = {
  id?: string;
  productId: string;
  slug?: string;
  name?: string;
  title?: string;
  sku?: string;
  productSku?: string;
  qualityCode?: string;
  qualityLabel?: string;
  qualityOptions?: Array<{ code: string; label: string; isActive?: boolean }>;
  sellerType?: 'producer' | 'business';
  sellerId?: string;
  offerId?: string;
  sellerName?: string;
  sellerCode?: string;
  imageUrl?: string;
  imageAlt?: string;
  categoryName?: string;
  unitCode: string;
  unitName?: string;
  unitOptions?: Array<{ code: string; name?: string; factorToBase?: number }>;
  quantity: number;
  isAvailable?: boolean;
};

type CartApiResponse = {
  items?: CartApiItem[];
  deliveryMethod?: CartDeliveryMethod;
  paymentMethod?: CartPaymentMethod;
  note?: string;
  skippedUnavailableCount?: number;
};

type StoreCartContextValue = StoreCartState & {
  ready: boolean;
  authenticated: boolean;
  syncError: string;
  syncNotice: string;
  count: number;
  deliveryAddresses: CustomerDeliveryAddress[];
  deliveryAddressesLoading: boolean;
  selectedDeliveryAddressId: string;
  selectedDeliveryAddress: CustomerDeliveryAddress | null;
  setSelectedDeliveryAddressId: (addressId: string) => void;
  refreshDeliveryAddresses: () => Promise<void>;
  addItem: (product: CatalogProduct, unitCode?: string, quantity?: number, qualityCode?: string, seller?: StoreCartSellerSelection) => void;
  setQuantity: (itemId: string, quantity: number) => void;
  setUnit: (itemId: string, unitCode: string, currentFactorToBase?: number, nextFactorToBase?: number) => void;
  setQuality: (itemId: string, qualityCode: string) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  setDeliveryMethod: (method: CartDeliveryMethod) => void;
  setPaymentMethod: (method: CartPaymentMethod) => void;
  setNote: (note: string) => void;
  syncWithAccount: () => Promise<void>;
  resetSessionCart: () => void;
};

const STORAGE_KEY = 'dehaat.store-cart.v1';
const DELIVERY_ADDRESS_STORAGE_KEY = 'dehaat.delivery-address.v1';
const unclassifiedQuality = { code: '0', label: 'طبقه‌بندی‌نشده' };
const CART_QUALITY_OPTIONS = [
  { code: '1', label: 'کیفیت عالی' },
  { code: '2', label: 'کیفیت خوب' },
  { code: '3', label: 'کیفیت متوسط' },
  { code: '4', label: 'مخصوص آبگیری' },
];

export function unitConversionFactor(unitCode: string, baseUnitCode: string): number | null {
  const unit = String(unitCode || '').toLowerCase();
  const base = String(baseUnitCode || '').toLowerCase();
  if (!unit || !base) return null;
  if (unit === base) return 1;
  const massToGram: Record<string, number> = { g: 1, kg: 1000, ton: 1000000 };
  if (massToGram[unit] && massToGram[base]) return massToGram[unit] / massToGram[base];
  const volumeToMl: Record<string, number> = { ml: 1, l: 1000 };
  if (volumeToMl[unit] && volumeToMl[base]) return volumeToMl[unit] / volumeToMl[base];
  return null;
}

function itemUnitConversionFactor(item: StoreCartItem, unitCode: string): number | null {
  const storedFactor = Number(item.unitOptions.find(option => option.code === unitCode)?.factorToBase);
  if (Number.isFinite(storedFactor) && storedFactor > 0) return storedFactor;
  return unitConversionFactor(unitCode, item.baseUnitCode);
}

function validUnitFactor(value: number | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1000000;
}

function productQualityOptions(_product: CatalogProduct) {
  return CART_QUALITY_OPTIONS;
}
function normalizeDeliveryMethod(value: unknown): CartDeliveryMethod {
  if (
    value === 'platform_express' ||
    value === 'platform_shared' ||
    value === 'seller_delivery' ||
    value === 'customer_pickup'
  ) return value;
  // Migrate carts saved by the previous three-option checkout.
  if (value === 'platform_logistics') return 'platform_shared';
  return 'platform_shared';
}

const initialState: StoreCartState = {
  guestCartId: '',
  items: [],
  deliveryMethod: 'platform_shared',
  paymentMethod: 'wallet',
  note: '',
};

const StoreCartContext = createContext<StoreCartContextValue | null>(null);

function createGuestCartId() {
  if (typeof window !== 'undefined' && window.crypto?.randomUUID) return window.crypto.randomUUID();
  return 'guest-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

function normalizeState(value: unknown): StoreCartState {
  const raw = value && typeof value === 'object' ? value as Partial<StoreCartState> : {};
  const items = Array.isArray(raw.items) ? raw.items.filter((item): item is StoreCartItem => {
    return Boolean(item && typeof item === 'object' &&
      typeof item.id === 'string' && typeof item.productId === 'string' &&
      typeof item.name === 'string' && typeof item.unitCode === 'string' &&
      Number.isFinite(item.quantity) && item.quantity >= 0.001 && item.quantity <= 9999 &&
      Math.abs(item.quantity * 1000 - Math.round(item.quantity * 1000)) < 0.000001);
  }).map(item => {
    const storedQualityCode = String(item.qualityCode || '1').toUpperCase();
    const legacyQuality = !CART_QUALITY_OPTIONS.some(option => option.code === storedQualityCode);
    const qualityOptions = [
      ...CART_QUALITY_OPTIONS,
      ...(legacyQuality ? [{ code: storedQualityCode, label: item.qualityLabel || (storedQualityCode === '0' ? unclassifiedQuality.label : 'کیفیت قدیمی'), isActive: false }] : []),
    ];
    const selectedQuality = qualityOptions.find(option => option.code === storedQualityCode) || CART_QUALITY_OPTIONS[0];
    const qualityCode = selectedQuality.code;
    const productSku = item.productSku || item.sku || '';
    const unitOptions = Array.isArray(item.unitOptions) && item.unitOptions.length
      ? item.unitOptions.filter(option => option && typeof option.code === 'string' && typeof option.name === 'string')
      : [{ code: item.unitCode, name: item.unitName || catalogUnitName(item.unitCode) }];
    const baseUnitCode = item.baseUnitCode || unitOptions[0]?.code || item.unitCode;
    return {
      ...item,
      id: cartItemKey(item.productId, item.unitCode, qualityCode, item),
      productSku,
      baseUnitCode,
      qualityCode,
      qualityLabel: selectedQuality.label,
      qualityOptions,
      sku: productSku + qualityCode,
      quantity: Math.min(9999, Math.round(item.quantity * 1000) / 1000),
      unitOptions,
    };
  }) : [];
  const deliveryMethod = normalizeDeliveryMethod(raw.deliveryMethod);
  const paymentMethod: CartPaymentMethod =
    raw.paymentMethod === 'online' || raw.paymentMethod === 'pay_on_delivery'
      ? raw.paymentMethod : 'wallet';
  return {
    guestCartId: typeof raw.guestCartId === 'string' && raw.guestCartId.length >= 16 ? raw.guestCartId : createGuestCartId(),
    items,
    deliveryMethod,
    paymentMethod,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 1000) : '',
  };
}

function toApiPayload(cart: StoreCartState) {
  return {
    items: cart.items.map(item => ({
      productId: item.productId,
      unitCode: item.unitCode,
      quantity: item.quantity,
      qualityCode: item.qualityCode,
      ...(item.sellerType && item.sellerId && item.offerId ? {
        sellerType: item.sellerType,
        sellerId: item.sellerId,
        offerId: item.offerId,
        ...(item.sellerName ? { sellerName: item.sellerName } : {}),
        ...(item.sellerCode ? { sellerCode: item.sellerCode } : {}),
      } : {}),
    })),
    deliveryMethod: cart.deliveryMethod,
    paymentMethod: cart.paymentMethod,
    note: cart.note,
  };
}

function fromApiCart(value: CartApiResponse): StoreCartState {
  const items = Array.isArray(value.items) ? value.items.map(item => {
    const storedQualityCode = String(item.qualityCode || '1').toUpperCase();
    const legacyQuality = !CART_QUALITY_OPTIONS.some(option => option.code === storedQualityCode);
    const qualityOptions = [
      ...CART_QUALITY_OPTIONS,
      ...(legacyQuality ? [{ code: storedQualityCode, label: item.qualityLabel || (storedQualityCode === '0' ? unclassifiedQuality.label : 'کیفیت قدیمی'), isActive: false }] : []),
    ];
    const selectedQuality = qualityOptions.find(option => option.code === storedQualityCode) || CART_QUALITY_OPTIONS[0];
    const qualityCode = selectedQuality.code;
    const productSku = item.productSku || item.sku || '';
    const unitOptions = (item.unitOptions?.length ? item.unitOptions : [{ code: item.unitCode }])
      .map(option => ({ code: option.code, name: catalogUnitName(option.code) }));
    const baseUnitCode = unitOptions[0]?.code || item.unitCode;
    return {
    id: cartItemKey(item.productId, item.unitCode, qualityCode, item),
    productId: item.productId,
    slug: item.slug || '',
    name: item.name || 'محصول',
    title: item.title || item.name || 'محصول',
    sku: item.sku || productSku + qualityCode,
    productSku,
    qualityCode,
    qualityLabel: selectedQuality?.label || item.qualityLabel || unclassifiedQuality.label,
    qualityOptions,
    ...(item.sellerType && item.sellerId && item.offerId ? {
      sellerType: item.sellerType,
      sellerId: item.sellerId,
      offerId: item.offerId,
      ...(item.sellerName ? { sellerName: item.sellerName } : {}),
      ...(item.sellerCode ? { sellerCode: item.sellerCode } : {}),
    } : {}),
    imageUrl: catalogMediaUrl(item.imageUrl) || '',
    imageAlt: item.imageAlt || item.name || 'تصویر محصول',
    categoryName: item.categoryName || '',
    unitCode: item.unitCode,
    unitName: catalogUnitName(item.unitCode),
    baseUnitCode,
    unitOptions,
    quantity: Math.max(0.001, Math.min(9999, Math.round((Number(item.quantity) || 1) * 1000) / 1000)),
    isAvailable: item.isAvailable !== false,
  };
  }) : [];
  return {
    guestCartId: createGuestCartId(),
    items,
    deliveryMethod: normalizeDeliveryMethod(value.deliveryMethod),
    paymentMethod: value.paymentMethod || 'wallet',
    note: typeof value.note === 'string' ? value.note : '',
  };
}

function persistGuestCart(cart: StoreCartState) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch { /* Browser storage is optional for guest carts. */ }
}

export function StoreCartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<StoreCartState>(initialState);
  const [ready, setReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [deliveryAddresses, setDeliveryAddresses] = useState<CustomerDeliveryAddress[]>([]);
  const [deliveryAddressesLoading, setDeliveryAddressesLoading] = useState(false);
  const [selectedDeliveryAddressId, setSelectedDeliveryAddressIdState] = useState('');
  const cartRef = useRef<StoreCartState>(initialState);
  const authenticatedRef = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const commit = useCallback((next: StoreCartState) => {
    cartRef.current = next;
    setCart(next);
    setSyncNotice('');
    if (!authenticatedRef.current) {
      persistGuestCart(next);
      return;
    }
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await coreRequest('/customer/cart', { method: 'PUT', body: JSON.stringify(toApiPayload(next)) });
        setSyncError('');
      })
      .catch(reason => {
        setSyncError(reason instanceof Error ? reason.message : 'ذخیره سبد در حساب مشتری انجام نشد.');
      });
  }, []);

  const refreshDeliveryAddresses = useCallback(async () => {
    if (!authenticatedRef.current) {
      setDeliveryAddresses([]);
      setSelectedDeliveryAddressIdState('');
      return;
    }
    setDeliveryAddressesLoading(true);
    try {
      const result = await coreRequest<CustomerDeliveryAddress[]>('/customer/addresses');
      const addresses = Array.isArray(result) ? result.filter(address =>
        address && typeof address.id === 'string' &&
        address.location?.type === 'Point' &&
        Array.isArray(address.location.coordinates) &&
        address.location.coordinates.length === 2 &&
        address.location.coordinates.every(Number.isFinite),
      ) : [];
      let storedId = '';
      try { storedId = window.localStorage.getItem(DELIVERY_ADDRESS_STORAGE_KEY) || ''; } catch { /* Storage is optional. */ }
      const manualSelection = addresses.find(address => address.id === storedId) || null;
      const selected = manualSelection || addresses.find(address => address.isDefault) || addresses[0] || null;
      setDeliveryAddresses(addresses);
      setSelectedDeliveryAddressIdState(selected?.id || '');
      try {
        // Persist only an explicit user choice. An automatically selected default
        // is resolved again on refresh so later default-address changes take effect.
        if (manualSelection) window.localStorage.setItem(DELIVERY_ADDRESS_STORAGE_KEY, manualSelection.id);
        else window.localStorage.removeItem(DELIVERY_ADDRESS_STORAGE_KEY);
      } catch { /* Storage is optional. */ }
    } catch {
      setDeliveryAddresses([]);
      setSelectedDeliveryAddressIdState('');
    } finally {
      setDeliveryAddressesLoading(false);
    }
  }, []);

  const setSelectedDeliveryAddressId = useCallback((addressId: string) => {
    const normalizedId = String(addressId || '').trim();
    if (!normalizedId) {
      setSelectedDeliveryAddressIdState('');
      try { window.localStorage.removeItem(DELIVERY_ADDRESS_STORAGE_KEY); } catch { /* Storage is optional. */ }
      return;
    }
    if (!deliveryAddresses.some(address => address.id === normalizedId)) return;
    setSelectedDeliveryAddressIdState(normalizedId);
    try { window.localStorage.setItem(DELIVERY_ADDRESS_STORAGE_KEY, normalizedId); } catch { /* Storage is optional. */ }
  }, [deliveryAddresses]);

  const selectedDeliveryAddress = useMemo(
    () => deliveryAddresses.find(address => address.id === selectedDeliveryAddressId) || null,
    [deliveryAddresses, selectedDeliveryAddressId],
  );

  const mergeGuestCart = useCallback(async (guest: StoreCartState) => {
    const result = await coreRequest<CartApiResponse>('/customer/cart/merge', {
      method: 'POST',
      body: JSON.stringify({
        ...toApiPayload(guest),
        mergeId: guest.guestCartId || createGuestCartId(),
      }),
    });
    const next = fromApiCart(result);
    authenticatedRef.current = true;
    setAuthenticated(true);
    setSyncError('');
    setSyncNotice(result.skippedUnavailableCount
      ? `${result.skippedUnavailableCount.toLocaleString('fa-IR')} قلم ناموجود از سبد مهمان منتقل نشد و از سبد حساب کنار گذاشته شد.`
      : '');
    cartRef.current = next;
    setCart(next);
    try { window.localStorage.removeItem(STORAGE_KEY); } catch { /* Ignore unavailable browser storage. */ }
  }, []);

  const syncWithAccount = useCallback(async () => {
    if (authenticatedRef.current) {
      const current = await coreRequest<CartApiResponse>('/customer/cart');
      const next = fromApiCart(current);
      cartRef.current = next;
      setCart(next);
      setSyncError('');
      await refreshDeliveryAddresses();
      return;
    }
    const guest = cartRef.current;
    try {
      await mergeGuestCart(guest);
    } catch {
      // Authentication is already established. If guest-cart migration fails,
      // load the customer's server cart instead of leaving the UI in guest mode.
      const current = await coreRequest<CartApiResponse>('/customer/cart');
      const next = fromApiCart(current);
      authenticatedRef.current = true;
      setAuthenticated(true);
      setSyncError('');
      setSyncNotice('سبد خرید حساب شما بارگذاری شد؛ انتقال اقلام سبد مهمان در تلاش بعدی انجام می‌شود.');
      cartRef.current = next;
      setCart(next);
      // Keep the guest snapshot in local storage so a later page load can retry
      // the idempotent merge when the temporary API problem has cleared.
    }
    await refreshDeliveryAddresses();
  }, [mergeGuestCart, refreshDeliveryAddresses]);

  const resetSessionCart = useCallback(() => {
    authenticatedRef.current = false;
    setAuthenticated(false);
    setSyncError('');
    setSyncNotice('');
    setDeliveryAddresses([]);
    setDeliveryAddressesLoading(false);
    setSelectedDeliveryAddressIdState('');
    try { window.localStorage.removeItem(DELIVERY_ADDRESS_STORAGE_KEY); } catch { /* Storage is optional. */ }
    saveQueue.current = Promise.resolve();
    const next = { ...initialState, guestCartId: createGuestCartId() };
    cartRef.current = next;
    setCart(next);
    persistGuestCart(next);
  }, []);

  useEffect(() => {
    let alive = true;
    async function initialize() {
      let guest = initialState;
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) guest = normalizeState(JSON.parse(stored));
      } catch {
        guest = { ...initialState, guestCartId: createGuestCartId() };
      }
      if (!guest.guestCartId) guest.guestCartId = createGuestCartId();
      cartRef.current = guest;
      if (alive) setCart(guest);

      try {
        await coreRequest('/customer/auth/me');
        await mergeGuestCart(guest);
        await refreshDeliveryAddresses();
      } catch {
        // Guests keep their cart locally; a later successful login triggers the same merge.
      } finally {
        if (alive) setReady(true);
      }
    }
    void initialize();
    return () => { alive = false; };
  }, [mergeGuestCart, refreshDeliveryAddresses]);

  useEffect(() => {
    const syncOtherTab = (event: StorageEvent) => {
      if (authenticatedRef.current || event.key !== STORAGE_KEY) return;
      if (!event.newValue) return;
      try {
        const next = normalizeState(JSON.parse(event.newValue));
        cartRef.current = next;
        setCart(next);
      } catch { /* Ignore malformed cross-tab guest-cart updates. */ }
    };
    window.addEventListener('storage', syncOtherTab);
    return () => window.removeEventListener('storage', syncOtherTab);
  }, []);

  const addItem = useCallback((
    product: CatalogProduct,
    requestedUnitCode?: string,
    requestedQuantity = 1,
    requestedQualityCode?: string,
    seller?: StoreCartSellerSelection,
  ) => {
    const secondaryUnitCode = String(seller?.secondaryUnitCode ?? '').trim();
    const secondaryNumerator = Number(seller?.secondaryToBaseNumerator);
    const secondaryDenominator = Number(seller?.secondaryToBaseDenominator);
    const secondaryFactor = validUnitFactor(secondaryNumerator / secondaryDenominator)
      && Number.isSafeInteger(secondaryNumerator) && Number.isSafeInteger(secondaryDenominator)
      ? secondaryNumerator / secondaryDenominator
      : null;
    const unitCodes = [...new Set([
      product.baseUnitCode,
      ...(product.alternativeUnitCodes || []),
      ...(secondaryUnitCode && secondaryFactor !== null ? [secondaryUnitCode] : []),
    ].filter(Boolean))];
    const unitOptions = unitCodes.map(code => ({
      code,
      name: code === secondaryUnitCode ? secondaryUnitCode : catalogUnitName(code),
      ...(code === secondaryUnitCode && secondaryFactor !== null ? { factorToBase: secondaryFactor } : {}),
    }));
    const unitCode = unitCodes.includes(requestedUnitCode || '') ? requestedUnitCode as string : product.baseUnitCode;
    const qualityOptions = productQualityOptions(product);
    const selectedQuality = qualityOptions.find(option => option.code === requestedQualityCode) || qualityOptions[0] || unclassifiedQuality;
    const qualityCode = selectedQuality.code;
    const id = cartItemKey(product._id, unitCode, qualityCode, seller);
    const quantityToAdd = Math.max(1, Math.min(9999, Math.floor(Number.isFinite(requestedQuantity) ? requestedQuantity : 1)));
    const categoryName = typeof product.categoryId === 'object' ? product.categoryId.name : '';
    const current = cartRef.current;
    const existing = current.items.find(item => item.id === id);
    const next: StoreCartState = existing
      ? { ...current, items: current.items.map(item => item.id === id ? { ...item, quantity: Math.min(9999, item.quantity + quantityToAdd) } : item) }
      : {
          ...current,
          items: [...current.items, {
            id, productId: product._id, slug: product.slug || product.sku,
            name: product.name, title: product.title || product.name, sku: product.sku + qualityCode,
            productSku: product.sku, qualityCode, qualityLabel: selectedQuality.label, qualityOptions,
            ...(seller ? {
              sellerType: seller.sellerType,
              sellerId: seller.sellerId,
              offerId: seller.offerId,
              sellerName: seller.sellerName,
              ...(seller.sellerCode ? { sellerCode: seller.sellerCode } : {}),
            } : {}),
            imageUrl: catalogProductImage(product), imageAlt: product.imageAlt || product.name,
            categoryName, unitCode, unitName: catalogUnitName(unitCode), baseUnitCode: product.baseUnitCode, unitOptions, quantity: quantityToAdd,
          }],
        };
    commit(next);
  }, [commit]);

  const setQuantity = useCallback((itemId: string, quantity: number) => {
    if (!Number.isFinite(quantity)) return;
    const nextQuantity = Math.max(0.001, Math.min(9999, Math.round(quantity * 1000) / 1000));
    const current = cartRef.current;
    commit({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, quantity: nextQuantity } : item),
    });
  }, [commit]);

  const setUnit = useCallback((
    itemId: string,
    unitCode: string,
    currentFactorOverride?: number,
    nextFactorOverride?: number,
  ) => {
    const current = cartRef.current;
    const item = current.items.find(line => line.id === itemId);
    const option = item?.unitOptions.find(unit => unit.code === unitCode);
    if (!item || !option) return;
    const baseUnitCode = item.baseUnitCode || item.unitOptions[0]?.code || item.unitCode;
    const currentFactor = validUnitFactor(currentFactorOverride)
      ? currentFactorOverride
      : itemUnitConversionFactor(item, item.unitCode);
    const nextFactor = validUnitFactor(nextFactorOverride)
      ? nextFactorOverride
      : itemUnitConversionFactor(item, unitCode);
    if (currentFactor === null || nextFactor === null) return;
    const baseQuantity = item.quantity * currentFactor;
    const rawNextQuantity = baseQuantity / nextFactor;
    const nextQuantity = Math.round(rawNextQuantity * 1000) / 1000;
    if (nextQuantity < 0.001 || nextQuantity > 9999 ||
      Math.abs(nextQuantity * nextFactor - baseQuantity) > Math.max(0.000001, Math.abs(baseQuantity) * 0.000000001)) return;
    const nextId = cartItemKey(item.productId, unitCode, item.qualityCode, item);
    const duplicate = current.items.find(line => line.id === nextId && line.id !== itemId);
    const unitOptions = item.unitOptions.map(unit => unit.code === unitCode
      ? { ...unit, factorToBase: nextFactor }
      : unit);
    const nextItems = duplicate
      ? current.items.filter(line => line.id !== itemId).map(line => line.id === nextId
          ? { ...line, quantity: Math.min(9999, Math.round((line.quantity + nextQuantity) * 1000) / 1000) }
          : line)
      : current.items.map(line => line.id === itemId
          ? { ...line, id: nextId, unitCode, unitName: option.name, baseUnitCode, unitOptions, quantity: nextQuantity }
          : line);
    commit({ ...current, items: nextItems });
  }, [commit]);

  const setQuality = useCallback((itemId: string, qualityCode: string) => {
    const current = cartRef.current;
    const item = current.items.find(line => line.id === itemId);
    if (!item) return;
    const selectedQuality = item.qualityOptions.find(option => option.code === qualityCode);
    if (!selectedQuality || selectedQuality.isActive === false) return;
    // The offer belongs to the seller/product, while each quality has its own
    // price and stock bucket. Keep the seller reference and revalidate the new quality at display/checkout time.
    const seller = item;
    const nextId = cartItemKey(item.productId, item.unitCode, qualityCode, seller);
    const duplicate = current.items.find(line => line.id === nextId && line.id !== itemId);
    const nextItems = duplicate
      ? current.items.filter(line => line.id !== itemId).map(line => line.id === nextId
          ? { ...line, quantity: Math.min(9999, Math.round((line.quantity + item.quantity) * 1000) / 1000) }
          : line)
      : current.items.map(line => line.id === itemId
          ? { ...line, id: nextId, qualityCode, qualityLabel: selectedQuality.label, sku: line.productSku + qualityCode }
          : line);
    commit({ ...current, items: nextItems });
  }, [commit]);

  const removeItem = useCallback((itemId: string) => {
    const current = cartRef.current;
    commit({ ...current, items: current.items.filter(item => item.id !== itemId) });
  }, [commit]);

  const clearCart = useCallback(() => {
    commit({ ...cartRef.current, items: [] });
  }, [commit]);

  const setDeliveryMethod = useCallback((deliveryMethod: CartDeliveryMethod) => {
    commit({ ...cartRef.current, deliveryMethod });
  }, [commit]);

  const setPaymentMethod = useCallback((paymentMethod: CartPaymentMethod) => {
    commit({ ...cartRef.current, paymentMethod });
  }, [commit]);

  const setNote = useCallback((note: string) => {
    commit({ ...cartRef.current, note: note.slice(0, 1000) });
  }, [commit]);

  const value = useMemo<StoreCartContextValue>(() => ({
    ...cart,
    ready,
    authenticated,
    syncError,
    syncNotice,
    count: cart.items.length,
    deliveryAddresses,
    deliveryAddressesLoading,
    selectedDeliveryAddressId,
    selectedDeliveryAddress,
    setSelectedDeliveryAddressId,
    refreshDeliveryAddresses,
    addItem, setQuantity, setUnit, setQuality, removeItem, clearCart,
    setDeliveryMethod, setPaymentMethod, setNote,
    syncWithAccount, resetSessionCart,
  }), [cart, ready, authenticated, syncError, syncNotice, deliveryAddresses, deliveryAddressesLoading,
    selectedDeliveryAddressId, selectedDeliveryAddress, setSelectedDeliveryAddressId, refreshDeliveryAddresses,
    addItem, setQuantity, setUnit, removeItem, clearCart,
    setDeliveryMethod, setPaymentMethod, setNote, syncWithAccount, resetSessionCart, setQuality]);

  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>;
}

export function useStoreCart() {
  const value = useContext(StoreCartContext);
  if (!value) throw new Error('useStoreCart must be used within StoreCartProvider.');
  return value;
}
