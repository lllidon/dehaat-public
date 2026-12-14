const API_BASE = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:3124/api').replace(/\/+$/, '');

export async function coreRequest<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + path, {
    ...init,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message ?? 'ارتباط با هسته دهات ناموفق بود.';
    throw new Error(Array.isArray(message) ? message.join('، ') : String(message));
  }
  return payload as T;
}

export type UpgradeRoleCode = 'producer' | 'business_owner' | 'service_provider' | 'driver' | 'inspector';
export type AccountUpgradeRequest = {
  _id: string;
  status: 'submitted' | 'under_review' | 'approved' | 'rejected';
  requestedRoles: UpgradeRoleCode[];
  organization?: { name: string; type: string; provinceCode?: string; cityCode?: string };
  activityDescription: string;
  applicantNote?: string;
  reviewNote?: string;
  submittedAt?: string;
  reviewedAt?: string;
};
export type AccountUpgradeSnapshot = {
  requests: AccountUpgradeRequest[];
  latestRequest: AccountUpgradeRequest | null;
  activeRoles: string[];
  workspaceAccess: boolean;
  organizations: Array<{ id: string; name: string; code: string; type: string; status: string }>;
};
