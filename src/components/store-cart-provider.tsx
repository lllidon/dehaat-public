'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CatalogProduct } from '@/lib/catalog';
import { catalogMediaUrl, catalogProductImage, catalogUnitName } from '@/lib/catalog';
import { coreRequest } from '@/lib/core-api';

export type CartDeliveryMethod = 'platform_logistics' | 'seller_delivery' | 'customer_pickup';
export type CartPaymentMethod = 'wallet' | 'online' | 'pay_on_delivery';
export type StoreCartSellerSelection = {
  sellerType: 'producer' | 'business';
  sellerId: string;
  offerId: string;
  sellerName: string;
  sellerCode?: string;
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
  unitOptions: Array<{ code: string; name: string }>;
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
  unitOptions?: Array<{ code: string; name?: string }>;
  quantity: number;
  isAvailable?: boolean;
};

type CartApiResponse = {
  items?: CartApiItem[];
  deliveryMethod?: CartDeliveryMethod;
  paymentMethod?: CartPaymentMethod;
  note?: string;
};

type StoreCartContextValue = StoreCartState & {
  ready: boolean;
  authenticated: boolean;
  syncError: string;
  count: number;
  addItem: (product: CatalogProduct, unitCode?: string, quantity?: number, qualityCode?: string, seller?: StoreCartSellerSelection) => void;
  setQuantity: (itemId: string, quantity: number) => void;
  setUnit: (itemId: string, unitCode: string) => void;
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
const unclassifiedQuality = { code: '0', label: 'طبقه‌بندی‌نشده' };
function productQualityOptions(product: CatalogProduct) {
  const category = typeof product.categoryId === 'object' ? product.categoryId : null;
  const root = Number(category?.level) === 1
    ? category
    : category?.parentId && typeof category.parentId === 'object' ? category.parentId : null;
  const options = product.qualityOptions?.length ? product.qualityOptions : (root?.qualityLevels || []);
  return options.filter(option => option.isActive !== false)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
    .map(option => ({ code: String(option.code).toUpperCase(), label: option.label }));
}
const initialState: StoreCartState = {
  guestCartId: '',
  items: [],
  deliveryMethod: 'platform_logistics',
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
      Number.isInteger(item.quantity) && item.quantity > 0);
  }).map(item => {
    const qualityOptions = Array.isArray(item.qualityOptions) ? item.qualityOptions : [];
    const selectedQuality = qualityOptions.find(option => option.code === item.qualityCode) || qualityOptions[0];
    const qualityCode = selectedQuality?.code || unclassifiedQuality.code;
    const productSku = item.productSku || item.sku || '';
    return {
      ...item,
      id: cartItemKey(item.productId, item.unitCode, qualityCode, item),
      productSku,
      qualityCode,
      qualityLabel: selectedQuality?.label || item.qualityLabel || unclassifiedQuality.label,
      qualityOptions,
      sku: productSku + qualityCode,
      quantity: Math.min(9999, item.quantity),
      unitOptions: Array.isArray(item.unitOptions) && item.unitOptions.length
        ? item.unitOptions.filter(option => option && typeof option.code === 'string' && typeof option.name === 'string')
        : [{ code: item.unitCode, name: item.unitName || catalogUnitName(item.unitCode) }],
    };
  }) : [];
  const deliveryMethod: CartDeliveryMethod =
    raw.deliveryMethod === 'seller_delivery' || raw.deliveryMethod === 'customer_pickup'
      ? raw.deliveryMethod : 'platform_logistics';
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
    const qualityOptions = Array.isArray(item.qualityOptions) ? item.qualityOptions : [];
    const selectedQuality = qualityOptions.find(option => option.code === item.qualityCode) || qualityOptions[0];
    const qualityCode = selectedQuality?.code || unclassifiedQuality.code;
    const productSku = item.productSku || item.sku || '';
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
    unitOptions: (item.unitOptions?.length ? item.unitOptions : [{ code: item.unitCode }])
      .map(option => ({ code: option.code, name: catalogUnitName(option.code) })),
    quantity: Math.max(1, Math.min(9999, Number(item.quantity) || 1)),
    isAvailable: item.isAvailable !== false,
  };
  }) : [];
  return {
    guestCartId: createGuestCartId(),
    items,
    deliveryMethod: value.deliveryMethod || 'platform_logistics',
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
  const cartRef = useRef<StoreCartState>(initialState);
  const authenticatedRef = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const commit = useCallback((next: StoreCartState) => {
    cartRef.current = next;
    setCart(next);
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
      return;
    }
    const guest = cartRef.current;
    await mergeGuestCart(guest);
  }, [mergeGuestCart]);

  const resetSessionCart = useCallback(() => {
    authenticatedRef.current = false;
    setAuthenticated(false);
    setSyncError('');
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
      } catch {
        // Guests keep their cart locally; a later successful login triggers the same merge.
      } finally {
        if (alive) setReady(true);
      }
    }
    void initialize();
    return () => { alive = false; };
  }, [mergeGuestCart]);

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
    const unitCodes = [...new Set([product.baseUnitCode, ...(product.alternativeUnitCodes || [])].filter(Boolean))];
    const unitOptions = unitCodes.map(code => ({ code, name: catalogUnitName(code) }));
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
            categoryName, unitCode, unitName: catalogUnitName(unitCode), unitOptions, quantity: quantityToAdd,
          }],
        };
    commit(next);
  }, [commit]);

  const setQuantity = useCallback((itemId: string, quantity: number) => {
    const nextQuantity = Math.max(1, Math.min(9999, Math.floor(quantity)));
    const current = cartRef.current;
    commit({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, quantity: nextQuantity } : item),
    });
  }, [commit]);

  const setUnit = useCallback((itemId: string, unitCode: string) => {
    const current = cartRef.current;
    const item = current.items.find(line => line.id === itemId);
    const option = item?.unitOptions.find(unit => unit.code === unitCode);
    if (!item || !option) return;
    const nextId = cartItemKey(item.productId, unitCode, item.qualityCode, item);
    const duplicate = current.items.find(line => line.id === nextId && line.id !== itemId);
    const nextItems = duplicate
      ? current.items.filter(line => line.id !== itemId).map(line => line.id === nextId
          ? { ...line, quantity: Math.min(9999, line.quantity + item.quantity) }
          : line)
      : current.items.map(line => line.id === itemId
          ? { ...line, id: nextId, unitCode, unitName: option.name }
          : line);
    commit({ ...current, items: nextItems });
  }, [commit]);

  const setQuality = useCallback((itemId: string, qualityCode: string) => {
    const current = cartRef.current;
    const item = current.items.find(line => line.id === itemId);
    if (!item) return;
    const selectedQuality = item.qualityOptions.find(option => option.code === qualityCode);
    if (!selectedQuality || selectedQuality.isActive === false) return;
    // A seller was selected for the previous quality. Clear it when quality
    // changes so a different stock bucket cannot inherit the old seller offer.
    const seller = qualityCode === item.qualityCode ? item : undefined;
    const nextId = cartItemKey(item.productId, item.unitCode, qualityCode, seller);
    const duplicate = current.items.find(line => line.id === nextId && line.id !== itemId);
    const nextItems = duplicate
      ? current.items.filter(line => line.id !== itemId).map(line => line.id === nextId
          ? { ...line, quantity: Math.min(9999, line.quantity + item.quantity) }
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
    count: cart.items.reduce((total, item) => total + item.quantity, 0),
    addItem, setQuantity, setUnit, setQuality, removeItem, clearCart,
    setDeliveryMethod, setPaymentMethod, setNote,
    syncWithAccount, resetSessionCart,
  }), [cart, ready, authenticated, syncError, addItem, setQuantity, setUnit, removeItem, clearCart,
    setDeliveryMethod, setPaymentMethod, setNote, syncWithAccount, resetSessionCart, setQuality]);

  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>;
}

export function useStoreCart() {
  const value = useContext(StoreCartContext);
  if (!value) throw new Error('useStoreCart must be used within StoreCartProvider.');
  return value;
}
