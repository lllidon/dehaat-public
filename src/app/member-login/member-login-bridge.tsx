'use client';

import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, ShieldCheck } from 'lucide-react';

const CORE_API = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');

export default function MemberLoginBridge() {
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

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

    const validClientId = clientId;
    const validRedirectUri = redirectUri;
    const validCodeChallenge = codeChallenge;
    const validState = state;
    const resumePath = window.location.pathname + window.location.search;

    async function continueAuthorization() {
      try {
        // Check the central browser session before navigating to the API.
        // This keeps an expired/missing cookie from exposing a raw API 401 page.
        const sessionResponse = await fetch(CORE_API + '/identity/member/session', {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });

        if (sessionResponse.status === 401) {
          const loginUrl = new URL('/login', window.location.origin);
          loginUrl.searchParams.set('returnTo', resumePath);
          window.location.replace(loginUrl.toString());
          return;
        }

        if (!sessionResponse.ok) {
          throw new Error('بررسی نشست مرکزی با خطا مواجه شد. لطفاً چند لحظه بعد دوباره تلاش کنید.');
        }

        const authorize = new URL(CORE_API + '/identity/member/authorize');
        authorize.searchParams.set('clientId', validClientId);
        authorize.searchParams.set('redirectUri', validRedirectUri);
        authorize.searchParams.set('codeChallenge', validCodeChallenge);
        authorize.searchParams.set('state', validState);
        authorize.searchParams.set('scope', scope);
        window.location.replace(authorize.toString());
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'ارتباط با هسته مرکزی دهات برقرار نشد.');
      }
    }

    void continueAuthorization();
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
