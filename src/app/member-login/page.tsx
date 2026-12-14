import type { Metadata } from 'next';
import MemberLoginBridge from './member-login-bridge';

export const metadata: Metadata = { title: 'ورود یکپارچه دهات', robots: { index: false, follow: false } };

export default function MemberLoginPage() {
  return <MemberLoginBridge />;
}
