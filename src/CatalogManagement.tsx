
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle, Archive, Boxes, Check, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, Filter, Layers3, Package, Pencil, Plus, RefreshCw, Search,
  Settings2, ShieldCheck, Star, Tag, Trash2, Truck, X, ImagePlus,
} from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Category = {
  _id: string; id?: string; name: string; code: string; slug: string; parentId?: string | null;
  level: number; ancestorIds: string[]; title?: string; shortDescription?: string;
  description?: string; imageUrl?: string; thumbnailUrl?: string; isActive: boolean; isFeatured: boolean;
  sortOrder: number; archivedAt?: string | null;
  qualityLevels?: Array<{code:string;label:string;sortOrder?:number;isActive?:boolean}>;
};
type Brand = { _id: string; name: string; code: string; slug: string; manufacturerName?: string; countryCode?: string; website?: string; imageUrl?: string; isActive: boolean };
type Unit = { code: string; symbol: string; nameFa: string; nameEn?: string; dimension: string; baseUnitCode: string; factorToBase: number; isBase: boolean; decimalPlaces: number; isActive: boolean };
type AttributeDef = {
  _id: string; categoryId: string; key: string; label: string;
  type: 'text'|'number'|'boolean'|'select'|'multiselect'|'range';
  options: string[]; required: boolean; isFilterable: boolean; isVariantAxis: boolean;
  unitCode?: string; sortOrder: number; isActive: boolean; validation?: { min?: number; max?: number };
};
type ProductAttribute = { key: string; label: string; value: string; valueType?: string; unitCode?: string };
type Product = {
  _id: string; name: string; title?: string; slug: string; sku: string; barcode?: string;
  categoryId: string; brandId?: string | null; kind: 'master'|'variant'; masterProductId?: string | null;
  baseUnitCode: string; alternativeUnitCodes: string[]; attributes: ProductAttribute[];
  shortDescription?: string; description?: string; imageUrl?: string; thumbnailUrl?: string;
  gallery?: string[]; imageAlt?: string; physical?: Record<string, any>; isActive: boolean; isPublished: boolean;
  createdAt?: string; updatedAt?: string;
};
type Page<T> = { items: T[]; total: number; page: number; limit: number; pages: number };
type Tab = 'categories'|'products'|'brands'|'units';
type Editor = { type: 'category'|'product'|'brand'|'unit'; mode: 'create'|'edit'; item?: any } | null;
type AttributeEditor = { mode: 'create'|'edit'; item?: AttributeDef } | null;
type Physical = {
  standardDensityKgM3?: string; shippingWeightG?: string; requiresRefrigeration: boolean;
  temperatureMinC?: string; temperatureMaxC?: string; fragile: boolean;
  lengthMm?: string; widthMm?: string; heightMm?: string;
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const configuredMediaBase = import.meta.env.VITE_CORE_MEDIA_BASE_URL || (
  API_BASE.startsWith('http://') || API_BASE.startsWith('https://')
    ? (API_BASE.toLowerCase().endsWith('/api') ? API_BASE.slice(0, -4) : API_BASE)
    : ''
);
const CORE_MEDIA_BASE = configuredMediaBase.endsWith('/') ? configuredMediaBase.slice(0, -1) : configuredMediaBase;
const mediaUrl = (value?: string) => {
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('//') ||
      value.startsWith('data:') || value.startsWith('blob:')) return value;
  const path = value.startsWith('/') ? value : '/upload/' + value;
  return CORE_MEDIA_BASE ? CORE_MEDIA_BASE + path : path;
};
const tr = (language: Language, fa: string, en: string) => language === 'fa' ? fa : en;
const safeSlug = (value: string) => value.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^\p{L}\p{M}\p{N}-]/gu, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
const unitDimensions: Record<string,string> = { mass:'جرم', volume:'حجم', length:'طول', area:'مساحت', count:'تعداد', time:'زمان', temperature:'دما', package:'بسته‌بندی' };
const preferredUnitOrder = ['kg','basket','box','carton'];
const sortCatalogUnits = (items:Unit[]) => [...items].sort((a,b)=>{
  const ai=preferredUnitOrder.indexOf(a.code),bi=preferredUnitOrder.indexOf(b.code);
  if(ai!==-1||bi!==-1)return (ai===-1?Number.MAX_SAFE_INTEGER:ai)-(bi===-1?Number.MAX_SAFE_INTEGER:bi);
  return a.dimension.localeCompare(b.dimension)||a.nameFa.localeCompare(b.nameFa,'fa');
});
const attrTypes: Array<{value:AttributeDef['type'];label:string}> = [
  {value:'text',label:'متن'}, {value:'number',label:'عدد'}, {value:'boolean',label:'بله / خیر'},
  {value:'select',label:'انتخاب تکی'}, {value:'multiselect',label:'انتخاب چندگانه'}, {value:'range',label:'مقدار عددی / بازه'},
];
const emptyPhysical: Physical = { requiresRefrigeration:false, fragile:false };
const initialCategory = { name:'', code:'', slug:'', parentId:'', title:'', shortDescription:'', description:'', imageUrl:'', thumbnailUrl:'', isFeatured:false, sortOrder:'0', qualityLevelsText:'' };
const initialBrand = { name:'', code:'', slug:'', manufacturerName:'', countryCode:'', website:'', shortDescription:'', description:'', imageUrl:'' };
const initialUnit = { code:'', symbol:'', nameFa:'', nameEn:'', dimension:'mass', baseUnitCode:'', factorToBase:'1', isBase:false, decimalPlaces:'3' };
const initialProduct = { name:'', title:'', slug:'', sku:'', barcode:'', categoryId:'', brandId:'', baseUnitCode:'', alternativeUnitCodes:[] as string[], shortDescription:'', description:'', imageUrl:'', thumbnailUrl:'', gallery:'', imageAlt:'', originCountryCode:'IR' };
async function api(path:string, token:string, init:RequestInit={}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept:'application/json', 'Content-Type':'application/json', Authorization:'Bearer '+token, ...init.headers } });
  const payload = await response.json().catch(()=>null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message || payload?.error || ('HTTP '+response.status);
    throw new Error(String(message));
  }
  return payload;
}
const idOf = (item:any) => String(item?._id || item?.id || '');
const faDate = (value?:string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';
const attributeValueMap = (attributes:ProductAttribute[] = []) => Object.fromEntries(attributes.map(a=>[a.key,a.value]));

export default function CatalogManagement({session,language}:{session:AuthSession;language:Language}) {
  const [tab,TabState]=useState<Tab>('categories');
  const [categories,Categories]=useState<Category[]>([]);
  const [brands,Brands]=useState<Brand[]>([]);
  const [units,Units]=useState<Unit[]>([]);
  const [products,Products]=useState<Page<Product>>({items:[],total:0,page:1,limit:20,pages:0});
  const [loading,Loading]=useState(false);
  const [saving,Saving]=useState(false);
  const [uploadingMedia,UploadingMedia]=useState(false);
  const [error,ErrorText]=useState('');
  const [notice,Notice]=useState('');
  const [reload,Reload]=useState(0);
  const [editor,Editor]=useState<Editor>(null);
  const [categoryDraft,CategoryDraft]=useState<any>(initialCategory);
  const [brandDraft,BrandDraft]=useState<any>(initialBrand);
  const [unitDraft,UnitDraft]=useState<any>(initialUnit);
  const [productDraft,ProductDraft]=useState<any>(initialProduct);
  const [skuPreview,SkuPreview]=useState('');
  const [physical,PhysicalState]=useState<Physical>(emptyPhysical);
  const [definitions,Definitions]=useState<AttributeDef[]>([]);
  const [attributeValues,AttributeValues]=useState<Record<string,string>>({});
  const [selectedCategory,SelectedCategory]=useState<Category|null>(null);
  const [attributeEditor,AttributeEditorState]=useState<AttributeEditor>(null);
  const [attributeDraft,AttributeDraft]=useState<any>({key:'',label:'',type:'text',options:'',required:false,isFilterable:true,isVariantAxis:false,unitCode:'',sortOrder:'0',min:'',max:''});
  const [variantMaster,VariantMaster]=useState<Product|null>(null);
  const [variants,Variants]=useState<Product[]>([]);
  const [variantDraft,VariantDraft]=useState<any>({name:'',title:'',slug:'',sku:'',barcode:'',baseUnitCode:'',alternativeUnitCodes:[] as string[],shortDescription:'',description:''});
  const [editingVariant,EditingVariant]=useState<Product|null>(null);
  const [variantValues,VariantValues]=useState<Record<string,string>>({});
  const [variantLoading,VariantLoading]=useState(false);
  const [query,Query]=useState('');
  const [categoryFilter,CategoryFilter]=useState('');
  const [brandFilter,BrandFilter]=useState('');
  const [publishFilter,PublishFilter]=useState('');
  const [productKind,ProductKindState]=useState('');
  const [filterValues,FilterValues]=useState<Record<string,string>>({});
  const [pageNo,PageNo]=useState(1);

  const tx=(fa:string,en:string)=>tr(language,fa,en);
  const allowed=session.user.roles?.includes('platform_admin')===true;

  const loadReference=useCallback(async()=>{
    try {
      const [categoryRows,brandRows,unitRows]=await Promise.all([
        api('/panel/catalog/categories',session.accessToken),
        api('/panel/catalog/brands',session.accessToken),
        api('/panel/catalog/units',session.accessToken),
      ]);
      Categories(Array.isArray(categoryRows)?categoryRows:[]);
      Brands(Array.isArray(brandRows)?brandRows:[]);
      Units(sortCatalogUnits(Array.isArray(unitRows)?unitRows:[]));
    } catch(e) { ErrorText(e instanceof Error?e.message:tx('دریافت اطلاعات پایه کاتالوگ ناموفق بود.','Could not load catalog reference data.')); }
  },[session.accessToken,language]);

  const loadProducts=useCallback(async()=>{
    if(tab!=='products')return;
    Loading(true);
    try {
      const params=new URLSearchParams({page:String(pageNo),limit:'20'});
      if(query.trim())params.set('search',query.trim());
      if(categoryFilter)params.set('categoryId',categoryFilter);
      if(brandFilter)params.set('brandId',brandFilter);
      if(publishFilter)params.set('isPublished',publishFilter);
      if(productKind)params.set('kind',productKind);
      if(categoryFilter){
        const selectedEntries=Object.entries(filterValues).flatMap(([key,value])=>{
          if(value==='')return [];
          if(value.startsWith('{')||value.startsWith('[')){
            try{
              const parsed=JSON.parse(value);
              if(Array.isArray(parsed)&&parsed.length===0)return [];
              if(!Array.isArray(parsed)&&Object.keys(parsed).length===0)return [];
              return [[key,parsed] as [string,unknown]];
            }catch{return [[key,value] as [string,unknown]];}
          }
          return [[key,value] as [string,unknown]];
        });
        if(selectedEntries.length)params.set('filters',JSON.stringify(Object.fromEntries(selectedEntries)));
      }
      const result=await api('/panel/catalog/products?'+params.toString(),session.accessToken);
      Products({items:Array.isArray(result?.items)?result.items:[],total:Number(result?.total||0),page:Number(result?.page||pageNo),limit:Number(result?.limit||20),pages:Number(result?.pages||0)});
      ErrorText('');
    } catch(e) { ErrorText(e instanceof Error?e.message:tx('دریافت محصولات ناموفق بود.','Could not load products.')); }
    finally { Loading(false); }
  },[tab,pageNo,query,categoryFilter,brandFilter,publishFilter,productKind,filterValues,session.accessToken,language]);

  useEffect(()=>{void loadReference()},[loadReference,reload]);
  useEffect(()=>{void loadProducts()},[loadProducts,reload]);


  const uploadMediaFile=async(file:File,category:'product'|'category'|'brand')=>{
    if(file.size>5*1024*1024)throw new Error(tx('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.','Image size must not exceed 5 MB.'));
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error(tx('فقط تصویر JPG، PNG یا WebP مجاز است.','Only JPG, PNG or WebP images are allowed.'));
    const form=new FormData();form.append('file',file);
    const response=await fetch(API_BASE+'/panel/media/'+category,{
      method:'POST',
      headers:{Accept:'application/json',Authorization:'Bearer '+session.accessToken},
      body:form
    });
    const payload=await response.json().catch(()=>null);
    if(!response.ok){
      const message=Array.isArray(payload?.message)?payload.message.join('، '):payload?.message||payload?.error||('HTTP '+response.status);
      throw new Error(String(message));
    }
    if(typeof payload?.publicUrl!=='string'||!payload.publicUrl)throw new Error(tx('فایل ذخیره شد اما نشانی عمومی تصویر دریافت نشد.','The file was stored but no public image URL was returned.'));
    return mediaUrl(payload.publicUrl);
  };
  const uploadSingleImage=async(file:File,category:'product'|'category'|'brand',apply:(url:string)=>void)=>{
    UploadingMedia(true);ErrorText('');
    try{const url=await uploadMediaFile(file,category);apply(url);Notice(tx('تصویر با موفقیت روی سرور ذخیره شد.','Image uploaded to the server.'));}
    catch(e){ErrorText(e instanceof Error?e.message:tx('بارگذاری تصویر ناموفق بود.','Image upload failed.'));}
    finally{UploadingMedia(false);}
  };
  const uploadGalleryImages=async(files:FileList|null)=>{
    if(!files?.length)return;
    UploadingMedia(true);ErrorText('');
    try{
      const uploaded:string[]=[];
      for(const file of Array.from(files))uploaded.push(await uploadMediaFile(file,'product'));
      ProductDraft((d:any)=>({...d,gallery:[...new Set([...String(d.gallery||'').split('\n').map((x:string)=>x.trim()).filter(Boolean),...uploaded])].join('\n')}));
      Notice(tx('تصاویر گالری روی سرور ذخیره شدند.','Gallery images uploaded to the server.'));
    }catch(e){ErrorText(e instanceof Error?e.message:tx('بارگذاری گالری ناموفق بود.','Gallery upload failed.'));}
    finally{UploadingMedia(false);}
  };

  const categoryName=(id:string)=>categories.find(c=>idOf(c)===id)?.name||'—';
  const brandName=(id?:string|null)=>brands.find(b=>idOf(b)===String(id||''))?.name||'—';
  const unitName=(code:string)=>{const u=units.find(x=>x.code===code);return u?u.nameFa+' ('+u.symbol+')':code||'—'};
  const rootCategories=useMemo(()=>categories
    .filter(c=>c.isActive!==false&&Number(c.level)===1&&!c.parentId)
    .sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name)),[categories]);
  const categoryOptions=useMemo(()=>{
    const childrenByRoot=new Map<string,Category[]>();
    for(const category of categories){
      if(category.isActive===false||Number(category.level)!==2||!category.parentId)continue;
      const rootId=String(category.parentId);
      const children=childrenByRoot.get(rootId)||[];
      children.push(category);
      childrenByRoot.set(rootId,children);
    }
    const ordered:Category[]=[];
    for(const root of rootCategories){
      ordered.push(root);
      ordered.push(...(childrenByRoot.get(idOf(root))||[])
        .sort((a,b)=>a.sortOrder-b.sortOrder||a.name.localeCompare(b.name)));
    }
    return ordered;
  },[categories,rootCategories]);
  const baseUnits=useMemo(()=>units.filter(u=>u.isBase&&u.isActive),[units]);
  const availableAltUnits=useMemo(()=>units.filter(u=>u.isActive&&!u.isBase&&u.baseUnitCode===productDraft.baseUnitCode),[units,productDraft.baseUnitCode]);
  const filterDefinitions=useMemo(()=>definitions.filter(d=>d.isActive&&d.isFilterable),[definitions]);
  const variantDefinitions=useMemo(()=>definitions.filter(d=>d.isActive&&d.isVariantAxis),[definitions]);

  const fetchDefinitions=async(categoryId:string)=>{
    if(!categoryId){Definitions([]);return [] as AttributeDef[];}
    const rows=await api('/panel/catalog/categories/'+categoryId+'/attributes',session.accessToken);
    const list=Array.isArray(rows)?rows as AttributeDef[]:[];
    Definitions(list);
    return list;
  };

  const openCategory=(mode:'create'|'edit',item?:Category)=>{
    Editor({type:'category',mode,item});
    CategoryDraft(item?{
      name:item.name,code:item.code,slug:item.slug,parentId:item.parentId?String(item.parentId):'',title:item.title||'',
      shortDescription:item.shortDescription||'',description:item.description||'',imageUrl:item.imageUrl||'',thumbnailUrl:item.thumbnailUrl||'',
      isFeatured:!!item.isFeatured,sortOrder:String(item.sortOrder??0),
      qualityLevelsText:(item.qualityLevels||[]).map(q=>q.code+'|'+q.label+'|'+(q.isActive===false?'0':'1')).join('\n')
    }:{...initialCategory});
    ErrorText('');
  };
  const openBrand=(mode:'create'|'edit',item?:Brand)=>{
    Editor({type:'brand',mode,item});
    BrandDraft(item?{name:item.name,code:item.code,slug:item.slug,manufacturerName:item.manufacturerName||'',countryCode:item.countryCode||'',website:item.website||'',shortDescription:'',description:'',imageUrl:item.imageUrl||''}:{...initialBrand});
    ErrorText('');
  };
  const openUnit=(item?:Unit)=>{
    Editor({type:'unit',mode:item?'edit':'create',item});
    UnitDraft(item?{code:item.code,symbol:item.symbol,nameFa:item.nameFa,nameEn:item.nameEn||'',dimension:item.dimension,baseUnitCode:item.baseUnitCode,factorToBase:String(item.factorToBase),isBase:item.isBase,decimalPlaces:String(item.decimalPlaces)}:{...initialUnit});
    ErrorText('');
  };

  const openProduct=async(mode:'create'|'edit',item?:Product)=>{
    Editor({type:'product',mode,item});
    SkuPreview(item?.sku||'');
    ProductDraft(item?{
      ...initialProduct,name:item.name,title:item.title||'',slug:item.slug,sku:item.sku,barcode:item.barcode||'',
      categoryId:item.categoryId,brandId:item.brandId||'',baseUnitCode:item.baseUnitCode,
      alternativeUnitCodes:item.alternativeUnitCodes||[],shortDescription:item.shortDescription||'',
      description:item.description||'',imageUrl:item.imageUrl||'',thumbnailUrl:item.thumbnailUrl||'',
      gallery:(item.gallery||[]).join('\n'),imageAlt:item.imageAlt||'',originCountryCode:'IR'
    }:{...initialProduct});
    PhysicalState(item?{
      standardDensityKgM3:item.physical?.standardDensityKgM3==null?'':String(item.physical.standardDensityKgM3),
      shippingWeightG:item.physical?.shippingWeightG==null?'':String(item.physical.shippingWeightG),
      requiresRefrigeration:!!item.physical?.requiresRefrigeration,
      temperatureMinC:item.physical?.temperatureMinC==null?'':String(item.physical.temperatureMinC),
      temperatureMaxC:item.physical?.temperatureMaxC==null?'':String(item.physical.temperatureMaxC),
      fragile:!!item.physical?.fragile,
      lengthMm:item.physical?.shippingDimensions?.lengthMm==null?'':String(item.physical.shippingDimensions.lengthMm),
      widthMm:item.physical?.shippingDimensions?.widthMm==null?'':String(item.physical.shippingDimensions.widthMm),
      heightMm:item.physical?.shippingDimensions?.heightMm==null?'':String(item.physical.shippingDimensions.heightMm),
    }:{...emptyPhysical});
    AttributeValues(item?attributeValueMap(item.attributes):{});
    ErrorText('');
    if(item?.categoryId)await fetchDefinitions(item.categoryId);else Definitions([]);
  };

  const openAttributes=async(category:Category)=>{
    if(Number(category.level)!==1){
      const root=categories.find(item=>idOf(item)===String(category.parentId||category.ancestorIds?.[0]||''));
      ErrorText(root
        ?tx('این دسته‌بندی مشخصات و فیلتر مستقل ندارد و از «'+root.name+'» ارث‌بری می‌کند. برای تغییر، دسته‌بندی ریشه را باز کنید.','This child category inherits its attributes and filters from "'+root.name+'". Open the root category to make changes.')
        :tx('مشخصات و فیلترها فقط در دسته‌بندی ریشه تعریف می‌شوند.','Attributes and filters can only be managed on root categories.'));
      return;
    }
    SelectedCategory(category);
    try{await fetchDefinitions(idOf(category));ErrorText('');}
    catch(e){ErrorText(e instanceof Error?e.message:tx('دریافت مشخصات دسته‌بندی ناموفق بود.','Could not load category attributes.'));}
  };
  const openAttributeEditor=(mode:'create'|'edit',item?:AttributeDef)=>{
    AttributeEditorState({mode,item});
    AttributeDraft(item?{
      key:item.key,label:item.label,type:item.type,options:(item.options||[]).join('\n'),required:item.required,
      isFilterable:item.isFilterable,isVariantAxis:item.isVariantAxis,unitCode:item.unitCode||'',
      sortOrder:String(item.sortOrder??0),min:String(item.validation?.min??''),max:String(item.validation?.max??'')
    }:{key:'',label:'',type:'text',options:'',required:false,isFilterable:true,isVariantAxis:false,unitCode:'',sortOrder:'0',min:'',max:''});
    ErrorText('');
  };

  const loadVariants=async(master:Product)=>{
    VariantMaster(master);VariantLoading(true);ErrorText('');EditingVariant(null);VariantValues({});VariantDraft({name:master.name,title:'',slug:'',sku:'',barcode:'',baseUnitCode:master.baseUnitCode||baseUnits[0]?.code||'',alternativeUnitCodes:[],shortDescription:'',description:''});
    try{await fetchDefinitions(master.categoryId);const rows=await api('/panel/catalog/products/'+idOf(master)+'/variants',session.accessToken);Variants(Array.isArray(rows)?rows:[]);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('دریافت تنوع‌های محصول ناموفق بود.','Could not load product variants.'));}
    finally{VariantLoading(false);}
  };
  const openVariantCreate=()=>{
    EditingVariant(null);
    VariantDraft({name:variantMaster?.name||'',title:'',slug:'',sku:'',barcode:'',baseUnitCode:variantMaster?.baseUnitCode||baseUnits[0]?.code||'',alternativeUnitCodes:[],shortDescription:'',description:''});
    VariantValues({});
    ErrorText('');
  };

  const updateAttrValue=(key:string,value:string)=>AttributeValues(old=>({...old,[key]:value}));
  const renderAttributeInput=(definition:AttributeDef,value:string,onChange:(value:string)=>void,disabled=false)=>{
    const common={disabled,required:definition.required};
    if(definition.type==='select')return <select {...common} value={value} onChange={e=>onChange(e.target.value)}><option value="">{tx('انتخاب کنید','Select')}</option>{(definition.options||[]).map(option=><option key={option} value={option}>{option}</option>)}</select>;
    if(definition.type==='multiselect'){
      let selected:string[]=[];try{selected=JSON.parse(value||'[]')}catch{}
      return <select {...common} multiple value={selected} onChange={e=>onChange(JSON.stringify(Array.from(e.target.selectedOptions).map(o=>o.value)))}>{(definition.options||[]).map(option=><option key={option} value={option}>{option}</option>)}</select>;
    }
    if(definition.type==='boolean')return <select {...common} value={value} onChange={e=>onChange(e.target.value)}><option value="">{tx('انتخاب کنید','Select')}</option><option value="true">{tx('بله','Yes')}</option><option value="false">{tx('خیر','No')}</option></select>;
    return <input {...common} type={definition.type==='number'||definition.type==='range'?'number':'text'} min={definition.validation?.min} max={definition.validation?.max} value={value} onChange={e=>onChange(e.target.value)} placeholder={definition.unitCode?unitName(definition.unitCode):''}/>;
  };

  const saveCategory=async(event:FormEvent)=>{
    event.preventDefault();if(!editor)return;Saving(true);ErrorText('');
    const qualityLevels=String(categoryDraft.qualityLevelsText||'').split('\n').map(line=>line.trim()).filter(Boolean).map((line,index)=>{const [code,label,status='1']=line.split('|');return {code:String(code||'').trim().toUpperCase(),label:String(label||'').trim(),sortOrder:index,isActive:!['0','inactive','off','غیرفعال'].includes(String(status).trim().toLowerCase())};});
    const body={name:categoryDraft.name.trim(),...(editor.mode==='create'?{code:categoryDraft.code.trim().toUpperCase()}:{}),slug:(categoryDraft.slug||safeSlug(categoryDraft.name)).trim(),parentId:editor.mode==='edit'?(categoryDraft.parentId||null):(categoryDraft.parentId||undefined),title:categoryDraft.title||undefined,shortDescription:categoryDraft.shortDescription||undefined,description:categoryDraft.description||undefined,imageUrl:categoryDraft.imageUrl||undefined,thumbnailUrl:categoryDraft.thumbnailUrl||(editor.mode==='edit'?null:undefined),isFeatured:!!categoryDraft.isFeatured,sortOrder:Number(categoryDraft.sortOrder||0),...(!categoryDraft.parentId&&qualityLevels.length?{qualityLevels}:{})};
    try{
      await api('/panel/catalog/categories'+(editor.mode==='edit'?'/'+idOf(editor.item):''),session.accessToken,{method:editor.mode==='edit'?'PATCH':'POST',body:JSON.stringify(body)});
      Editor(null);Notice(tx('دسته‌بندی ذخیره شد.','Category saved.'));Reload(x=>x+1);
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره دسته‌بندی انجام نشد.','Could not save category.'));}
    finally{Saving(false);}
  };

  const saveBrand=async(event:FormEvent)=>{
    event.preventDefault();if(!editor)return;Saving(true);ErrorText('');
    const body={name:brandDraft.name.trim(),code:brandDraft.code.trim().toUpperCase(),slug:(brandDraft.slug||safeSlug(brandDraft.name)).trim(),manufacturerName:brandDraft.manufacturerName||undefined,countryCode:brandDraft.countryCode||undefined,website:brandDraft.website||undefined,shortDescription:brandDraft.shortDescription||undefined,description:brandDraft.description||undefined,imageUrl:brandDraft.imageUrl||undefined};
        <div className="catalog-media-field span-two">
          <b>{tx('لوگوی برند','Brand logo')}</b>
          <div className="catalog-media-actions">
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب و بارگذاری لوگو','Choose and upload logo')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadSingleImage(file,'brand',url=>BrandDraft((d:any)=>({...d,imageUrl:url})));e.currentTarget.value='';}}/></label>
            {brandDraft.imageUrl&&<button type="button" className="catalog-media-clear" onClick={()=>BrandDraft((d:any)=>({...d,imageUrl:''}))}><X size={14}/>{tx('حذف لوگو','Remove logo')}</button>}
          </div>
          {brandDraft.imageUrl&&<div className="catalog-media-preview"><img src={mediaUrl(brandDraft.imageUrl)} alt={brandDraft.name}/><code>{brandDraft.imageUrl}</code></div>}
        </div>
    try{await api('/panel/catalog/brands'+(editor.mode==='edit'?'/'+idOf(editor.item):''),session.accessToken,{method:editor.mode==='edit'?'PATCH':'POST',body:JSON.stringify(body)});Editor(null);Notice(tx('برند ذخیره شد.','Brand saved.'));Reload(x=>x+1);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره برند انجام نشد.','Could not save brand.'));}
    finally{Saving(false);}
  };

  const saveUnit=async(event:FormEvent)=>{
    event.preventDefault();if(!editor)return;Saving(true);ErrorText('');
    const body={symbol:unitDraft.symbol,nameFa:unitDraft.nameFa,nameEn:unitDraft.nameEn||undefined,factorToBase:Number(unitDraft.factorToBase||1),decimalPlaces:Number(unitDraft.decimalPlaces||0),...(editor.mode==='create'?{code:unitDraft.code.trim().toLowerCase(),dimension:unitDraft.dimension,baseUnitCode:unitDraft.isBase?unitDraft.code.trim().toLowerCase():unitDraft.baseUnitCode,isBase:!!unitDraft.isBase}:{})};
    try{await api('/panel/catalog/units'+(editor.mode==='edit'?'/'+editor.item.code:''),session.accessToken,{method:editor.mode==='edit'?'PATCH':'POST',body:JSON.stringify(body)});Editor(null);Notice(tx('واحد اندازه‌گیری ذخیره شد.','Measurement unit saved.'));Reload(x=>x+1);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره واحد انجام نشد.','Could not save unit.'));}
    finally{Saving(false);}
  };

  const saveProduct=async(event:FormEvent)=>{
    event.preventDefault();if(!editor)return;Saving(true);ErrorText('');
    const attributes:ProductAttribute[]=[];
    for(const definition of definitions.filter(d=>d.isActive&&!d.isVariantAxis)){
      const value=attributeValues[definition.key]??'';
      if(value!=='')attributes.push({key:definition.key,label:definition.label,value,valueType:definition.type,unitCode:definition.unitCode});
      else if(definition.required){ErrorText(tx('تکمیل مشخصه الزامی «'+definition.label+'» ضروری است.','Required attribute "'+definition.label+'" is missing.'));Saving(false);return;}
    }
    const hasTempMin=physical.temperatureMinC!==''&&physical.temperatureMinC!==undefined;
    const hasTempMax=physical.temperatureMaxC!==''&&physical.temperatureMaxC!==undefined;
    if(hasTempMin!==hasTempMax){ErrorText(tx('برای دمای حمل باید حداقل و حداکثر هر دو وارد شوند.','Both minimum and maximum transport temperatures are required together.'));Saving(false);return;}
    if(hasTempMin&&Number(physical.temperatureMinC)>Number(physical.temperatureMaxC)){ErrorText(tx('حداقل دما نمی‌تواند از حداکثر دما بیشتر باشد.','Minimum temperature cannot exceed maximum temperature.'));Saving(false);return;}
    const dimensionValues=[physical.lengthMm,physical.widthMm,physical.heightMm];
    if(dimensionValues.some(Boolean)&&!dimensionValues.every(Boolean)){ErrorText(tx('برای ابعاد بسته‌بندی، طول و عرض و ارتفاع را کامل وارد کنید.','Enter length, width and height together for package dimensions.'));Saving(false);return;}
    const physicalBody:any={
      ...(physical.standardDensityKgM3?{standardDensityKgM3:Number(physical.standardDensityKgM3)}:{}),
      ...(physical.shippingWeightG?{shippingWeightG:Number(physical.shippingWeightG)}:{}),
      requiresRefrigeration:physical.requiresRefrigeration,fragile:physical.fragile,
      ...(physical.temperatureMinC!==''&&physical.temperatureMaxC!==''?{temperatureMinC:Number(physical.temperatureMinC),temperatureMaxC:Number(physical.temperatureMaxC)}:{}),
      ...(physical.lengthMm&&physical.widthMm&&physical.heightMm?{shippingDimensions:{lengthMm:Number(physical.lengthMm),widthMm:Number(physical.widthMm),heightMm:Number(physical.heightMm)}}:{})
    };
    const body:any={
      name:productDraft.name.trim(),title:productDraft.title||undefined,slug:(productDraft.slug||safeSlug(productDraft.name)).trim(),
      ...(editor.mode==='edit'?{sku:productDraft.sku.trim().toUpperCase()}:{}),barcode:productDraft.barcode||undefined,categoryId:productDraft.categoryId,
      brandId:productDraft.brandId||undefined,baseUnitCode:productDraft.baseUnitCode,
      alternativeUnitCodes:productDraft.alternativeUnitCodes||[],shortDescription:productDraft.shortDescription||undefined,
      description:productDraft.description||undefined,imageUrl:productDraft.imageUrl||undefined,imageAlt:productDraft.imageAlt||undefined,
      thumbnailUrl:productDraft.thumbnailUrl||undefined,gallery:productDraft.gallery.split('\n').map((x:string)=>x.trim()).filter(Boolean),
      originCountryCode:productDraft.originCountryCode||undefined,attributes,physical:physicalBody
    };
    try{
      const saved=await api('/panel/catalog/products'+(editor.mode==='edit'?'/'+idOf(editor.item):''),session.accessToken,{method:editor.mode==='edit'?'PATCH':'POST',body:JSON.stringify(body)});
      Editor(null);Notice(editor.mode==='create'&&saved?.sku?tx('محصول با شناسه '+saved.sku+' ثبت شد.','Product saved with SKU '+saved.sku+'.'):tx('اطلاعات محصول ذخیره شد.','Product saved.'));Reload(x=>x+1);
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره محصول انجام نشد.','Could not save product.'));}
    finally{Saving(false);}
  };

  const saveAttribute=async(event:FormEvent)=>{
    event.preventDefault();if(!selectedCategory||!attributeEditor)return;Saving(true);ErrorText('');
    const options=attributeDraft.options.split('\n').map((x:string)=>x.trim()).filter(Boolean);
    const body:any={label:attributeDraft.label.trim(),type:attributeDraft.type,options:options.length?options:undefined,required:!!attributeDraft.required,isFilterable:!!attributeDraft.isFilterable,isVariantAxis:!!attributeDraft.isVariantAxis,sortOrder:Number(attributeDraft.sortOrder||0),unitCode:attributeDraft.unitCode||undefined,validation:attributeDraft.min!==''||attributeDraft.max!==''?{...(attributeDraft.min!==''?{min:Number(attributeDraft.min)}:{}),...(attributeDraft.max!==''?{max:Number(attributeDraft.max)}:{})}:undefined};
    if(attributeEditor.mode==='create'){body.key=attributeDraft.key.trim().toLowerCase();}
    try{
      await api(attributeEditor.mode==='create'?'/panel/catalog/categories/'+idOf(selectedCategory)+'/attributes':'/panel/catalog/category-attributes/'+idOf(attributeEditor.item),session.accessToken,{method:attributeEditor.mode==='create'?'POST':'PATCH',body:JSON.stringify(body)});
      AttributeEditorState(null);await openAttributes(selectedCategory);Notice(tx('مشخصه و فیلتر دسته‌بندی ذخیره شد.','Category attribute and filter saved.'));
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره مشخصه انجام نشد.','Could not save attribute.'));}
    finally{Saving(false);}
  };

  const archiveAttribute=async(item:AttributeDef)=>{
    if(!window.confirm(tx('این مشخصه غیرفعال شود؟ اطلاعات قبلی محصولات حذف نخواهد شد.','Deactivate this attribute? Existing product data will be preserved.')))return;
    try{await api('/panel/catalog/category-attributes/'+idOf(item),session.accessToken,{method:'DELETE'});await openAttributes(selectedCategory!);Notice(tx('مشخصه غیرفعال شد.','Attribute deactivated.'));}
    catch(e){ErrorText(e instanceof Error?e.message:tx('عملیات انجام نشد.','Operation failed.'));}
  };

  const archiveRecord=async(type:'category'|'product',item:any)=>{
    const label=type==='category'?'دسته‌بندی':'محصول';
    if(!window.confirm(tx('از بایگانی این '+label+' مطمئن هستید؟','Archive this '+type+'?')))return;
    try{await api('/panel/catalog/'+(type==='category'?'categories/':'products/')+idOf(item),session.accessToken,{method:'DELETE'});Notice(tx(label+' بایگانی شد.','Record archived.'));Reload(x=>x+1);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('بایگانی انجام نشد.','Could not archive record.'));}
  };

  const publishProduct=async(item:Product,publish:boolean)=>{
    try{await api('/panel/catalog/products/'+idOf(item)+'/'+(publish?'publish':'unpublish'),session.accessToken,{method:'POST'});Notice(tx(publish?'محصول منتشر شد.':'انتشار محصول لغو شد.',publish?'Product published.':'Product unpublished.'));Reload(x=>x+1);if(variantMaster&&item.kind==='variant')await loadVariants(variantMaster);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('تغییر وضعیت انتشار ناموفق بود.','Could not change publish status.'));}
  };

  const openVariantEdit=(item:Product)=>{
    EditingVariant(item);
    VariantDraft({name:item.name,title:item.title||'',slug:item.slug,sku:item.sku,barcode:item.barcode||'',baseUnitCode:item.baseUnitCode,alternativeUnitCodes:item.alternativeUnitCodes||[],shortDescription:item.shortDescription||'',description:item.description||''});
    VariantValues(attributeValueMap(item.attributes.filter(a=>variantDefinitions.some(d=>d.key===a.key))));
    ErrorText('');
  };

  const saveVariant=async(event:FormEvent)=>{
    event.preventDefault();if(!variantMaster)return;Saving(true);ErrorText('');
    const attrs:ProductAttribute[]=[];
    for(const definition of variantDefinitions){
      const value=variantValues[definition.key]??'';
      if(value!=='')attrs.push({key:definition.key,label:definition.label,value,valueType:definition.type,unitCode:definition.unitCode});
      else if(definition.required){ErrorText(tx('مشخصه تنوع «'+definition.label+'» اجباری است.','Required variant attribute "'+definition.label+'" is missing.'));Saving(false);return;}
    }
    const body={name:variantDraft.name.trim(),title:variantDraft.title||undefined,slug:(variantDraft.slug||safeSlug(variantDraft.name)).trim(),sku:variantDraft.sku.trim().toUpperCase(),barcode:variantDraft.barcode||undefined,baseUnitCode:variantDraft.baseUnitCode,alternativeUnitCodes:variantDraft.alternativeUnitCodes||[],shortDescription:variantDraft.shortDescription||undefined,description:variantDraft.description||undefined,attributes:attrs};
    try{
      if(editingVariant) await api('/panel/catalog/products/'+idOf(editingVariant),session.accessToken,{method:'PATCH',body:JSON.stringify(body)});
      else await api('/panel/catalog/products/'+idOf(variantMaster)+'/variants',session.accessToken,{method:'POST',body:JSON.stringify(body)});
      await loadVariants(variantMaster);openVariantCreate();Notice(tx(editingVariant?'تنوع محصول ویرایش شد.':'تنوع محصول ایجاد شد.',editingVariant?'Product variant updated.':'Product variant created.'));
    }
    catch(e){ErrorText(e instanceof Error?e.message:tx('ذخیره تنوع محصول ناموفق بود.','Could not save product variant.'));}
    finally{Saving(false);}
  };

  const filterAttrs=async(categoryId:string)=>{
    CategoryFilter(categoryId);FilterValues({});PageNo(1);
    if(!categoryId){Definitions([]);return;}
    try{const rows=await api('/panel/catalog/categories/'+categoryId+'/filters',session.accessToken);Definitions(Array.isArray(rows)?rows:[]);}
    catch(e){ErrorText(e instanceof Error?e.message:tx('دریافت فیلترها ناموفق بود.','Could not load filters.'));}
  };

  const filteredCategoryProducts=products.items;
  const stats=useMemo(()=>({categories:categories.length,products:products.total,brands:brands.length,units:units.length}),[categories,products.total,brands,units]);

  if(!allowed)return <div className="content"><section className="card iam-denied"><AlertCircle size={30}/><h2>{tx('دسترسی مجاز نیست','Access denied')}</h2><p>{tx('مدیریت کاتالوگ فقط برای مدیر کل پلتفرم فعال است.','Catalog administration is restricted to platform administrators.')}</p></section></div>;

  return <div className="content list-page catalog-page">
    <div className="crumb">{tx('خانه','Home')} ‹ {tx('مدیریت پلتفرم','Platform management')} ‹ <b>{tx('کاتالوگ مرجع','Master catalog')}</b></div>
    <div className="page-title"><div><small>{tx('مدیریت داده‌های پایه','Master data management')}</small><h1>{tx('کاتالوگ مرجع','Master catalog')}</h1><p>{tx('مدیریت ساختار دسته‌بندی، مشخصات فنی، فیلترها، محصولات، تنوع‌ها و واحدهای استاندارد.','Manage category trees, technical specifications, filters, products, variants and standard units.')}</p></div><span className="iam-admin-chip"><ShieldCheck size={15}/>{tx('اتصال زنده به هسته','Connected to Core')}</span></div>
    <div className="metrics catalog-metrics">
      <article className="metric"><div className="metric-head"><span className="metric-icon blue"><Layers3 size={18}/></span><b>{tx('دسته‌بندی‌ها','Categories')}</b></div><div className="metric-foot"><div><strong>{stats.categories.toLocaleString('fa-IR')}</strong><small>{tx('درخت دسته‌بندی فعال','Active category tree')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon green"><Package size={18}/></span><b>{tx('محصولات و تنوع‌ها','Products and variants')}</b></div><div className="metric-foot"><div><strong>{stats.products.toLocaleString('fa-IR')}</strong><small>{tx('نتایج مطابق فیلتر','Filtered results')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon orange"><Tag size={18}/></span><b>{tx('برندها','Brands')}</b></div><div className="metric-foot"><div><strong>{stats.brands.toLocaleString('fa-IR')}</strong><small>{tx('برندهای فعال','Active brands')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon blue"><ClipboardList size={18}/></span><b>{tx('واحدهای اندازه‌گیری','Units')}</b></div><div className="metric-foot"><div><strong>{stats.units.toLocaleString('fa-IR')}</strong><small>{tx('واحدهای استاندارد','Standard units')}</small></div></div></article>
    </div>
    <div className="iam-tabs catalog-tabs">
      {([['categories',Layers3,'دسته‌بندی‌ها','Categories'],['products',Package,'محصولات','Products'],['brands',Tag,'برندها','Brands'],['units',ClipboardList,'واحدها','Units']] as const).map(([key,Icon,fa,en])=><button key={key} className={tab===key?'active':''} onClick={()=>{TabState(key);ErrorText('');Notice('');}}><Icon size={16}/>{tx(fa,en)}</button>)}
    </div>

    {error&&<div className="iam-alert error catalog-alert"><AlertCircle size={16}/><span>{error}</span><button onClick={()=>Reload(x=>x+1)}><RefreshCw size={14}/>{tx('تلاش مجدد','Retry')}</button></div>}
    {notice&&<div className="iam-alert success catalog-alert">{notice}</div>}

    {tab==='categories'&&<section className="card iam-panel">
      <div className="iam-toolbar"><div><b>{tx('درخت دسته‌بندی کالاها','Product category tree')}</b><small>{tx('حداکثر دو سطح؛ فقط دسته‌بندی ریشه والد دسته‌بندی فرزند است. مشخصات و فیلترها نیز فقط در ریشه تعریف می‌شوند.','At most two levels. Only root categories can be parents; attributes and filters are defined only on roots.')}</small></div><div className="iam-toolbar-actions"><button className="primary" onClick={()=>openCategory('create')}><Plus size={16}/>{tx('افزودن دسته‌بندی','Add category')}</button><button className="iam-icon-button" onClick={()=>Reload(x=>x+1)}><RefreshCw size={16}/></button></div></div>
      <div className="iam-table-wrap"><table className="iam-table catalog-table"><thead><tr><th>{tx('عنوان دسته‌بندی','Category')}</th><th>{tx('کد','Code')}</th><th>{tx('سطح','Level')}</th><th>{tx('والد','Parent')}</th><th>{tx('مشخصات / فیلترها','Attributes / filters')}</th><th>{tx('وضعیت','Status')}</th><th>{tx('عملیات','Actions')}</th></tr></thead><tbody>
        {categoryOptions.map(item=><tr key={idOf(item)}><td><div className="catalog-tree-name" style={{paddingInlineStart:(item.level-1)*23}}>{(item.thumbnailUrl||item.imageUrl)?<img className="catalog-category-thumb" src={mediaUrl(item.thumbnailUrl||item.imageUrl)} alt={item.name} loading="lazy"/>:<i className="catalog-category-thumb-placeholder"><Layers3 size={16}/></i>}<div><b>{item.name}</b><small>{item.slug}</small></div></div></td><td><code>{item.code}</code></td><td>{item.level}</td><td>{item.parentId?categoryName(String(item.parentId)):'—'}</td><td>{item.level===1
          ?<button className="catalog-link-button" onClick={()=>void openAttributes(item)}><Settings2 size={14}/>{tx('مدیریت مشخصات و فیلترها','Manage attributes and filters')}</button>
          :<span className="catalog-inherited-note"><Layers3 size={14}/>{tx('ارث‌بری از','Inherited from')} {categoryName(String(item.parentId||''))}</span>}</td><td><span className={'iam-state '+(item.isActive?'good':'warn')}>{item.isActive?tx('فعال','Active'):tx('غیرفعال','Inactive')}</span></td><td><div className="iam-row-actions"><button title={tx('ویرایش','Edit')} onClick={()=>openCategory('edit',item)}><Pencil size={15}/></button>{item.level===1&&<button title={tx('مدیریت مشخصات و فیلترها','Manage attributes and filters')} onClick={()=>void openAttributes(item)}><Filter size={15}/></button>}<button className="reject" title={tx('بایگانی','Archive')} onClick={()=>void archiveRecord('category',item)}><Archive size={15}/></button></div></td></tr>)}
        {!categoryOptions.length&&<tr><td colSpan={7}><div className="iam-empty">{tx('هنوز دسته‌بندی ثبت نشده است.','No categories have been created.')}</div></td></tr>}
      </tbody></table></div>
    </section>}

    {tab==='products'&&<section className="card iam-panel">
      <div className="iam-toolbar"><div><b>{tx('محصولات کاتالوگ مرجع','Master catalog products')}</b><small>{tx('مشخصات مرجع محصول و تنوع‌ها؛ قیمت و موجودی در عرضه کسب‌وکار مدیریت می‌شود.','Master product data and variants; offers and inventory are managed by businesses.')}</small></div><div className="iam-toolbar-actions"><button className="primary" onClick={()=>void openProduct('create')}><Plus size={16}/>{tx('افزودن محصول','Add product')}</button><button className="iam-icon-button" onClick={()=>Reload(x=>x+1)}><RefreshCw size={16}/></button></div></div>
      <div className="catalog-filter-toolbar">
        <label className="iam-search"><Search size={16}/><input value={query} onChange={e=>{Query(e.target.value);PageNo(1)}} placeholder={tx('جستجوی نام، SKU یا توضیحات','Search name, SKU or description')}/></label>
        <select value={categoryFilter} onChange={e=>void filterAttrs(e.target.value)}><option value="">{tx('همه دسته‌بندی‌ها','All categories')}</option>{categoryOptions.map(c=><option key={idOf(c)} value={idOf(c)}>{'　'.repeat(c.level-1)+c.name}</option>)}</select>
        <select value={brandFilter} onChange={e=>{BrandFilter(e.target.value);PageNo(1)}}><option value="">{tx('همه برندها','All brands')}</option>{brands.map(b=><option key={idOf(b)} value={idOf(b)}>{b.name}</option>)}</select>
        <select value={productKind} onChange={e=>{ProductKindState(e.target.value);PageNo(1)}}><option value="">{tx('همه انواع','All kinds')}</option><option value="master">{tx('محصول مادر','Master')}</option><option value="variant">{tx('تنوع محصول','Variant')}</option></select>
        <select value={publishFilter} onChange={e=>{PublishFilter(e.target.value);PageNo(1)}}><option value="">{tx('همه وضعیت‌ها','All statuses')}</option><option value="true">{tx('منتشر شده','Published')}</option><option value="false">{tx('پیش‌نویس','Draft')}</option></select>
      </div>
      {categoryFilter&&filterDefinitions.length>0&&<div className="catalog-dynamic-filters"><b><Filter size={14}/>{tx('فیلترهای اختصاصی دسته‌بندی','Category filters')}</b>{filterDefinitions.map(def=><label key={def._id}><span>{def.label}</span>{def.type==='range'?<div className="catalog-range-filter">{(()=>{let range:any={};try{range=JSON.parse(filterValues[def.key]||'{}')}catch{}return <><input type="number" placeholder={tx('حداقل','Min')} value={range.min??''} onChange={e=>FilterValues(old=>({...old,[def.key]:JSON.stringify({...range,min:e.target.value===''?undefined:Number(e.target.value)})}))}/><input type="number" placeholder={tx('حداکثر','Max')} value={range.max??''} onChange={e=>FilterValues(old=>({...old,[def.key]:JSON.stringify({...range,max:e.target.value===''?undefined:Number(e.target.value)})}))}/></>})()}</div>:renderAttributeInput(def,filterValues[def.key]||'',value=>FilterValues(old=>({...old,[def.key]:value})))}</label>)}<button className="iam-secondary" onClick={()=>{FilterValues({});PageNo(1)}}>{tx('پاک کردن فیلترها','Clear filters')}</button></div>}
      <div className="iam-table-wrap"><table className="iam-table catalog-table products-table"><thead><tr><th>{tx('محصول','Product')}</th><th>SKU</th><th>{tx('دسته‌بندی','Category')}</th><th>{tx('برند','Brand')}</th><th>{tx('واحد پایه','Base unit')}</th><th>{tx('نوع','Kind')}</th><th>{tx('انتشار','Publish')}</th><th>{tx('عملیات','Actions')}</th></tr></thead><tbody>
        {filteredCategoryProducts.map(item=><tr key={idOf(item)}><td><div className="catalog-product-cell">{item.imageUrl?<img src={mediaUrl(item.imageUrl)} alt={item.imageAlt||item.name}/>:<span><Package size={17}/></span>}<div><b>{item.name}</b><small>{item.title||item.slug}</small></div></div></td><td><code>{item.sku}</code></td><td>{categoryName(item.categoryId)}</td><td>{brandName(item.brandId)}</td><td>{unitName(item.baseUnitCode)}</td><td><span className={'iam-state '+(item.kind==='variant'?'warn':'good')}>{item.kind==='variant'?tx('تنوع','Variant'):tx('مادر','Master')}</span></td><td><span className={'iam-state '+(item.isPublished?'good':'warn')}>{item.isPublished?tx('منتشر','Published'):tx('پیش‌نویس','Draft')}</span></td><td><div className="iam-row-actions"><button title={tx('ویرایش','Edit')} onClick={()=>void openProduct('edit',item)}><Pencil size={15}/></button>{item.kind==='master'&&<button title={tx('تنوع‌ها','Variants')} onClick={()=>void loadVariants(item)}><Layers3 size={15}/></button>}<button title={item.isPublished?tx('لغو انتشار','Unpublish'):tx('انتشار','Publish')} onClick={()=>void publishProduct(item,!item.isPublished)}><Check size={15}/></button><button className="reject" title={tx('بایگانی','Archive')} onClick={()=>void archiveRecord('product',item)}><Archive size={15}/></button></div></td></tr>)}
        {!loading&&!products.items.length&&<tr><td colSpan={8}><div className="iam-empty">{tx('محصولی با این مشخصات پیدا نشد.','No products found.')}</div></td></tr>}
      </tbody></table>{loading&&<div className="iam-loading"><RefreshCw size={16}/>{tx('در حال دریافت محصولات...','Loading products...')}</div>}</div>
      <footer className="table-footer"><span>{tx('تعداد کل','Total')}: {products.total.toLocaleString('fa-IR')}</span><div><button disabled={pageNo<=1||loading} onClick={()=>PageNo(x=>x-1)}>›</button><b>{pageNo.toLocaleString('fa-IR')} / {Math.max(products.pages,1).toLocaleString('fa-IR')}</b><button disabled={pageNo>=products.pages||loading} onClick={()=>PageNo(x=>x+1)}>‹</button></div></footer>
    </section>}

    {tab==='brands'&&<section className="card iam-panel">
      <div className="iam-toolbar"><div><b>{tx('برندها و تولیدکنندگان مرجع','Brands and manufacturers')}</b><small>{tx('برندها به محصولات متصل می‌شوند و می‌توانند اطلاعات سازنده و کشور مبدأ داشته باشند.','Brands can be linked to products with manufacturer and country details.')}</small></div><div className="iam-toolbar-actions"><button className="primary" onClick={()=>openBrand('create')}><Plus size={16}/>{tx('افزودن برند','Add brand')}</button></div></div>
      <div className="iam-table-wrap"><table className="iam-table catalog-table"><thead><tr><th>{tx('برند','Brand')}</th><th>{tx('کد','Code')}</th><th>{tx('تولیدکننده','Manufacturer')}</th><th>{tx('کشور','Country')}</th><th>{tx('وب‌سایت','Website')}</th><th>{tx('عملیات','Actions')}</th></tr></thead><tbody>{brands.map(b=><tr key={idOf(b)}><td><b>{b.name}</b><small className="catalog-subline">{b.slug}</small></td><td><code>{b.code}</code></td><td>{b.manufacturerName||'—'}</td><td>{b.countryCode||'—'}</td><td>{b.website||'—'}</td><td><div className="iam-row-actions"><button onClick={()=>openBrand('edit',b)}><Pencil size={15}/></button></div></td></tr>)}{!brands.length&&<tr><td colSpan={6}><div className="iam-empty">{tx('برندی ثبت نشده است.','No brands registered.')}</div></td></tr>}</tbody></table></div>
    </section>}

    {tab==='units'&&<section className="card iam-panel">
      <div className="iam-toolbar"><div><b>{tx('واحدهای استاندارد اندازه‌گیری','Standard measurement units')}</b><small>{tx('تبدیل واحدها بر اساس بُعد و ضریب نسبت به واحد پایه انجام می‌شود.','Units convert by dimension and factor relative to the canonical base unit.')}</small></div><div className="iam-toolbar-actions"><button className="primary" onClick={()=>openUnit()}><Plus size={16}/>{tx('تعریف واحد','Add unit')}</button></div></div>
      <div className="iam-table-wrap"><table className="iam-table catalog-table"><thead><tr><th>{tx('واحد','Unit')}</th><th>{tx('نماد','Symbol')}</th><th>{tx('بُعد','Dimension')}</th><th>{tx('واحد پایه','Base unit')}</th><th>{tx('ضریب تبدیل','Factor to base')}</th><th>{tx('نوع','Type')}</th><th>{tx('عملیات','Actions')}</th></tr></thead><tbody>{units.map(u=><tr key={u.code}><td><b>{u.nameFa}</b><small className="catalog-subline">{u.nameEn||u.code}</small></td><td><code>{u.symbol}</code></td><td>{unitDimensions[u.dimension]||u.dimension}</td><td>{u.baseUnitCode}</td><td><code>{u.factorToBase}</code></td><td><span className={'iam-state '+(u.isBase?'good':'warn')}>{u.isBase?tx('پایه','Base'):tx('تبدیلی','Derived')}</span></td><td><div className="iam-row-actions"><button onClick={()=>openUnit(u)}><Pencil size={15}/></button></div></td></tr>)}{!units.length&&<tr><td colSpan={7}><div className="iam-empty">{tx('واحدی ثبت نشده است. برای بارگذاری واحدهای استاندارد، دستور seed را اجرا کنید.','No units found. Run the standard unit seed command.')}</div></td></tr>}</tbody></table></div>
    </section>}

    {selectedCategory&&<div className="iam-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)SelectedCategory(null)}}><section className="iam-editor catalog-attribute-editor"><header><div><small>{tx('مدیریت داده‌های دسته‌بندی','Category data management')}</small><h2>{tx('مشخصات فنی و فیلترها','Technical attributes and filters')} · {selectedCategory.name}</h2></div><button type="button" onClick={()=>SelectedCategory(null)}><X size={18}/></button></header><div className="catalog-attribute-intro"><p>{tx('هر مشخصه می‌تواند اجباری، قابل نمایش در فیلترهای فروشگاه و محور ایجاد تنوع محصول باشد.','Each attribute can be required, exposed as a storefront filter, and used as a product variant axis.')}</p><button className="primary" onClick={()=>openAttributeEditor('create')}><Plus size={15}/>{tx('افزودن مشخصه','Add attribute')}</button></div><div className="catalog-attribute-list">{definitions.map(def=><article key={def._id}><div><b>{def.label}</b><small><code>{def.key}</code> · {attrTypes.find(x=>x.value===def.type)?.label||def.type} {def.unitCode?'· '+unitName(def.unitCode):''}</small><div className="catalog-attribute-flags">{def.required&&<span>{tx('اجباری','Required')}</span>}{def.isFilterable&&<span>{tx('فیلتر فروشگاه','Store filter')}</span>}{def.isVariantAxis&&<span>{tx('محور تنوع','Variant axis')}</span>}</div></div><div className="iam-row-actions"><button onClick={()=>openAttributeEditor('edit',def)}><Pencil size={15}/></button><button className="reject" onClick={()=>void archiveAttribute(def)}><Trash2 size={15}/></button></div></article>)}{!definitions.length&&<div className="iam-empty">{tx('برای این دسته‌بندی هنوز مشخصه‌ای تعریف نشده است.','No attributes have been defined for this category.')}</div>}</div></section></div>}

    {attributeEditor&&selectedCategory&&<div className="iam-overlay catalog-nested-overlay"><form className="iam-editor" onSubmit={saveAttribute}><header><div><small>{selectedCategory.name}</small><h2>{attributeEditor.mode==='create'?tx('تعریف مشخصه جدید','Create attribute'):tx('ویرایش مشخصه','Edit attribute')}</h2></div><button type="button" onClick={()=>AttributeEditorState(null)}><X size={18}/></button></header><div className="iam-form-grid">
      <label className="required">{tx('کلید فنی','Attribute key')}<input required pattern="[a-z0-9][a-z0-9._-]*" disabled={attributeEditor.mode==='edit'} value={attributeDraft.key} onChange={e=>AttributeDraft((d:any)=>({...d,key:e.target.value.toLowerCase()}))}/></label>
      <label className="required">{tx('عنوان نمایشی','Display label')}<input required maxLength={100} value={attributeDraft.label} onChange={e=>AttributeDraft((d:any)=>({...d,label:e.target.value}))}/></label>
      <label className="required">{tx('نوع داده','Data type')}<select value={attributeDraft.type} onChange={e=>AttributeDraft((d:any)=>({...d,type:e.target.value}))}>{attrTypes.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
      <label>{tx('واحد اندازه‌گیری','Measurement unit')}<select value={attributeDraft.unitCode} onChange={e=>AttributeDraft((d:any)=>({...d,unitCode:e.target.value}))}><option value="">{tx('بدون واحد','No unit')}</option>{units.map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol})</option>)}</select></label>
      {['select','multiselect'].includes(attributeDraft.type)&&<label className="span-two required">{tx('گزینه‌ها (هر گزینه در یک خط)','Options (one per line)')}<textarea required rows={4} value={attributeDraft.options} onChange={e=>AttributeDraft((d:any)=>({...d,options:e.target.value}))}/></label>}
      {['number','range'].includes(attributeDraft.type)&&<><label>{tx('حداقل مقدار','Minimum')}<input type="number" value={attributeDraft.min} onChange={e=>AttributeDraft((d:any)=>({...d,min:e.target.value}))}/></label><label>{tx('حداکثر مقدار','Maximum')}<input type="number" value={attributeDraft.max} onChange={e=>AttributeDraft((d:any)=>({...d,max:e.target.value}))}/></label></>}
      <label>{tx('ترتیب نمایش','Sort order')}<input type="number" min="0" value={attributeDraft.sortOrder} onChange={e=>AttributeDraft((d:any)=>({...d,sortOrder:e.target.value}))}/></label>
      <label className="iam-switch-field"><span><b>{tx('مشخصه اجباری','Required attribute')}</b><small>{tx('ثبت محصول بدون مقدار مجاز نیست.','Product cannot be saved without a value.')}</small></span><input type="checkbox" checked={attributeDraft.required} onChange={e=>AttributeDraft((d:any)=>({...d,required:e.target.checked}))}/></label>
      <label className="iam-switch-field"><span><b>{tx('قابل فیلتر در فروشگاه','Storefront filter')}</b><small>{tx('در فیلترهای دسته‌بندی نمایش داده شود.','Expose in category filters.')}</small></span><input type="checkbox" checked={attributeDraft.isFilterable} onChange={e=>AttributeDraft((d:any)=>({...d,isFilterable:e.target.checked}))}/></label>
      <label className="iam-switch-field span-two"><span><b>{tx('محور تنوع محصول','Product variant axis')}</b><small>{tx('برای تعریف کیفیت، اندازه، بسته‌بندی یا نوع محصول استفاده شود.','Use for quality, size, packaging or product type variants.')}</small></span><input type="checkbox" checked={attributeDraft.isVariantAxis} onChange={e=>AttributeDraft((d:any)=>({...d,isVariantAxis:e.target.checked}))}/></label>
    </div>{error&&<div className="iam-alert error"><AlertCircle size={15}/>{error}</div>}<footer><button type="button" className="iam-secondary" onClick={()=>AttributeEditorState(null)}>{tx('انصراف','Cancel')}</button><button className="primary" disabled={saving}>{saving?tx('در حال ذخیره...','Saving...'):tx('ذخیره مشخصه','Save attribute')}</button></footer></form></div>}

    {editor&&<div className="iam-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)Editor(null)}}><form className="iam-editor catalog-main-editor" onSubmit={editor.type==='category'?saveCategory:editor.type==='brand'?saveBrand:editor.type==='unit'?saveUnit:saveProduct}>
      <header><div><small>{tx('مدیریت کاتالوگ مرجع','Master catalog management')}</small><h2>{editor.mode==='create'?tx('ایجاد ','Create '):tx('ویرایش ','Edit ')}{editor.type==='category'?tx('دسته‌بندی','category'):editor.type==='brand'?tx('برند','brand'):editor.type==='unit'?tx('واحد اندازه‌گیری','measurement unit'):tx('محصول','product')}</h2></div><button type="button" onClick={()=>Editor(null)}><X size={18}/></button></header>

      {editor.type==='category'&&<div className="iam-form-grid">
        <label className="required">{tx('نام دسته‌بندی','Category name')}<input required maxLength={160} value={categoryDraft.name} onChange={e=>CategoryDraft((d:any)=>({...d,name:e.target.value,slug:d.slug||safeSlug(e.target.value)}))}/></label>
        <label className="required">{tx('کد یکتا','Unique code')}<input required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9_-]*" disabled={editor.mode==='edit'} value={categoryDraft.code} onChange={e=>CategoryDraft((d:any)=>({...d,code:e.target.value.toUpperCase()}))}/></label>
        <label className="required">{tx('شناسه نشانی (Slug)','URL slug')}<input required maxLength={180} value={categoryDraft.slug} onChange={e=>CategoryDraft((d:any)=>({...d,slug:e.target.value}))}/></label>
        <label>{tx('دسته‌بندی والد','Parent category')}<select value={categoryDraft.parentId} onChange={e=>CategoryDraft((d:any)=>({...d,parentId:e.target.value}))}><option value="">{tx('دسته اصلی','Root category')}</option>{rootCategories.filter(c=>idOf(c)!==idOf(editor.item)).map(c=><option key={idOf(c)} value={idOf(c)}>{c.name}</option>)}</select><small>{tx('فقط دسته‌بندی‌های ریشه می‌توانند والد باشند؛ ساختار حداکثر دو سطح دارد. تغییر والد فقط در صورت نداشتن محصول، زیر‌دسته یا مشخصات وابسته مجاز است.','Only root categories can be parents; the tree has at most two levels. Parent changes are allowed only when there are no linked products, child categories or attribute definitions.')}</small></label>
        {!categoryDraft.parentId&&<label className="span-two">{tx('سطوح کیفیت (کد|عنوان، هر مورد در یک خط)','Quality levels (code|label, one per line)')}<textarea rows={4} maxLength={1000} placeholder={'1|عالی|1\n2|متوسط|1\n3|معمولی|1'} value={categoryDraft.qualityLevelsText} onChange={e=>CategoryDraft((d:any)=>({...d,qualityLevelsText:e.target.value}))}/><small>{tx('فقط در دسته‌بندی ریشه تعریف می‌شود و تمام زیر‌دسته‌ها آن را به ارث می‌برند. کد هر کیفیت یک کاراکتر است؛ کد ۰ برای موجودی طبقه‌بندی‌نشده رزرو شده است.','Defined only at the root and inherited by all children. Each quality code is one character; code 0 is reserved for unclassified stock.')}</small></label>}
        <label>{tx('عنوان سئو','SEO title')}<input maxLength={180} value={categoryDraft.title} onChange={e=>CategoryDraft((d:any)=>({...d,title:e.target.value}))}/></label>
        <label>{tx('ترتیب نمایش','Sort order')}<input type="number" min="0" value={categoryDraft.sortOrder} onChange={e=>CategoryDraft((d:any)=>({...d,sortOrder:e.target.value}))}/></label>
        <label className="span-two">{tx('توضیح کوتاه','Short description')}<input maxLength={500} value={categoryDraft.shortDescription} onChange={e=>CategoryDraft((d:any)=>({...d,shortDescription:e.target.value}))}/></label>
        <label className="span-two">{tx('توضیحات کامل','Description')}<textarea rows={3} maxLength={20000} value={categoryDraft.description} onChange={e=>CategoryDraft((d:any)=>({...d,description:e.target.value}))}/></label>
        <div className="catalog-media-field span-two">
          <b>{tx('تصویر دسته‌بندی','Category image')}</b>
          <div className="catalog-media-actions">
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب و بارگذاری تصویر','Choose and upload image')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadSingleImage(file,'category',url=>CategoryDraft((d:any)=>({...d,imageUrl:url,thumbnailUrl:d.thumbnailUrl||url})));e.currentTarget.value='';}}/></label>
            {categoryDraft.imageUrl&&<button type="button" className="catalog-media-clear" onClick={()=>CategoryDraft((d:any)=>({...d,imageUrl:'',thumbnailUrl:d.thumbnailUrl===d.imageUrl?'':d.thumbnailUrl}))}><X size={14}/>{tx('حذف تصویر','Remove image')}</button>}
          </div>
          {categoryDraft.imageUrl&&<div className="catalog-media-preview"><img src={mediaUrl(categoryDraft.imageUrl)} alt={categoryDraft.name}/><code>{categoryDraft.imageUrl}</code></div>}
        </div>
        <div className="catalog-media-field span-two">
          <b>{tx('تصویر بندانگشتی دسته‌بندی','Category thumbnail')}</b>
          <div className="catalog-media-actions">
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب تصویر بندانگشتی','Choose thumbnail')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadSingleImage(file,'category',url=>CategoryDraft((d:any)=>({...d,thumbnailUrl:url})));e.currentTarget.value='';}}/></label>
            {categoryDraft.thumbnailUrl&&<button type="button" className="catalog-media-clear" onClick={()=>CategoryDraft((d:any)=>({...d,thumbnailUrl:''}))}><X size={14}/>{tx('حذف بندانگشتی','Remove thumbnail')}</button>}
          </div>
          {categoryDraft.thumbnailUrl&&<div className="catalog-media-preview"><img src={mediaUrl(categoryDraft.thumbnailUrl)} alt={categoryDraft.name}/><code>{categoryDraft.thumbnailUrl}</code></div>}
        </div>
        <label className="iam-switch-field span-two"><span><b>{tx('دسته‌بندی ویژه','Featured category')}</b><small>{tx('برای جایگاه‌های ویژه در کاتالوگ.','Mark as a featured catalog category.')}</small></span><input type="checkbox" checked={categoryDraft.isFeatured} onChange={e=>CategoryDraft((d:any)=>({...d,isFeatured:e.target.checked}))}/></label>
      </div>}

      {editor.type==='brand'&&<div className="iam-form-grid">
        <label className="required">{tx('نام برند','Brand name')}<input required maxLength={160} value={brandDraft.name} onChange={e=>BrandDraft((d:any)=>({...d,name:e.target.value,slug:d.slug||safeSlug(e.target.value)}))}/></label>
        <label className="required">{tx('کد یکتا','Unique code')}<input required pattern="[A-Za-z0-9][A-Za-z0-9_-]*" disabled={editor.mode==='edit'} value={brandDraft.code} onChange={e=>BrandDraft((d:any)=>({...d,code:e.target.value.toUpperCase()}))}/></label>
        <label className="required">{tx('Slug','URL slug')}<input required value={brandDraft.slug} onChange={e=>BrandDraft((d:any)=>({...d,slug:e.target.value}))}/></label>
        <label>{tx('نام تولیدکننده','Manufacturer')}<input maxLength={120} value={brandDraft.manufacturerName} onChange={e=>BrandDraft((d:any)=>({...d,manufacturerName:e.target.value}))}/></label>
        <label>{tx('کد کشور','Country code')}<input maxLength={2} pattern="[A-Za-z]{2}" placeholder="IR" value={brandDraft.countryCode} onChange={e=>BrandDraft((d:any)=>({...d,countryCode:e.target.value.toUpperCase()}))}/></label>
        <label>{tx('وب‌سایت','Website')}<input type="url" value={brandDraft.website} onChange={e=>BrandDraft((d:any)=>({...d,website:e.target.value}))}/></label>
        <label className="span-two">{tx('توضیح کوتاه','Short description')}<input value={brandDraft.shortDescription} onChange={e=>BrandDraft((d:any)=>({...d,shortDescription:e.target.value}))}/></label>
        <label className="span-two">{tx('توضیحات','Description')}<textarea rows={3} value={brandDraft.description} onChange={e=>BrandDraft((d:any)=>({...d,description:e.target.value}))}/></label>
      </div>}

      {editor.type==='unit'&&<div className="iam-form-grid">
        <label className="required">{tx('کد فنی','Unit code')}<input required disabled={editor.mode==='edit'} pattern="[a-z0-9][a-z0-9-]{0,29}" value={unitDraft.code} onChange={e=>UnitDraft((d:any)=>({...d,code:e.target.value.toLowerCase()}))}/></label>
        <label className="required">{tx('نام فارسی','Persian name')}<input required maxLength={80} value={unitDraft.nameFa} onChange={e=>UnitDraft((d:any)=>({...d,nameFa:e.target.value}))}/></label>
        <label className="required">{tx('نماد','Symbol')}<input required maxLength={24} value={unitDraft.symbol} onChange={e=>UnitDraft((d:any)=>({...d,symbol:e.target.value}))}/></label>
        <label>{tx('نام انگلیسی','English name')}<input maxLength={80} value={unitDraft.nameEn} onChange={e=>UnitDraft((d:any)=>({...d,nameEn:e.target.value}))}/></label>
        {editor.mode==='create'&&<label className="required">{tx('بُعد اندازه‌گیری','Measurement dimension')}<select value={unitDraft.dimension} onChange={e=>UnitDraft((d:any)=>({...d,dimension:e.target.value,baseUnitCode:''}))}>{Object.entries(unitDimensions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
        {editor.mode==='create'&&<label className="iam-switch-field"><span><b>{tx('واحد پایه','Base unit')}</b><small>{tx('واحد مرجع برای تبدیل سایر واحدها.','Canonical unit for conversions.')}</small></span><input type="checkbox" checked={unitDraft.isBase} onChange={e=>UnitDraft((d:any)=>({...d,isBase:e.target.checked,baseUnitCode:e.target.checked?d.code:'' ,factorToBase:e.target.checked?'1':d.factorToBase}))}/></label>}
        {editor.mode==='create'&&!unitDraft.isBase&&<label className="required">{tx('واحد پایه مرجع','Reference base unit')}<select required value={unitDraft.baseUnitCode} onChange={e=>UnitDraft((d:any)=>({...d,baseUnitCode:e.target.value}))}><option value="">{tx('انتخاب واحد پایه','Select base unit')}</option>{baseUnits.filter(u=>u.dimension===unitDraft.dimension).map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol})</option>)}</select></label>}
        <label className="required">{tx('ضریب تبدیل به واحد پایه','Factor to base unit')}<input type="number" required min="0.0000001" step="any" disabled={unitDraft.isBase} value={unitDraft.factorToBase} onChange={e=>UnitDraft((d:any)=>({...d,factorToBase:e.target.value}))}/></label>
        <label>{tx('تعداد رقم اعشار','Decimal places')}<input type="number" min="0" max="6" value={unitDraft.decimalPlaces} onChange={e=>UnitDraft((d:any)=>({...d,decimalPlaces:e.target.value}))}/></label>
        <p className="catalog-note span-two">{tx('مثال: هر گرم برابر ۰٫۰۰۱ کیلوگرم است. ضریب تبدیل باید نسبت به واحد پایه همان بُعد باشد.','Example: one gram equals 0.001 kilograms. The factor must reference a base unit in the same dimension.')}</p>
      </div>}

      {editor.type==='product'&&<div className="catalog-product-form">
        <div className="iam-form-grid">
          <label className="required">{tx('نام محصول','Product name')}<input required maxLength={160} value={productDraft.name} onChange={e=>ProductDraft((d:any)=>({...d,name:e.target.value,slug:d.slug||safeSlug(e.target.value)}))}/></label>
          <label>{tx('شناسه محصول (خودکار)','SKU / Product code')}<input maxLength={64} value={editor.mode==='edit'?productDraft.sku:(skuPreview||tx('پس از انتخاب دسته‌بندی تولید می‌شود','Generated after selecting a category'))} readOnly disabled/><small>{tx('شناسه بر اساس کد دسته‌بندی و شمارنده بعدی ساخته می‌شود؛ هنگام ثبت نهایی سرور آن را تخصیص می‌دهد.','Generated from the category code and next counter; the server assigns the final value on save.')}</small></label>
          <label className="required">{tx('Slug','URL slug')}<input required maxLength={180} value={productDraft.slug} onChange={e=>ProductDraft((d:any)=>({...d,slug:e.target.value}))}/></label>
          <label className="required">{tx('دسته‌بندی','Category')}<select required disabled={editor.mode==='edit'} value={productDraft.categoryId} onChange={async e=>{const categoryId=e.target.value;ProductDraft((d:any)=>({...d,categoryId,brandId:'',baseUnitCode:'',alternativeUnitCodes:[]}));AttributeValues({});SkuPreview('');if(categoryId){try{const preview=await api('/panel/catalog/products/sku-preview?categoryId='+encodeURIComponent(categoryId),session.accessToken);SkuPreview(String(preview?.sku||''));}catch(err){SkuPreview('');ErrorText(err instanceof Error?err.message:tx('پیش‌نمایش شناسه محصول دریافت نشد.','Could not preview product SKU.'));}}await fetchDefinitions(categoryId);}}><option value="">{tx('انتخاب دسته‌بندی','Select category')}</option>{categoryOptions.filter(c=>c.level===2).map(c=><option key={idOf(c)} value={idOf(c)}>{categoryName(String(c.parentId||''))} / {c.name}</option>)}</select></label>
          <label>{tx('برند','Brand')}<select value={productDraft.brandId} onChange={e=>ProductDraft((d:any)=>({...d,brandId:e.target.value}))}><option value="">{tx('بدون برند','No brand')}</option>{brands.map(b=><option key={idOf(b)} value={idOf(b)}>{b.name}</option>)}</select></label>
          <label className="required">{tx('واحد پایه فروش','Base measurement unit')}<select required value={productDraft.baseUnitCode} onChange={e=>ProductDraft((d:any)=>({...d,baseUnitCode:e.target.value,alternativeUnitCodes:[]}))}><option value="">{tx('انتخاب واحد پایه','Select base unit')}</option>{baseUnits.map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol}) · {unitDimensions[u.dimension]}</option>)}</select></label>
          <label>{tx('بارکد','Barcode')}<input maxLength={64} value={productDraft.barcode} onChange={e=>ProductDraft((d:any)=>({...d,barcode:e.target.value.toUpperCase()}))}/></label>
          <label>{tx('واحدهای جایگزین','Alternative units')}<select multiple disabled={!productDraft.baseUnitCode} value={productDraft.alternativeUnitCodes} onChange={e=>ProductDraft((d:any)=>({...d,alternativeUnitCodes:Array.from(e.target.selectedOptions).map(o=>o.value)}))}>{units.filter(u=>u.isActive&&!u.isBase&&u.baseUnitCode===productDraft.baseUnitCode).map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol}) · ×{u.factorToBase}</option>)}</select><small>{tx('با Ctrl یا Command چند واحد را انتخاب کنید.','Use Ctrl or Command to select multiple units.')}</small></label>
          <label>{tx('کشور مبدأ (ISO)','Origin country')}<input maxLength={2} pattern="[A-Za-z]{2}" value={productDraft.originCountryCode} onChange={e=>ProductDraft((d:any)=>({...d,originCountryCode:e.target.value.toUpperCase()}))}/></label>
          <label className="span-two">{tx('توضیح کوتاه','Short description')}<input maxLength={500} value={productDraft.shortDescription} onChange={e=>ProductDraft((d:any)=>({...d,shortDescription:e.target.value}))}/></label>
          <label className="span-two">{tx('توضیحات کامل','Description')}<textarea rows={3} maxLength={20000} value={productDraft.description} onChange={e=>ProductDraft((d:any)=>({...d,description:e.target.value}))}/></label>
          <div className="catalog-media-field">
            <b>{tx('تصویر اصلی محصول','Main product image')}</b>
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب تصویر اصلی','Choose main image')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadSingleImage(file,'product',url=>ProductDraft((d:any)=>({...d,imageUrl:url,thumbnailUrl:d.thumbnailUrl||url})));e.currentTarget.value='';}}/></label>
            {productDraft.imageUrl&&<div className="catalog-media-preview"><img src={mediaUrl(productDraft.imageUrl)} alt={productDraft.imageAlt||productDraft.name}/><code>{productDraft.imageUrl}</code><button type="button" className="catalog-media-clear" onClick={()=>ProductDraft((d:any)=>({...d,imageUrl:'',thumbnailUrl:d.thumbnailUrl===d.imageUrl?'':d.thumbnailUrl}))}><X size={14}/>{tx('حذف تصویر','Remove image')}</button></div>}
          </div>
          <div className="catalog-media-field">
            <b>{tx('تصویر بندانگشتی','Thumbnail image')}</b>
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب تصویر بندانگشتی','Choose thumbnail')}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadSingleImage(file,'product',url=>ProductDraft((d:any)=>({...d,thumbnailUrl:url})));e.currentTarget.value='';}}/></label>
          <label>{tx('متن جایگزین تصویر','Image alt text')}<input maxLength={240} value={productDraft.imageAlt} onChange={e=>ProductDraft((d:any)=>({...d,imageAlt:e.target.value}))}/></label>
            {productDraft.thumbnailUrl&&<div className="catalog-media-preview"><img src={mediaUrl(productDraft.thumbnailUrl)} alt={productDraft.imageAlt||productDraft.name}/><code>{productDraft.thumbnailUrl}</code><button type="button" className="catalog-media-clear" onClick={()=>ProductDraft((d:any)=>({...d,thumbnailUrl:''}))}><X size={14}/>{tx('حذف بندانگشتی','Remove thumbnail')}</button></div>}
          </div>
          <div className="catalog-media-field span-two">
            <b>{tx('گالری تصاویر محصول','Product image gallery')}</b>
            <label className="catalog-media-picker"><ImagePlus size={15}/>{uploadingMedia?tx('در حال بارگذاری...','Uploading...'):tx('انتخاب چند تصویر برای گالری','Choose multiple gallery images')}<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={uploadingMedia} onChange={e=>{void uploadGalleryImages(e.target.files);e.currentTarget.value='';}}/></label>
            {!!productDraft.gallery.split('\n').filter((x:string)=>x.trim()).length&&<div className="catalog-media-gallery">{productDraft.gallery.split('\n').filter((x:string)=>x.trim()).map((url:string,index:number)=><div className="catalog-media-gallery-item" key={url+'-'+index}><img src={mediaUrl(url)} alt={productDraft.imageAlt||productDraft.name}/><button type="button" onClick={()=>ProductDraft((d:any)=>({...d,gallery:d.gallery.split('\n').filter((x:string,i:number)=>i!==index).join('\n')}))} aria-label={tx('حذف تصویر گالری','Remove gallery image')}><X size={13}/></button></div>)}</div>}
          </div>
        </div>
        <section className="catalog-form-section"><header><div><b>{tx('مشخصات فنی اختصاصی دسته‌بندی','Category-specific technical specifications')}</b><small>{tx('فیلدها از تعاریف دسته‌بندی دریافت می‌شوند؛ موارد اجباری با ستاره مشخص شده‌اند.','Fields are driven by category definitions; required fields are marked.')}</small></div><span>{definitions.filter(d=>d.isActive&&!d.isVariantAxis).length} {tx('مشخصه','attributes')}</span></header>
          {!productDraft.categoryId?<p className="catalog-note">{tx('ابتدا دسته‌بندی محصول را انتخاب کنید.','Select a category first.')}</p>:definitions.filter(d=>d.isActive).length?<div className="iam-form-grid">{definitions.filter(d=>d.isActive&&!d.isVariantAxis).map(def=><label key={def._id} className={def.required?'required':''}>{def.label}{renderAttributeInput(def,attributeValues[def.key]||'',value=>updateAttrValue(def.key,value))}{def.isVariantAxis&&<small>{tx('قابل استفاده برای تنوع محصول','Used as a variant axis')}</small>}</label>)}</div>:<p className="catalog-note">{tx('برای این دسته‌بندی هنوز مشخصات فنی تعریف نشده است. از بخش دسته‌بندی‌ها، مشخصات و فیلترها را تعریف کنید.','No technical attributes defined for this category. Add them from Categories → Attributes and filters.')}</p>}
        </section>
        <section className="catalog-form-section"><header><div><b>{tx('مشخصات فیزیکی و حمل','Physical and shipping specifications')}</b><small>{tx('اطلاعات اختیاری برای انبارش و لجستیک.','Optional information for storage and logistics.')}</small></div></header>
          <div className="iam-form-grid">
            <label>{tx('چگالی استاندارد (kg/m³)','Standard density (kg/m³)')}<input type="number" min="0.001" step="any" value={physical.standardDensityKgM3||''} onChange={e=>PhysicalState(d=>({...d,standardDensityKgM3:e.target.value}))}/></label>
            <label>{tx('وزن حمل (گرم)','Shipping weight (g)')}<input type="number" min="0.001" step="any" value={physical.shippingWeightG||''} onChange={e=>PhysicalState(d=>({...d,shippingWeightG:e.target.value}))}/></label>
            <label>{tx('حداقل دمای حمل (°C)','Minimum transport temperature (°C)')}<input type="number" min="-80" max="80" step="any" value={physical.temperatureMinC||''} onChange={e=>PhysicalState(d=>({...d,temperatureMinC:e.target.value}))}/></label>
            <label>{tx('حداکثر دمای حمل (°C)','Maximum transport temperature (°C)')}<input type="number" min="-80" max="80" step="any" value={physical.temperatureMaxC||''} onChange={e=>PhysicalState(d=>({...d,temperatureMaxC:e.target.value}))}/></label>
            <label>{tx('طول بسته‌بندی (mm)','Package length (mm)')}<input type="number" min="0.001" step="any" value={physical.lengthMm||''} onChange={e=>PhysicalState(d=>({...d,lengthMm:e.target.value}))}/></label>
            <label>{tx('عرض بسته‌بندی (mm)','Package width (mm)')}<input type="number" min="0.001" step="any" value={physical.widthMm||''} onChange={e=>PhysicalState(d=>({...d,widthMm:e.target.value}))}/></label>
            <label>{tx('ارتفاع بسته‌بندی (mm)','Package height (mm)')}<input type="number" min="0.001" step="any" value={physical.heightMm||''} onChange={e=>PhysicalState(d=>({...d,heightMm:e.target.value}))}/></label>
            <label className="iam-switch-field"><span><b>{tx('نیازمند زنجیره سرد','Requires cold chain')}</b><small>{tx('در حمل و نگهداری کنترل دما لازم است.','Temperature-controlled handling required.')}</small></span><input type="checkbox" checked={physical.requiresRefrigeration} onChange={e=>PhysicalState(d=>({...d,requiresRefrigeration:e.target.checked}))}/></label>
            <label className="iam-switch-field"><span><b>{tx('شکننده','Fragile')}</b><small>{tx('در حمل نیازمند مراقبت ویژه است.','Requires special handling.')}</small></span><input type="checkbox" checked={physical.fragile} onChange={e=>PhysicalState(d=>({...d,fragile:e.target.checked}))}/></label>
          </div>
        </section>
      </div>}

      {error&&<div className="iam-alert error"><AlertCircle size={15}/><span>{error}</span></div>}
      <footer><button type="button" className="iam-secondary" onClick={()=>Editor(null)}>{tx('انصراف','Cancel')}</button><button className="primary" disabled={saving||uploadingMedia}>{uploadingMedia?tx('در حال بارگذاری تصویر...','Uploading image...'):saving?tx('در حال ذخیره...','Saving...'):tx('ذخیره اطلاعات','Save')}</button></footer>
    </form></div>}

    {variantMaster&&<div className="iam-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)VariantMaster(null)}}><section className="iam-editor catalog-variant-editor"><header><div><small>{tx('مدیریت تنوع محصول','Product variants')}</small><h2>{variantMaster.name}</h2><p>{tx('محصول مادر','Master product')}: <code>{variantMaster.sku}</code></p></div><button onClick={()=>VariantMaster(null)}><X size={18}/></button></header>
      <div className="catalog-variant-list">{variants.map(v=><article key={idOf(v)}><div><b>{v.name}</b><small><code>{v.sku}</code> · {unitName(v.baseUnitCode)} · {v.attributes.filter(a=>variantDefinitions.some(d=>d.key===a.key)).map(a=>a.label+': '+a.value).join('، ')}</small></div><button className="iam-icon-button" title={tx('ویرایش تنوع','Edit variant')} onClick={()=>openVariantEdit(v)}><Pencil size={14}/></button><span className={'iam-state '+(v.isPublished?'good':'warn')}>{v.isPublished?tx('منتشر','Published'):tx('پیش‌نویس','Draft')}</span><button className="iam-icon-button" onClick={()=>void publishProduct(v,!v.isPublished)}>{v.isPublished?<X size={14}/>:<Check size={14}/>}</button></article>)}{!variants.length&&!variantLoading&&<div className="iam-empty">{tx('هنوز تنوعی برای این محصول تعریف نشده است.','No variants defined for this product yet.')}</div>}{variantLoading&&<div className="iam-loading"><RefreshCw size={16}/>{tx('در حال دریافت تنوع‌ها...','Loading variants...')}</div>}</div>
      <form className="catalog-variant-form" onSubmit={saveVariant}><h3>{editingVariant?<Pencil size={16}/>:<Plus size={16}/>}{editingVariant?tx('ویرایش نوع / کیفیت','Edit type or quality'):tx('افزودن نوع / کیفیت جدید','Add a new type or quality')}</h3><div className="iam-form-grid">
        <label className="required">{tx('نام نوع محصول','Variant name')}<input required value={variantDraft.name} onChange={e=>VariantDraft((d:any)=>({...d,name:e.target.value,slug:d.slug||safeSlug(e.target.value)}))}/></label>
        <label className="required">{tx('SKU یکتا','Unique SKU')}<input required pattern="[A-Za-z0-9][A-Za-z0-9._-]*" value={variantDraft.sku} onChange={e=>VariantDraft((d:any)=>({...d,sku:e.target.value.toUpperCase()}))}/></label>
        <label className="required">{tx('Slug','URL slug')}<input required value={variantDraft.slug} onChange={e=>VariantDraft((d:any)=>({...d,slug:e.target.value}))}/></label>
        <label className="required">{tx('واحد پایه این نوع','Variant base unit')}<select required value={variantDraft.baseUnitCode} onChange={e=>VariantDraft((d:any)=>({...d,baseUnitCode:e.target.value,alternativeUnitCodes:[]}))}><option value="">{tx('انتخاب واحد','Select unit')}</option>{baseUnits.map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol})</option>)}</select></label>
        <label>{tx('واحدهای جایگزین','Alternative units')}<select multiple value={variantDraft.alternativeUnitCodes} onChange={e=>VariantDraft((d:any)=>({...d,alternativeUnitCodes:Array.from(e.target.selectedOptions).map(o=>o.value)}))}>{units.filter(u=>u.isActive&&!u.isBase&&u.baseUnitCode===variantDraft.baseUnitCode).map(u=><option key={u.code} value={u.code}>{u.nameFa} ({u.symbol}) ×{u.factorToBase}</option>)}</select></label>
        <label>{tx('بارکد','Barcode')}<input value={variantDraft.barcode} onChange={e=>VariantDraft((d:any)=>({...d,barcode:e.target.value.toUpperCase()}))}/></label>
        {variantDefinitions.map(def=><label key={def._id} className={def.required?'required':''}>{def.label}{renderAttributeInput(def,variantValues[def.key]||'',value=>VariantValues((old:Record<string,string>)=>({...old,[def.key]:value})))}</label>)}
      </div>
      {error&&<div className="iam-alert error"><AlertCircle size={15}/>{error}</div>}
      <footer>{editingVariant&&<button type="button" className="iam-secondary" onClick={openVariantCreate}>{tx('لغو ویرایش','Cancel edit')}</button>}<button className="primary" disabled={saving}>{saving?tx('در حال ثبت...','Saving...'):tx(editingVariant?'ذخیره تغییرات تنوع':'ثبت تنوع محصول',editingVariant?'Save variant changes':'Create variant')}</button></footer></form>
    </section></div>}
  </div>;
}
