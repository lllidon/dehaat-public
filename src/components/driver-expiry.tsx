'use client';

import {useId, useRef, useState} from 'react';
import {CalendarDays, ChevronLeft, ChevronRight, X} from 'lucide-react';
import './driver-fields.css';

const months = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const digits = new Intl.NumberFormat('fa-IR', {useGrouping:false});
const persian = new Intl.DateTimeFormat('en-US-u-ca-persian', {year:'numeric', month:'numeric', day:'numeric', timeZone:'UTC'});
const display = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {year:'numeric',month:'2-digit',day:'2-digit',timeZone:'UTC'});
const dayMs = 86400000;
function parts(ms:number) {
  const values = Object.fromEntries(persian.formatToParts(ms).map(p=>[p.type,Number(p.value)]));
  return {year:values.year, month:values.month, day:values.day};
}
function iso(ms:number) { return new Date(ms).toISOString().slice(0,10); }
function today() {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'}).format(new Date());
}
// Derive Nowruz and leap years from the same Persian calendar used for display.
function nowruz(year:number) {
  const april = Date.UTC(year+621,3,1);
  return april - (parts(april).day-1)*dayMs;
}
export function monthGrid(year:number, month:number) {
  const start = nowruz(year);
  const first = start + ((month-1)*30 + Math.min(month-1,6))*dayMs;
  const count = month<=6 ? 31 : month<12 ? 30 : (nowruz(year+1)-first)/dayMs;
  return {offset:(new Date(first).getUTCDay()+1)%7, days:Array.from({length:count},(_,i)=>iso(first+i*dayMs))};
}

type Props = { label:string; value:string; required?:boolean; onChange:(value:string)=>void };
export default function DriverExpiry({label,value,required,onChange}:Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = value && Number.isFinite(Date.parse(value)) ? value.slice(0,10) : '';
  const [view,setView] = useState<{year:number;month:number}>();
  const current = today();
  const thisYear = parts(Date.parse(current)).year;
  const grid = view && monthGrid(view.year,view.month);
  function choose(date:string) {onChange(date); dialog.current?.close();}
  function move(delta:number) {
    if (!view) return;
    const index = view.year*12+view.month-1+delta;
    setView({year:Math.floor(index/12),month:index%12+1});
  }
  return <div className="qualification-field">
    <span id={id}>{label}{required && <i> *</i>}</span>
    <button className="driver-date" type="button" aria-haspopup="dialog" aria-labelledby={id+' '+id+'-value'} onClick={()=>{
      setView(parts(Date.parse(selected || current)));
      dialog.current?.showModal();
    }}>
      <bdi id={id+'-value'}>{selected ? display.format(Date.parse(selected)) : 'انتخاب تاریخ شمسی'}</bdi>
      <CalendarDays size={18}/>
    </button>
    <dialog className="driver-calendar" ref={dialog} aria-label={label} dir="rtl" onClose={()=>setView(undefined)}>
      {view && grid && <>
        <header><strong>{label}</strong><button type="button" aria-label="بستن تقویم" onClick={()=>dialog.current?.close()}><X size={18}/></button></header>
        <div className="driver-month">
          <button type="button" aria-label="ماه قبل" onClick={()=>move(-1)}><ChevronRight size={18}/></button>
          <select aria-label="ماه شمسی" value={view.month} onChange={e=>setView({...view,month:Number(e.target.value)})}>
            {months.map((m,i)=><option key={m} value={i+1}>{m}</option>)}
          </select>
          <select aria-label="سال شمسی" value={view.year} onChange={e=>setView({...view,year:Number(e.target.value)})}>
            {Array.from({length:41},(_,i)=>view.year-20+i).map(y=><option key={y} value={y}>{digits.format(y)}</option>)}
          </select>
          <button type="button" aria-label="ماه بعد" onClick={()=>move(1)}><ChevronLeft size={18}/></button>
        </div>
        <div className="driver-days">
          {['ش','ی','د','س','چ','پ','ج'].map(d=><small key={d}>{d}</small>)}
          {grid.days.map((date,i)=><button type="button" key={date} style={i===0?{gridColumnStart:grid.offset+1}:undefined}
            disabled={date<current} aria-label={digits.format(i+1)+' '+months[view.month-1]+' '+digits.format(view.year)}
            aria-pressed={selected===date} aria-current={date===current?'date':undefined}
            onClick={()=>choose(date)}>{digits.format(i+1)}</button>)}
        </div>
        <footer><button type="button" onClick={()=>setView(parts(Date.parse(current)))}>ماه جاری · {digits.format(thisYear)}</button>
          {!required && selected && <button type="button" onClick={()=>choose('')}>پاک کردن تاریخ</button>}
        </footer>
      </>}
    </dialog>
  </div>;
}
