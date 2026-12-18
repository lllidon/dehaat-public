'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';

type InvoiceLine = {
  lineNo:number; productName:string; productSku?:string; qualityLabel?:string;
  quantityMilli:number; unitName:string; customerUnitPriceMinor:number; lineCustomerSubtotalMinor:number;
  lineDiscountMinor:number; lineTaxMinor:number; lineTotalMinor:number;
};
export type CustomerInvoiceData = {
  orderCode:string; placedAt:string; currencyCode:string;
  currency?:{name:string;symbol:string;decimals:number}|null;
  meta?:{orderStatus?:string;paymentStatus?:string;refundStatus?:string}|null;
  buyer:{name?:string;mobile?:string};seller:{name?:string;code?:string};
  delivery:{address?:string;postalCode?:string;method?:string};
  paymentMethod?:string;
  items:InvoiceLine[];customerSubtotalMinor:number;discountMinor:number;taxMinor:number;shippingMinor:number;grandTotalMinor:number;
};

const labels:Record<string,string> = {customer_pickup:'تحویل حضوری',platform_express:'تحویل فوری',platform_shared:'تحویل اشتراکی',platform_weekly:'تحویل هفتگی',seller_delivery:'ارسال توسط فروشنده',platform_logistics:'لجستیک دهات'};
const payments:Record<string,string> = {wallet:'کیف پول',online:'درگاه اینترنتی',bank_transfer:'انتقال بانکی',pay_on_delivery:'پرداخت هنگام تحویل'};
const number = new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3});
export default function CustomerInvoice({invoice,orderStatus,paymentStatus,onClose}:{invoice:CustomerInvoiceData;orderStatus:string;paymentStatus:string;onClose:()=>void}) {
  const closeRef=useRef<HTMLButtonElement>(null);
  const printRef=useRef<HTMLButtonElement>(null);
  const close=useRef(onClose);
  close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';closeRef.current?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();close.current();}
      if(e.key==='Tab'){
        e.preventDefault();
        (document.activeElement===closeRef.current?printRef.current:closeRef.current)?.focus();
      }
    };
    document.addEventListener('keydown',key);
    return ()=>{document.body.style.overflow=old;document.removeEventListener('keydown',key);previous?.focus();};
  },[]);
  const decimals=invoice.currency?.decimals ?? 0;
  const money=(value:number)=>new Intl.NumberFormat('fa-IR',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(value/10**decimals);
  const unit=invoice.currency?.name || (invoice.currencyCode==='IRR'?'ریال':invoice.currencyCode);
  const date=new Intl.DateTimeFormat('fa-IR',{dateStyle:'long',timeZone:'Asia/Tehran'}).format(new Date(invoice.placedAt));
  return createPortal(<div className="customer-invoice-overlay" dir="rtl" role="dialog" aria-modal="true" aria-label="پیش‌نمایش فاکتور">
    <div className="customer-invoice-toolbar">
      <div><strong>پیش‌نمایش فاکتور</strong><small>آماده چاپ یا ذخیره به صورت PDF</small></div>
      <div><button type="button" ref={printRef} className="invoice-print-button" onClick={()=>window.print()}><Printer size={18}/> چاپ فاکتور</button><button type="button" ref={closeRef} onClick={onClose} aria-label="بستن فاکتور"><X size={20}/></button></div>
    </div>
    <article className="customer-invoice-paper">
      <header className="invoice-heading">
        <div className="invoice-brand"><img src="/images/dehaat-logo.png" alt="لوگوی دهات" width={76} height={76}/><div><h1>دهات</h1><p>بازار آنلاین محصولات کشاورزی</p></div></div>
        <div className="invoice-reference"><h2>فاکتور خرید</h2><p>شماره سفارش <b dir="ltr">{invoice.orderCode}</b></p><p>تاریخ سفارش <b>{date}</b></p></div>
      </header>
      <div className="invoice-parties">
        <section><h3>فروشنده</h3><strong>{invoice.seller.name || '—'}</strong>{invoice.seller.code&&<p>کد فروشنده <bdi>{invoice.seller.code}</bdi></p>}</section>
        <section><h3>خریدار</h3><strong>{invoice.buyer.name || '—'}</strong>{invoice.buyer.mobile&&<p>تلفن <bdi>{invoice.buyer.mobile}</bdi></p>}</section>
      </div>
      <section className="invoice-delivery">
        <p>روش تحویل <b>{labels[invoice.delivery.method || ''] || '—'}</b></p>
        <p>روش پرداخت <b>{payments[invoice.paymentMethod || ''] || '—'}</b></p>
        {invoice.delivery.address && <p className="invoice-address">نشانی تحویل <b>{invoice.delivery.address}</b>{invoice.delivery.postalCode&&<> · کد پستی <bdi>{invoice.delivery.postalCode}</bdi></>}</p>}
      </section>
      <div className="invoice-table-scroll"><table className="invoice-table">
        <thead><tr><th>ردیف</th><th>شرح کالا</th><th>مقدار</th><th>قیمت واحد ({unit})</th><th>تخفیف</th><th>مالیات</th><th>جمع ({unit})</th></tr></thead>
        <tbody>{invoice.items.map(item=><tr key={item.lineNo}><td>{number.format(item.lineNo)}</td><td><strong>{item.productName}</strong>{item.qualityLabel&&<small>کیفیت {item.qualityLabel}</small>}{item.productSku&&<small dir="ltr">{item.productSku}</small>}</td><td>{number.format(item.quantityMilli/1000)} {item.unitName}</td><td>{money(item.customerUnitPriceMinor)}</td><td>{money(item.lineDiscountMinor)}</td><td>{money(item.lineTaxMinor)}</td><td>{money(item.lineTotalMinor)}</td></tr>)}</tbody>
      </table></div>
      <div className="invoice-bottom">
        <section className="invoice-status"><h3>وضعیت سفارش</h3><p>{orderStatus}</p><h3>وضعیت پرداخت</h3><p>{paymentStatus}</p>{invoice.meta?.refundStatus && !['not_requested','rejected'].includes(invoice.meta.refundStatus) && <small>برای مبلغ و وضعیت بازپرداخت، گردش کیف پول را بررسی کنید.</small>}</section>
        <dl className="invoice-totals">
          <div><dt>جمع کالاها</dt><dd>{money(invoice.customerSubtotalMinor)}</dd></div>
          <div><dt>تخفیف</dt><dd>{money(invoice.discountMinor)}</dd></div>
          <div><dt>مالیات</dt><dd>{money(invoice.taxMinor)}</dd></div>
          <div><dt>هزینه حمل</dt><dd>{money(invoice.shippingMinor)}</dd></div>
          <div className="invoice-grand"><dt>مبلغ کل سفارش ({unit})</dt><dd>{money(invoice.grandTotalMinor)}</dd></div>
        </dl>
      </div>
      <footer className="invoice-footer"><span>دهات | فاکتور سفارش بازارگاه</span><span>این سند منعکس‌کننده مبالغ ثبت‌شده سفارش است.</span></footer>
    </article>
  </div>,document.body);
}
