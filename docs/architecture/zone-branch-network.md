# Zone and Branch Network

## Purpose

The platform keeps one shared API and database while partitioning operational access by province zone and branch. A zone is the province-level customer visibility boundary. A branch is the operational boundary for orders and staff.

## Organizational hierarchy

```text
Platform Admin
  └── Zone (one province)
        ├── Zone Manager
        ├── Branch: Sari
        │     ├── Branch Manager
        │     ├── Sales Staff
        │     ├── Warehouse Staff
        │     └── Finance Staff
        └── Branch: Babol
              ├── Branch Manager
              └── Branch Staff
```

- Platform Admin creates and deactivates zones and appoints zone managers.
- A province can have one zone. The unique `provinceCode` index prevents duplicate zones, including inactive zones.
- Zone Managers create branches in their zone and appoint or replace branch managers.
- Branch Managers create, deactivate, and configure operational users (sales, warehouse, finance, and general branch staff) only within their own branch.
- Branch Managers create and manage staff assignments within their own branch.
- Staff assignments are separate from the user account. The current operational invariant is one active assignment per staff account; this keeps permission and data scope unambiguous. Multi-branch accounts can be introduced later with a scope-aware permission resolver.

## Data ownership and visibility

| Resource | Scope | Rule |
|---|---|---|
| Zone | Province | One zone per province code |
| Branch | Zone | Every branch belongs to exactly one zone |
| Staff assignment | Zone + optional branch | Zone manager uses a zone assignment; branch roles require a branch assignment |
| Customer | Zone | Province determines zone; every branch in the zone can see the same customers |
| Order | Branch, with zone routing metadata | Branch staff see only orders assigned to their branch; zone managers see all orders in their zone, including unassigned orders |

Customer records store `zoneId` in addition to `provinceCode`. Creating a zone backfills existing customers with that province code that do not yet have a zone assignment.

Orders store `zoneId`, `branchId`, `branchAssignedAt`, and `branchAssignedBy`. A new order derives its zone from the registered buyer's customer profile or delivery province. A supplied branch is accepted only when it belongs to that zone. If no branch is supplied, the order remains in the zone's unassigned queue. The zone manager assigns it to a branch. For older orders without `zoneId`, the zone manager's order query also resolves the zone through the buyer's current customer record; assignment writes the zone and branch to the order.

## Authorization

- Platform roles identify broad account classes: `platform_admin`, `zone_manager`, `branch_manager`, and `branch_staff`.
- `staff_assignments` store the actual zone/branch scope, operational role code, active period, assigning user, and permission set.
- `PanelAccessGuard` reloads active assignments from MongoDB for each request and merges assignment permissions into the request principal. A client-supplied zone or branch ID is never sufficient to grant access.
- `RequireRoles` validates the account class. `RequireAccess` validates the effective permission. Service/controller scope filters constrain the records the user can read or mutate.
- Permission edits and assignment deactivation take effect on the next request. The guard does not trust stale permission arrays from a login token.

## Role permission presets

- `zone_manager`: branch lifecycle, branch-manager appointment, zone customer access, zone order visibility and branch assignment. It cannot create operational staff directly.
- `branch_manager`: operational staff administration within the assigned branch, shared zone customer access, branch order operations and financial document access.
- `sales`: customer and address operations plus order operations.
- `warehouse`: branch context and order operations.
- `finance`: branch context and order financial documents.
- `branch_staff`: read-only shared customer and order access.

A manager may reduce a user's preset permission set. The API rejects permissions outside the selected role's allowlist.

## API surface

- `GET /panel/structure/context`
- `GET /panel/structure/zones`
- `POST /panel/structure/zones` — Platform Admin only
- `PATCH /panel/structure/zones/:id` — Platform Admin only
- `GET /panel/structure/zones/:zoneId/branches`
- `POST /panel/structure/zones/:zoneId/branches` — Zone Manager or Platform Admin
- `PATCH /panel/structure/branches/:branchId`
- `GET /panel/structure/staff-roles`
- `GET /panel/structure/staff`
- `POST /panel/structure/staff`
- `PATCH /panel/structure/staff/:assignmentId`
- `POST /panel/orders/:orderCode/assign-branch` — Zone Manager or Platform Admin

## Deployment and initialization

After deploying the backend:

```bash
npm run seed:geography
npm run seed:core
npm run build
npm start
```

The geography seed provides province/city master data. The core seed registers the permission codes used by the zone/branch role presets. Existing customer zone membership is backfilled when the corresponding zone is created.

## Deliberate boundaries

- Branches do not get independent customer copies.
- A customer is not permanently owned by a branch.
- A branch manager cannot see another branch's orders or staff.
- A zone manager can see all zone customers and all zone orders, but cannot create or edit zones.
- There is no separate database, tenant, or deployment per zone/branch.
