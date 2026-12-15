'use client';
import {useState} from 'react';
import {CalendarPlus,ListChecks,LoaderCircle} from 'lucide-react';
import {useWeeklyBasket} from '@/components/weekly-basket-provider';
export default function WeeklyBasketToggle({productId,productName,compact=false}:{productId:string;productName:string;compact?:boolean}){
 const weekly=useWeeklyBasket();const [error,setError]=useState('');const selected=weekly.items.some(item=>item.productId===productId);
 const toggle=async()=>{setError('');if(!weekly.ready)return;if(!weekly.authenticated){window.location.assign('/login?returnTo='+encodeURIComponent(window.location.pathname+window.location.search));return}try{if(selected)await weekly.remove(productId);else await weekly.add(productId,1)}catch(e){setError(e instanceof Error?e.message:'به‌روزرسانی سبد هفتگی انجام نشد.')}};
 return <span className="weekly-toggle-wrap"><button type="button" className={'weekly-toggle'+(selected?' is-selected':'')+(compact?' is-compact':'')} disabled={!weekly.ready||weekly.pending} onClick={()=>void toggle()} aria-pressed={selected} aria-label={selected?'حذف '+productName+' از سبد هفتگی':'افزودن '+productName+' به سبد هفتگی'} title={selected?'حذف از سبد هفتگی':'افزودن به سبد هفتگی'}>{weekly.pending?<LoaderCircle size={16} className="spin"/>:selected?<ListChecks size={16}/>:<CalendarPlus size={16}/>} {!compact&&<span>{selected?'در سبد هفتگی':'افزودن به سبد هفتگی'}</span>}</button>{error&&<small className="weekly-toggle-error" role="alert">{error}</small>}</span>
}
