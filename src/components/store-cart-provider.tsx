'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { CatalogProduct } from '@/lib/catalog';
import { catalogProductImage, catalogUnitName } from '@/lib/catalog';

export type CartDeliveryMethod = 'platform_logistics' | 'seller_delivery' | 'customer_pickup';
export type CartPaymentMethod = 'wallet' | 'online' | 'pay_on_delivery';

export type StoreCartItem = {
  id: string;
  productId: string;
  slug: string;
  name: string;
  title: string;
  sku: string;
  imageUrl: string;
  imageAlt: string;
  categoryName: string;
  unitCode: string;
  unitName: string;
  unitOptions: Array<{ code: string; name: string }>;
  quantity: number;
};

type StoreCartState = {
  items: StoreCartItem[];
  deliveryMethod: CartDeliveryMethod;
  paymentMethod: CartPaymentMethod;
  note: string;
};

type StoreCartContextValue = StoreCartState & {
  ready: boolean;
  count: number;
  addItem: (product: CatalogProduct, unitCode?: string) => void;
  setQuantity: (itemId: string, quantity: number) => void;
  setUnit: (itemId: string, unitCode: string) => void;
  removeItem: (itemId: string) => void;
  clearCart: () => void;
  setDeliveryMethod: (method: CartDeliveryMethod) => void;
  setPaymentMethod: (method: CartPaymentMethod) => void;
  setNote: (note: string) => void;
};

const STORAGE_KEY = 'dehaat.store-cart.v1';
const initialState: StoreCartState = {
  items: [],
  deliveryMethod: 'platform_logistics',
  paymentMethod: 'wallet',
  note: '',
};

const StoreCartContext = createContext<StoreCartContextValue | null>(null);

function normalizeState(value: unknown): StoreCartState {
  if (!value || typeof value !== 'object') return initialState;
  const raw = value as Partial<StoreCartState>;
  const items = Array.isArray(raw.items) ? raw.items.filter((item): item is StoreCartItem => {
    return Boolean(item && typeof item === 'object' &&
      typeof item.id === 'string' && typeof item.productId === 'string' &&
      typeof item.name === 'string' && typeof item.unitCode === 'string' &&
      Number.isInteger(item.quantity) && item.quantity > 0);
  }).map(item => ({
    ...item,
    quantity: Math.min(9999, item.quantity),
    unitOptions: Array.isArray(item.unitOptions) && item.unitOptions.length
      ? item.unitOptions.filter(option => option && typeof option.code === 'string' && typeof option.name === 'string')
      : [{ code: item.unitCode, name: item.unitName || item.unitCode }],
  })) : [];
  const deliveryMethod: CartDeliveryMethod =
    raw.deliveryMethod === 'seller_delivery' || raw.deliveryMethod === 'customer_pickup'
      ? raw.deliveryMethod : 'platform_logistics';
  const paymentMethod: CartPaymentMethod =
    raw.paymentMethod === 'online' || raw.paymentMethod === 'pay_on_delivery'
      ? raw.paymentMethod : 'wallet';
  return {
    items,
    deliveryMethod,
    paymentMethod,
    note: typeof raw.note === 'string' ? raw.note.slice(0, 1000) : '',
  };
}

export function StoreCartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<StoreCartState>(initialState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setCart(normalizeState(JSON.parse(stored)));
    } catch {
      // A damaged or unavailable browser storage must not break the storefront.
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // The cart remains usable in memory if browser storage is unavailable.
    }
  }, [cart, ready]);

  useEffect(() => {
    const syncOtherTab = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      if (!event.newValue) {
        setCart(initialState);
        return;
      }
      try { setCart(normalizeState(JSON.parse(event.newValue))); } catch { /* Ignore malformed cross-tab updates. */ }
    };
    window.addEventListener('storage', syncOtherTab);
    return () => window.removeEventListener('storage', syncOtherTab);
  }, []);

  const addItem = useCallback((product: CatalogProduct, requestedUnitCode?: string) => {
    const unitCodes = [...new Set([product.baseUnitCode, ...(product.alternativeUnitCodes || [])].filter(Boolean))];
    const unitOptions = unitCodes.map(code => ({ code, name: catalogUnitName(code) }));
    const unitCode = unitCodes.includes(requestedUnitCode || '') ? requestedUnitCode as string : product.baseUnitCode;
    const unitName = catalogUnitName(unitCode);
    const id = product._id + '::' + unitCode;
    const categoryName = typeof product.categoryId === 'object' ? product.categoryId.name : '';

    setCart(current => {
      const existing = current.items.find(item => item.id === id);
      if (existing) {
        return {
          ...current,
          items: current.items.map(item => item.id === id
            ? { ...item, quantity: Math.min(9999, item.quantity + 1) }
            : item),
        };
      }
      const item: StoreCartItem = {
        id,
        productId: product._id,
        slug: product.slug || product.sku,
        name: product.name,
        title: product.title || product.name,
        sku: product.sku,
        imageUrl: catalogProductImage(product),
        imageAlt: product.imageAlt || product.name,
        categoryName,
        unitCode,
        unitName,
        unitOptions,
        quantity: 1,
      };
      return { ...current, items: [...current.items, item] };
    });
  }, []);

  const setQuantity = useCallback((itemId: string, quantity: number) => {
    const next = Math.max(1, Math.min(9999, Math.floor(quantity)));
    setCart(current => ({
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, quantity: next } : item),
    }));
  }, []);

  const setUnit = useCallback((itemId: string, unitCode: string) => {
    setCart(current => {
      const item = current.items.find(line => line.id === itemId);
      const option = item?.unitOptions.find(unit => unit.code === unitCode);
      if (!item || !option) return current;
      const nextId = item.productId + '::' + unitCode;
      const duplicate = current.items.find(line => line.id === nextId && line.id !== itemId);
      if (duplicate) {
        return {
          ...current,
          items: current.items
            .filter(line => line.id !== itemId)
            .map(line => line.id === nextId
              ? { ...line, quantity: Math.min(9999, line.quantity + item.quantity) }
              : line),
        };
      }
      return {
        ...current,
        items: current.items.map(line => line.id === itemId
          ? { ...line, id: nextId, unitCode, unitName: option.name }
          : line),
      };
    });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    setCart(current => ({ ...current, items: current.items.filter(item => item.id !== itemId) }));
  }, []);

  const clearCart = useCallback(() => {
    setCart(current => ({ ...current, items: [] }));
  }, []);

  const setDeliveryMethod = useCallback((deliveryMethod: CartDeliveryMethod) => {
    setCart(current => ({ ...current, deliveryMethod }));
  }, []);

  const setPaymentMethod = useCallback((paymentMethod: CartPaymentMethod) => {
    setCart(current => ({ ...current, paymentMethod }));
  }, []);

  const setNote = useCallback((note: string) => {
    setCart(current => ({ ...current, note: note.slice(0, 1000) }));
  }, []);

  const value = useMemo<StoreCartContextValue>(() => ({
    ...cart,
    ready,
    count: cart.items.reduce((total, item) => total + item.quantity, 0),
    addItem,
    setQuantity,
    setUnit,
    removeItem,
    clearCart,
    setDeliveryMethod,
    setPaymentMethod,
    setNote,
  }), [cart, ready, addItem, setQuantity, setUnit, removeItem, clearCart, setDeliveryMethod, setPaymentMethod, setNote]);

  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>;
}

export function useStoreCart() {
  const value = useContext(StoreCartContext);
  if (!value) throw new Error('useStoreCart must be used within StoreCartProvider.');
  return value;
}
