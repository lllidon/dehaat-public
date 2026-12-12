import {useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,Eye,EyeOff,Globe2,Leaf,LockKeyhole,Mail,ShieldCheck,Sprout} from 'lucide-react';
import type {AuthSession,PanelUser} from './auth';
import type {Language} from './i18n';
import './login.css';
type Props={language:Language;onLanguageChange:(language:Language)=>void;onAuthenticated:(session:AuthSession,remember:boolean)=>void};
const copy={
 fa:{brand:'دهات',eyebrow:'زنجیره هوشمند تأمین و تجارت',headline:'مدیریت یکپارچه، از مزرعه تا بازار',description:'به مرکز مدیریت دهات خوش آمدید. با حساب سازمانی خود وارد شوید و عملیات پلتفرم را مدیریت کنید.',login:'ورود به پنل مدیریت',loginHint:'برای ادامه، اطلاعات حساب کاربری خود را وارد کنید.',identity:'ایمیل یا نام کاربری',identityHint:'ایمیل یا نام کاربری مدیر پنل',password:'گذرواژه',passwordHint:'گذرواژه خود را وارد کنید',remember:'این دستگاه را به خاطر بسپار',submit:'ورود امن به پنل',loading:'در حال بررسی اطلاعات...',secure:'نشست امن · اعتبار ۱۵ دقیقه',support:'برای دریافت دسترسی با مدیر سامانه تماس بگیرید.',copyright:'© ۱۴۰۵ دهات · تمامی حقوق محفوظ است',feature1:'مدیریت متمرکز سازمان‌ها',feature2:'نظارت بر سفارش و لجستیک',feature3:'شفافیت مالی و عملیاتی',genericError:'ورود انجام نشد. اطلاعات حساب را بررسی کنید.',networkError:'ارتباط با هسته برقرار نشد. آدرس API و وضعیت سرور را بررسی کنید.',invalidResponse:'پاسخ ورود از سرور معتبر نیست.',required:'ایمیل/نام کاربری و گذرواژه را وارد کنید.'},
 en:{brand:'Dehaat',eyebrow:'Smart supply chain & commerce',headline:'One platform, from farm to market',description:'Welcome to Dehaat Central. Sign in with your platform account to manage operations across the ecosystem.',login:'Sign in to administration',loginHint:'Enter your account credentials to continue.',identity:'Email or username',identityHint:'Your panel email or username',password:'Password',passwordHint:'Enter your password',remember:'Remember this device for this tab',submit:'Sign in securely',loading:'Authenticating...',secure:'Secure session · 15-minute expiry',support:'Contact your platform administrator if you need access.',copyright:'© 2026 Dehaat · All rights reserved',feature1:'Centralized organization management',feature2:'Orders and logistics oversight',feature3:'Financial and operational visibility',genericError:'Sign-in failed. Check your account details.',networkError:'Could not reach Core. Check the API URL and server status.',invalidResponse:'The authentication response was invalid.',required:'Enter your email/username and password.'}
};
const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'');
export default function LoginPage({language,onLanguageChange,onAuthenticated}:Props){
 const t=copy[language];const[identifier,Identifier]=useState('');const[password,Password]=useState('');const[show,Show]=useState(false);const[remember,Remember]=useState(true);const[busy,Busy]=useState(false);const[error,ErrorMessage]=useState('');
 const submit=async(e:FormEvent)=>{e.preventDefault();ErrorMessage('');if(!identifier.trim()||!password){ErrorMessage(t.required);return;}Busy(true);
  try{const response=await fetch(API_BASE+'/panel/auth/login',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({email:identifier.trim(),password})});const payload=await response.json().catch(()=>({}));if(!response.ok){const message=Array.isArray(payload?.message)?payload.message.join(' '):typeof payload?.message==='string'?payload.message:'';ErrorMessage(response.status===401?t.genericError:message||t.genericError);return;}if(typeof payload?.accessToken!=='string'||!payload.accessToken||!payload.user?.id){ErrorMessage(t.invalidResponse);return;}const user=payload.user as PanelUser;const expiresIn=Number(payload.expiresIn)||900;onAuthenticated({accessToken:payload.accessToken,tokenType:'Bearer',expiresAt:Date.now()+expiresIn*1000,user},remember);
  }catch{ErrorMessage(t.networkError);}finally{Busy(false);}
 };
 const isFa=language==='fa';const Forward=isFa?ArrowLeft:ArrowRight;
 return <main className="login-page" dir={isFa?'rtl':'ltr'} lang={language}>
  <div className="login-top"><div className="login-brand"><span className="login-mark"><b>د</b><i/></span><strong>{t.brand}<small>CORE</small></strong></div><button className="login-language" onClick={()=>onLanguageChange(isFa?'en':'fa')}><Globe2 size={16}/>{isFa?'English':'فارسی'}</button></div>
  <div className="login-layout">
   <section className="login-visual"><div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/><div className="visual-orbit orbit-three"/>
    <div className="visual-copy"><span className="visual-eyebrow"><Sprout size={15}/>{t.eyebrow}</span><h1>{t.headline}</h1><p>{t.description}</p></div>
    <div className="farm-art" aria-hidden="true"><div className="sun-disc"/><div className="hill hill-back"/><div className="hill hill-front"/><div className="field-lines"><i/><i/><i/><i/><i/></div>{['plant-one','plant-two','plant-three','plant-four','plant-five'].map(x=><div className={'plant '+x} key={x}><b/><i/><i/></div>)}</div>
    <div className="visual-features"><div><ShieldCheck size={17}/>{t.feature1}</div><div><Leaf size={17}/>{t.feature2}</div><div><LockKeyhole size={17}/>{t.feature3}</div></div><div className="visual-watermark">DEHAAT <span>·</span> CORE PLATFORM</div>
   </section>
   <section className="login-form-side"><div className="login-card"><div className="login-card-icon"><LockKeyhole size={22}/></div><div className="login-heading"><span>{isFa?'خوش آمدید':'WELCOME BACK'}</span><h2>{t.login}</h2><p>{t.loginHint}</p></div>
     <form onSubmit={submit}>
      <label className="login-label">{t.identity}<div className="login-input"><Mail size={18}/><input autoComplete="username" value={identifier} onChange={e=>Identifier(e.target.value)} placeholder={t.identityHint} disabled={busy}/></div></label>
      <label className="login-label">{t.password}<div className="login-input"><LockKeyhole size={18}/><input type={show?'text':'password'} autoComplete="current-password" value={password} onChange={e=>Password(e.target.value)} placeholder={t.passwordHint} disabled={busy}/><button type="button" className="show-password" onClick={()=>Show(!show)} aria-label={show?'Hide password':'Show password'}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
      <div className="login-options"><label><input type="checkbox" checked={remember} onChange={e=>Remember(e.target.checked)}/><span>{t.remember}</span></label><span className="secure-label"><ShieldCheck size={14}/>{t.secure}</span></div>
      {error&&<div className="login-error" role="alert">{error}</div>}
      <button className="login-submit" type="submit" disabled={busy}>{busy?<span className="login-spinner"/>:<Forward size={18}/>}<span>{busy?t.loading:t.submit}</span></button>
     </form><p className="login-support">{t.support}</p></div><footer className="login-copyright">{t.copyright}</footer></section>
  </div>
 </main>;
}
