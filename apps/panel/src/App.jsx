import { useEffect, useState } from 'react';
import Login from './components/Login';
import Workspace from './components/Workspace';
import { completeCoreMemberLogin } from './lib/sso';
import './styles.css';
const TOKEN_KEY = 'dehaat.service.accessToken';
const BASE_PATH = new URL(import.meta.env.BASE_URL, window.location.origin).pathname.replace(/\/$/, '');
const SSO_CALLBACK_PATH = BASE_PATH + '/sso/callback';
export default function App() {
  const [token,setToken]=useState(()=>sessionStorage.getItem(TOKEN_KEY)||'');
  const [busy,setBusy]=useState(window.location.pathname===SSO_CALLBACK_PATH);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    if(window.location.pathname!==SSO_CALLBACK_PATH) return;
    completeCoreMemberLogin().then(value=>{
      if(!active)return;
      sessionStorage.setItem(TOKEN_KEY,value);setToken(value);
      window.history.replaceState({},'',BASE_PATH+'/');
    }).catch(reason=>{
      if(!active)return;
      setError(reason.message||'ورود یکپارچه ناموفق بود.');
      window.history.replaceState({},'',BASE_PATH+'/');
    }).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[]);
  function login(value){sessionStorage.setItem(TOKEN_KEY,value);setToken(value);}
  function logout(){sessionStorage.removeItem(TOKEN_KEY);setToken('');}
  if(busy)return <main className="login-page"><section className="login-card"><div className="brand"><strong>دهات</strong></div><p>در حال تکمیل ورود یکپارچه...</p></section></main>;
  return token?<Workspace token={token} onLogout={logout}/>:<><Login onLogin={login}/>{error&&<div className="sso-error">{error}</div>}</>;
}
