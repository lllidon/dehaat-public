'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle, ShieldCheck } from 'lucide-react';

const CORE_API = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');

export default function MemberLoginBridge() {
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const clientId = params.get('clientId') || params.get('client_id');
    const redirectUri = params.get('redirectUri') || params.get('redirect_uri');
    const codeChallenge = params.get('codeChallenge') || params.get('code_challenge');
    const state = params.get('state');
    const scope = params.get('scope') || 'openid profile organizations capabilities';

    if (!clientId || !redirectUri || !codeChallenge || !state) {
      setError('درخواست ورود یکپارچه کامل نیست. از پنل دهات دوباره وارد شوید.');
      return;
    }

    const authorize = new URL(CORE_API + '/identity/member/authorize');
    authorize.searchParams.set('clientId', clientId);
    authorize.searchParams.set('redirectUri', redirectUri);
    authorize.searchParams.set('codeChallenge', codeChallenge);
    authorize.searchParams.set('state', state);
    authorize.searchParams.set('scope', scope);
    window.location.replace(authorize.toString());
  }, []);

  return (
    <main className="member-login-bridge">
      <div>
        <span><ShieldCheck size={25}/></span>
        {error ? <><h1>ورود یکپارچه انجام نشد</h1><p>{error}</p><a href="/account">بازگشت به حساب کاربری</a></> :
          <><h1>در حال ورود به پنل دهات</h1><p><LoaderCircle className="spin" size={16}/> در حال بررسی نشست امن و انتقال به فضای کاری...</p></>}
      </div>
    </main>
  );
}
