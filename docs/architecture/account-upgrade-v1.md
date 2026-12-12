# Organization and Account Upgrade Review v1

Organization applications reuse the existing `organizations` and `organization_reviews` collections. The customer-facing application gateway creates and updates an owned draft through the trusted integration endpoints, then submits it for review. The Core review API lists applications, exposes submitted documents and review history, and allows an authorized platform administrator to approve, reject, or request corrections.

A request for corrections returns the organization to draft so the owner can amend and resubmit it. Rejection requires a reason. Every submission and decision is appended to review history.

Approval changes the organization's verified status. It does not automatically grant a customer role or create a tenant database. Role assignment and tenant provisioning remain explicit follow-up operations so that organization verification cannot silently grant unrelated permissions or provision infrastructure.

Endpoints: `POST /api/integration/organizations/applications`, `PATCH /api/integration/organizations/:id`, `POST /api/integration/organizations/:id/submit`.

Individual capability requests (such as driver or inspector roles) use `POST /api/integration/iam/role-requests` and `GET /api/integration/iam/role-requests?customerId=...`. The trusted customer gateway must derive `customerId` from the authenticated session; never accept an arbitrary customer identifier directly from an untrusted browser client. Pending requests are reviewed through `/api/panel/iam/role-requests`.
