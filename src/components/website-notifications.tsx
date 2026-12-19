'use client';
import { useEffect, useRef, useState } from 'react';
import { Bell, X, CheckCheck } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';

type Notice = { id:string; audience:string; kind:string; reference:string; occurredAt:string; read:boolean; summary?:string };
type Inbox = {items:Notice[]; unreadCount:number; total:number};
const labels:Record<string,string> = {
  'order.created':'سفارش جدید دریافت شد',
  'order.ready':'سفارش شما آماده تحویل است',
  'order.cancelled':'سفارش لغو شد',
  'order.rejected':'سفارش رد شد',
  'order.return_requested':'درخواست بازگشت سفارش ثبت شد',
};
export default function WebsiteNotifications({ organizations }: {organizations:{id:string;code:string}[]}) {
  const [open,setOpen]=useState(false);
  const [inbox,setInbox]=useState<Inbox>({items:[],unreadCount:0,total:0});
  const [error,setError]=useState('');
  const [loaded,setLoaded]=useState(false);
  const [busy,setBusy]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  const version=useRef(0);
  const refresh=async()=>{
    const current=++version.current;
    try {
      const result=await coreRequest<Inbox>('/customer/notifications');
      if(current===version.current){setInbox(result);setError('');setLoaded(true);}
    } catch {if(current===version.current){setError('دریافت اعلان‌ها ناموفق بود.');setLoaded(true);}}
  };
  useEffect(()=>{
    void refresh();
    const timer=window.setInterval(()=>{if(!document.hidden)void refresh();},15000);
    const onVisible=()=>{if(!document.hidden)void refresh();};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{++version.current;window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
  },[]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false);};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  const mark=async(id?:string)=>{
    setBusy(true);
    try {
      await coreRequest('/customer/notifications/'+(id?encodeURIComponent(id)+'/read':'read-all'),{method:'POST',body:'{}'});
      await refresh();
    } catch {setError('ثبت وضعیت خواندن اعلان ناموفق بود.');}
    finally {setBusy(false);}
  };
  const href=(notice:Notice)=>{
    if(!notice.audience.startsWith('org:'))return '/account?tab=orders';
    const org=organizations.find(item=>item.id===notice.audience.slice(4));
    return '/workspace/services?providerCategory=producer'+(org?'&organizationCode='+encodeURIComponent(org.code):'');
  };
  return <div ref={root} className="website-notice-wrap">
    <button className="website-notice-button" type="button" aria-label={'اعلان‌ها، '+inbox.unreadCount+' خوانده نشده'} aria-expanded={open} aria-controls="website-notice-inbox" onClick={()=>{setOpen(!open);if(!open)void refresh();}}>
      <Bell size={20}/>{inbox.unreadCount>0&&<i aria-live="polite">{inbox.unreadCount>99?'۹۹+':new Intl.NumberFormat('fa-IR').format(inbox.unreadCount)}</i>}
    </button>
    {open&&<section id="website-notice-inbox" className="website-notice-inbox" dir="rtl" aria-label="اعلان‌های دهات">
      <header><strong>اعلان‌ها</strong><button type="button" disabled={busy||!inbox.unreadCount} onClick={()=>void mark()}><CheckCheck size={15}/> همه خوانده شد</button><button type="button" aria-label="بستن اعلان‌ها" onClick={()=>setOpen(false)}><X size={17}/></button></header>
      {error&&<p role="alert">{error}</p>}
      {!loaded?<p>در حال دریافت اعلان‌ها...</p>:inbox.items.length===0?<p>هنوز اعلانی ندارید.</p>:
        <div className="website-notice-rows">{inbox.items.map(notice=><article key={notice.id} className={notice.read?'':'unread'}>
          <a href={href(notice)} onClick={event=>{event.preventDefault();void (async()=>{if(!notice.read)await mark(notice.id);window.location.assign(href(notice));})();}}>
            <strong>{labels[notice.kind]||'اعلان سفارش'}</strong>
            <small>سفارش {notice.reference}</small><small>{new Date(notice.occurredAt).toLocaleString('fa-IR')}</small>
          </a>
          {!notice.read&&<button type="button" disabled={busy} onClick={()=>void mark(notice.id)} aria-label="علامت‌گذاری به عنوان خوانده شده"><CheckCheck size={17}/></button>}
        </article>)}</div>}
    </section>}
  </div>;
}
