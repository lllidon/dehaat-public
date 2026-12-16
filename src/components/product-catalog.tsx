'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Filter, LayoutGrid,
  Package, Search, SlidersHorizontal, X, ShoppingCart, Check,
} from 'lucide-react';
import { useStoreCart } from '@/components/store-cart-provider';
import WeeklyBasketToggle from '@/components/weekly-basket-toggle';
import {
  CatalogBrand, CatalogCategory, CatalogList, CatalogProduct, catalogId,
  catalogName, catalogProductHref, catalogProductImage, catalogUnitName,
} from '@/lib/catalog';

const number = new Intl.NumberFormat('fa-IR');
const pageSize = 12;
// Keep the catalog intro banner available in code, but hide it until the marketplace launch needs it.
const SHOW_CATALOG_HERO = false;

type CategoryNode = CatalogCategory & { children: CategoryNode[] };

function makeCategoryTree(categories: CatalogCategory[]): CategoryNode[] {
  const nodes = categories.map(category => ({ ...category, children: [] as CategoryNode[] }));
  const byId = new Map(nodes.map(node => [node._id, node]));
  const roots: CategoryNode[] = [];
  for (const node of nodes) {
    const parent = node.parentId ? byId.get(String(node.parentId)) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const sort = (items: CategoryNode[]) => {
    items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name, 'fa'));
    items.forEach(item => sort(item.children));
  };
  sort(roots);
  return roots;
}

function categoryPath(nodes: CategoryNode[], selected: string, path: string[] = []): string[] {
  for (const node of nodes) {
    const next = [...path, node._id];
    if (node._id === selected) return next;
    const nested = categoryPath(node.children, selected, next);
    if (nested.length) return nested;
  }
  return [];
}

function descendantIds(nodes: CategoryNode[], selected: string): string[] {
  const find = (items: CategoryNode[]): CategoryNode | undefined => {
    for (const item of items) {
      if (item._id === selected) return item;
      const nested = find(item.children);
      if (nested) return nested;
    }
    return undefined;
  };
  const root = find(nodes);
  if (!root) return [selected];
  const result: string[] = [];
  const walk = (node: CategoryNode) => {
    result.push(node._id);
    node.children.forEach(walk);
  };
  walk(root);
  return result;
}

function CategoryNode({
  node, selected, expanded, onSelect, onToggle, depth = 0,
}: {
  node: CategoryNode;
  selected: string;
  expanded: Set<string>;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  depth?: number;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expanded.has(node._id);
  return (
    <li className="store-category-node" style={{ '--category-depth': depth } as React.CSSProperties}>
      <div className={selected === node._id ? 'store-category-row selected' : 'store-category-row'}>
        {hasChildren ? (
          <button type="button" className="store-category-toggle" aria-label={isExpanded ? 'بستن زیرمجموعه' : 'باز کردن زیرمجموعه'} onClick={() => onToggle(node._id)}>
            <ChevronDown size={14} className={isExpanded ? '' : 'collapsed'}/>
          </button>
        ) : <span className="store-category-spacer"/>}
        <label>
          <input type="radio" name="store-category" checked={selected === node._id} onChange={() => onSelect(node._id)}/>
          <span>{node.name}</span>
        </label>
      </div>
      {hasChildren && isExpanded && (
        <ul className="store-category-children">
          {node.children.map(child => <CategoryNode key={child._id} node={child} selected={selected} expanded={expanded} onSelect={onSelect} onToggle={onToggle} depth={depth + 1}/>)}
        </ul>
      )}
    </li>
  );
}

function ProductCard({ product, categories }: { product: CatalogProduct; categories: CatalogCategory[] }) {
  const categoryId = catalogId(product.categoryId);
  const category = categories.find(item => item._id === categoryId);
  const { addItem, ready } = useStoreCart();
  const [added, setAdded] = useState(false);
  const brand = catalogName(product.brandId);
  const image = catalogProductImage(product);
  return (
    <article className="store-product-card">
      <Link href={catalogProductHref(product)} className="store-product-image">
        <Image src={image} alt={product.imageAlt || product.name} width={360} height={260} unoptimized/>
      </Link>
      <div className="store-product-info">
        <div className="store-product-meta">
          <span>{category?.name || 'محصول دهات'}</span>
          {brand && <span>{brand}</span>}
        </div>
        <h2><Link href={catalogProductHref(product)}>{product.title || product.name}</Link></h2>
        <p>{product.shortDescription || product.description || 'برای مشاهده توضیحات و مشخصات فنی محصول وارد صفحه جزئیات شوید.'}</p>
        <div className="store-product-bottom">
          <span><Package size={14}/>{catalogUnitName(product.baseUnitCode)}</span>
          <button type="button" className="store-product-add" disabled={!ready} onClick={() => { addItem(product, product.baseUnitCode); setAdded(true); }} aria-label={'افزودن ' + product.name + ' به سبد خرید'}>{added ? <><Check size={14}/> افزوده شد</> : <><ShoppingCart size={14}/> افزودن</>}</button>
          <WeeklyBasketToggle productId={product._id} productName={product.name} compact/>
          <Link href={catalogProductHref(product)} aria-label={'مشاهده ' + product.name}>جزئیات <ArrowLeft size={15}/></Link>
        </div>
      </div>
    </article>
  );
}

export default function ProductCatalog({
  categories, brands, initialProducts, initialTotal, initialUnavailable = false, initialSearch = '', initialCategory = '', initialBrand = '',
}: {
  categories: CatalogCategory[];
  brands: CatalogBrand[];
  initialProducts: CatalogProduct[];
  initialTotal: number;
  initialUnavailable?: boolean;
  initialSearch?: string;
  initialCategory?: string;
  initialBrand?: string;
}) {
  const tree = useMemo(() => makeCategoryTree(categories), [categories]);
  const [products, setProducts] = useState(initialProducts);
  const [total, setTotal] = useState(initialTotal);
  const [query, setQuery] = useState(initialSearch);
  const [category, setCategory] = useState(initialCategory);
  const [brand, setBrand] = useState(initialBrand);
  const [unit, setUnit] = useState('');
  const [sort, setSort] = useState<'newest' | 'name'>('newest');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(categoryPath(tree, initialCategory).slice(0, -1)));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialUnavailable ? 'ارتباط با کاتالوگ هسته برقرار نشد. تنظیمات اتصال را بررسی کنید.' : '');

  const unitOptions = useMemo(() => {
    const codes = new Set(['kg', 'g', 'ton', 'l', 'ml', 'piece', 'basket', 'box', 'carton']);
    products.forEach(product => {
      if (product.baseUnitCode) codes.add(product.baseUnitCode);
      (product.alternativeUnitCodes || []).forEach(code => codes.add(code));
    });
    return [...codes].sort((a, b) => catalogUnitName(a).localeCompare(catalogUnitName(b), 'fa'));
  }, [products]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
        sort,
      });
      if (query.trim()) params.set('search', query.trim());
      if (category) params.set('categoryIds', descendantIds(tree, category).join(','));
      if (brand) params.set('brandId', brand);
      if (unit) params.set('unitCode', unit);
      try {
        const response = await fetch('/api/catalog?' + params.toString(), { signal: controller.signal, cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.message || 'دریافت محصولات ناموفق بود.');
        const result = payload as CatalogList<CatalogProduct>;
        setProducts(result.items || []);
        setTotal(result.total || 0);
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : 'ارتباط با کاتالوگ برقرار نشد.');
          setProducts([]);
          setTotal(0);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 280 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [page, query, category, brand, unit, sort, tree]);

  function updateFilter<T>(setter: (value: T) => void, value: T) {
    setter(value);
    setPage(1);
  }

  function toggleCategory(id: string) {
    setExpanded(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetFilters() {
    setQuery('');
    setCategory('');
    setBrand('');
    setUnit('');
    setSort('newest');
    setPage(1);
  }

  const pageCount = Math.ceil(total / pageSize);
  const selectedCategory = categories.find(item => item._id === category);

  return (
    <main className="store-catalog-page">
      <div className="store-catalog-wrap">
        <nav className="store-breadcrumb" aria-label="مسیر صفحه">
          <Link href="/">صفحه اصلی</Link><span>/</span><span aria-current="page">محصولات</span>
        </nav>

        {SHOW_CATALOG_HERO && (
        <section className="store-catalog-hero">
          <div className="store-catalog-hero-copy">
            <span><LayoutGrid size={16}/> بازار محصولات دهات</span>
            <h1>محصولات و کالاها</h1>
            <p>محصولات منتشرشده در کاتالوگ مرکزی دهات را بررسی کنید؛ اطلاعات هر کالا و مشخصات فنی آن در صفحه اختصاصی محصول در دسترس است.</p>
            <a href="#store-products">مشاهده فهرست محصولات <ArrowLeft size={16}/></a>
          </div>
          <div className="store-catalog-hero-art"><Image src="/images/hero-grocery.jpg" alt="محصولات کشاورزی و سوپرمارکتی" width={560} height={300} priority/></div>
        </section>
        )}

        <section id="store-products" className="store-catalog-layout">
          <aside className="store-filter-panel">
            <button type="button" className="store-filter-mobile" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(value => !value)}>
              <span><SlidersHorizontal size={17}/> فیلتر محصولات</span>{filtersOpen ? <X size={17}/> : <Filter size={17}/>}
            </button>
            <div className={filtersOpen ? 'store-filter-content open' : 'store-filter-content'}>
              <div className="store-filter-heading"><h2><SlidersHorizontal size={17}/> فیلترها</h2><button type="button" onClick={resetFilters}>پاک کردن</button></div>
              <div className="store-filter-group">
                <label htmlFor="store-brand">برند</label>
                <select id="store-brand" value={brand} onChange={event => updateFilter(setBrand, event.target.value)}>
                  <option value="">همه برندها</option>
                  {brands.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
                </select>
              </div>
              <div className="store-filter-group">
                <h3>دسته‌بندی</h3>
                <div className={category === '' ? 'store-category-row selected' : 'store-category-row'}>
                  <span className="store-category-spacer"/>
                  <label><input type="radio" name="store-category" checked={category === ''} onChange={() => updateFilter(setCategory, '')}/><span>همه محصولات</span></label>
                </div>
                <ul className="store-category-tree">
                  {tree.map(node => <CategoryNode key={node._id} node={node} selected={category} expanded={expanded} onSelect={value => updateFilter(setCategory, value)} onToggle={toggleCategory}/>)}
                </ul>
              </div>
              <div className="store-filter-group">
                <label htmlFor="store-unit">واحد اصلی / بسته‌بندی</label>
                <select id="store-unit" value={unit} onChange={event => updateFilter(setUnit, event.target.value)}>
                  <option value="">همه واحدها</option>
                  {unitOptions.map(code => <option key={code} value={code}>{catalogUnitName(code)}</option>)}
                </select>
              </div>
              <button type="button" className="store-filter-reset" onClick={resetFilters}>حذف همه فیلترها</button>
            </div>
          </aside>

          <div className="store-catalog-results">
            <div className="store-catalog-toolbar">
              <label className="store-catalog-search"><Search size={19}/><input type="search" value={query} onChange={event => updateFilter(setQuery, event.target.value)} placeholder="جستجو بر اساس نام، کد یا بارکد محصول..." aria-label="جستجوی محصولات"/></label>
              <label className="store-catalog-sort"><span>مرتب‌سازی</span><select value={sort} onChange={event => updateFilter(setSort, event.target.value as 'newest' | 'name')}><option value="newest">جدیدترین</option><option value="name">نام محصول</option></select></label>
            </div>
            <div className="store-results-heading">
              <div><small>کاتالوگ مرکزی دهات</small><h2>{selectedCategory?.name || 'همه محصولات'}</h2></div>
              <span>{number.format(total)} محصول</span>
            </div>
            {error && <div className="store-catalog-alert" role="alert">{error}<small>برای اتصال، CORE_API_URL و CORE_INTEGRATION_API_KEY را در محیط وب‌سایت تنظیم کنید.</small></div>}
            {loading && <div className="store-catalog-loading" role="status">در حال دریافت محصولات...</div>}
            {!loading && !error && products.length === 0 && <div className="store-catalog-empty"><Package size={35}/><h3>محصولی برای نمایش پیدا نشد</h3><p>فیلترها را تغییر دهید یا دوباره جستجو کنید.</p><button type="button" onClick={resetFilters}>نمایش همه محصولات</button></div>}
            {products.length > 0 && (
              <div className={loading ? 'store-product-grid is-loading' : 'store-product-grid'}>
                {products.map(product => <ProductCard key={product._id} product={product} categories={categories}/>)}
              </div>
            )}
            {pageCount > 1 && (
              <nav className="store-pagination" aria-label="صفحه‌بندی محصولات">
                <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => Math.max(1, value - 1))}><ChevronRight size={16}/> قبلی</button>
                <span>صفحه {number.format(page)} از {number.format(pageCount)}</span>
                <button type="button" disabled={page >= pageCount || loading} onClick={() => setPage(value => Math.min(pageCount, value + 1))}>بعدی <ChevronLeft size={16}/></button>
              </nav>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
