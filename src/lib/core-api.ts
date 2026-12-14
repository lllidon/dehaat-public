const API_BASE = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:3124/api').replace(/\/+$/, '');

export async function coreRequest<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + path, {
    ...init,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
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

export async function coreUpload<T = any>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(API_BASE + path, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
    body: formData,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message ?? 'بارگذاری مدرک ناموفق بود.';
    throw new Error(Array.isArray(message) ? message.join('، ') : String(message));
  }
  return payload as T;
}

export type UpgradeRoleCode = 'producer' | 'business_owner' | 'service_provider' | 'driver' | 'inspector';
export type AccountUpgradeDocument = {
  fileId: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
  uploadedAt?: string;
  verificationStatus?: 'pending' | 'verified' | 'rejected';
  verificationNote?: string;
};
export type AccountUpgradeRequest = {
  _id: string;
  status: 'submitted' | 'under_review' | 'changes_requested' | 'approved' | 'rejected';
  requestedRoles: UpgradeRoleCode[];
  assignedBusinessCode?: string | null;
  organizationStatus?: string | null;
  organization?: { name: string; type: string; provinceCode?: string; cityCode?: string; address?: string; registrationNumber?: string; nationalId?: string; requestedBusinessCode?: string };
  details: Record<string, any>;
  documents: AccountUpgradeDocument[];
  version: number;
  isAmendment: boolean;
  amendsRequestId?: string;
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
export type UploadedAccountEvidence = {
  id: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
  uploadedAt: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
};
