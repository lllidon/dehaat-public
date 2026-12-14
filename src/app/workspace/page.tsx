import type { Metadata } from 'next';
import WorkspaceHub from '@/components/workspace-hub';

export const metadata: Metadata = { title: 'پنل دهات', robots: { index: false, follow: false } };

export default function WorkspacePage() {
  return <WorkspaceHub />;
}
