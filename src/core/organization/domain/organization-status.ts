export enum OrganizationType {
  COMPANY = 'company',
  SOLE_PROPRIETOR = 'sole_proprietor',
  COOPERATIVE = 'cooperative',
  PRODUCER = 'producer',
  LOGISTICS_PROVIDER = 'logistics_provider',
  TRADE_PARTNER = 'trade_partner',
  PLATFORM = 'platform',
}

export enum OrganizationStatus {
  DRAFT = 'draft',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUSPENDED = 'suspended',
  ARCHIVED = 'archived',
}

export enum MembershipStatus {
  INVITED = 'invited',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REVOKED = 'revoked',
}

export enum TenantStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DECOMMISSIONED = 'decommissioned',
}

export enum OrganizationMemberRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MANAGER = 'manager',
  OPERATOR = 'operator',
  VIEWER = 'viewer',
}
