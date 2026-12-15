# Account Upgrade and Unified Workspace

## Customer flow
- The customer signs in using the existing Core customer session.
- Website submits one account upgrade request. The browser does not send memberId or customerId; Core derives both from the HttpOnly customer session.
- The request includes requested roles, organization details, activity description and optional note.
- Core creates a draft organization and owner membership as part of the application record. Neither grants workspace access while the request is pending.
- The platform administrator reviews the single request through Core Panel.

## Approval
- Core approves or rejects the account upgrade and writes organization review history.
- Approval activates the organization and grants the dehaat_workspace self-scoped role.
- Requested roles are assigned only if their role definition allows self. Inspector requests remain visible as approved but require a separate geographic scope assignment in IAM.
- Producer approvals grant organization-scoped catalog product capabilities, global Service Panel workspace entry, and organization-scoped producer profile/listing capabilities. Producers use the Service Panel; the Business Panel remains reserved for business owners. Existing approved producer accounts can be reconciled with `npm run backfill:producer-service-access` (dry-run by default; set `APPLY=true` to write grants).
- Service-provider and driver approvals grant the global service workspace, profile, listing, assignment and job-update capabilities. The Service API still requires the provider profile itself to be approved before creating listings.
- Tenant database provisioning remains lazy and is performed by Business API when the approved organization is first resolved.

## Same-origin workspace
- /workspace is the internal workspace hub.
- /workspace/business/* is reverse-proxied by Next.js to Business Panel.
- /workspace/services/* is reverse-proxied by Next.js to Service Panel.
- The panel apps use matching Vite base paths and Core PKCE redirect URIs.
- Customer authentication issues a second HttpOnly member-session cookie at /api/identity/member so the Core authorize endpoint can complete SSO without exposing tokens to the browser URL.
