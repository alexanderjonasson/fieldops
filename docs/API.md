# API

Every endpoint of the FieldOps API. The shapes are Zod schemas in `packages/shared/src/schemas/`, named in the tables below: they are the contract, and this page only points to them (ADR-004). How the API is built, and the permission matrix, are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Conventions

- **Base path** `/api/v1`, on the same origin as the web app (`https://<app>.vercel.app/api/v1`, or `http://localhost:5173/api/v1` through the dev proxy).
- **Auth** is a session cookie set by sign-in or sign-up. Send it with every request (`credentials: "same-origin"` in the browser). Without a valid session, endpoints marked "signed in" answer 401.
- **Bodies** are JSON. Dates are ISO 8601 strings (`2026-12-09T14:30:00.000Z`), and days are `YYYY-MM-DD`.
- **Lists** are paginated with `?page=1&pageSize=20` (`pageSize` at most 100) and answer `{ items, page, pageSize, total }`.
- **Scope.** Everything is limited to the caller's organization, and for technicians and customer users further still. Anything outside it answers 404, the same as an id that does not exist (ADR-008).
- **Writes to a work order** send the `version` the client read. A stale one answers 409 `VERSION_CONFLICT` (ADR-010).
- **Routes that set a session cookie** (sign-up, accept, demo) need an `Origin` header from the web app's own origin, or they answer 403.

### Errors

Errors are `application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Validation failed",
  "status": 400,
  "code": "VALIDATION_FAILED",
  "requestId": "0563e559-3238-46be-a984-76c566256b99",
  "errors": [{ "path": "email", "message": "Enter a valid email address" }]
}
```

Branch on `code`, never on `title`. The codes and their statuses are listed in [ARCHITECTURE.md](ARCHITECTURE.md#errors) and defined in `problem.ts`. Every response has an `X-Request-Id` header with the id that the logs use.

## Health

| Method | Path          | Auth | Answers                                                   |
| ------ | ------------- | ---- | --------------------------------------------------------- |
| GET    | `/api/health` | none | `200 { "status": "ok" }`. Used to wake the free API host. |

## Account and session

| Method | Path       | Auth      | Body / query        | Answers                                                                                         |
| ------ | ---------- | --------- | ------------------- | ----------------------------------------------------------------------------------------------- |
| POST   | `/sign-up` | none      | `signUpInputSchema` | `201 { userId }` and the session cookie. Creates the user and their organization, as its owner. |
| GET    | `/me`      | signed in |                     | `meResponseSchema`: the user, their organization (with `isDemo`), role and `customerId`.        |

Sign-in and sign-out are Better Auth's own endpoints (ADR-006):

| Method | Path                      | Body                  | Answers                            |
| ------ | ------------------------- | --------------------- | ---------------------------------- |
| POST   | `/api/auth/sign-in/email` | `{ email, password }` | 200 and the session cookie, or 401 |
| POST   | `/api/auth/sign-out`      |                       | 200, and the cookie is cleared     |

Sign-in answers 429 after 10 wrong passwords for the same email in 15 minutes, on top of Better Auth's limit per client address.

`POST /sign-up` is rate limited to 10 per hour per client address (429 `RATE_LIMITED`). An email that already has an account is a field error on `email`.

## Customers

Owners, admins and dispatchers manage customers. Technicians can read them. A customer user reads only their own customer.

| Method | Path                     | Body / query                | Answers                                                                                        |
| ------ | ------------------------ | --------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/customers`             | `customerListQuerySchema`   | `paginatedCustomersSchema`. `q` searches; archived are left out unless `includeArchived=true`. |
| POST   | `/customers`             | `createCustomerInputSchema` | `201 customerSchema`                                                                           |
| GET    | `/customers/:id`         |                             | `customerSchema`                                                                               |
| PATCH  | `/customers/:id`         | `updateCustomerInputSchema` | `customerSchema`                                                                               |
| POST   | `/customers/:id/archive` |                             | `customerSchema` with `archivedAt` set                                                         |
| POST   | `/customers/:id/restore` |                             | `customerSchema` with `archivedAt` null                                                        |

## Machines

Same roles as customers. Customer users are 403 here and use `/portal/machines`.

| Method | Path                    | Body / query                | Answers                                                                                                   |
| ------ | ----------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------- |
| GET    | `/machines`             | `machineListQuerySchema`    | `paginatedMachinesSchema`. Filter by `customerId`, search with `q`, `includeArchived=true`.               |
| POST   | `/machines`             | `createMachineInputSchema`  | `201 machineSchema`. The serial number is unique per organization, ignoring case.                         |
| GET    | `/machines/:id`         |                             | `machineDetailSchema`: with its open order count                                                          |
| PATCH  | `/machines/:id`         | `updateMachineInputSchema`  | `machineSchema`. A machine with work orders cannot move to another customer.                              |
| POST   | `/machines/:id/archive` |                             | `machineSchema`                                                                                           |
| POST   | `/machines/:id/restore` |                             | `machineSchema`                                                                                           |
| GET    | `/machines/:id/history` | `machineHistoryQuerySchema` | `paginatedMachineHistorySchema`: the machine's work orders, newest first. Technicians see only their own. |

## Work orders

Owners, admins and dispatchers see and manage every order. Technicians see the orders assigned to them and move them through their part of the status machine. Customer users are 403 here and use `/portal`.

| Method | Path                           | Body / query                     | Answers                                                                                                                                            |
| ------ | ------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/work-orders`                 | `workOrderListQuerySchema`       | `paginatedWorkOrdersSchema`. Filter by `status`, `assigneeId` (or `me`), `customerId`, `q`; `sort` by `createdAt` or `number`, `-` for descending. |
| POST   | `/work-orders`                 | `createWorkOrderInputSchema`     | `201 workOrderSchema`, status `NEW`, numbered `WO-1001` and up per organization.                                                                   |
| GET    | `/work-orders/:id`             |                                  | `workOrderSchema`, with `version`                                                                                                                  |
| GET    | `/work-orders/:id/events`      |                                  | `workOrderEventsSchema`: the timeline, newest first                                                                                                |
| POST   | `/work-orders/:id/assign`      | `assignWorkOrderInputSchema`     | `workOrderSchema`. Assigns or reassigns a technician; a `NEW` order becomes `ASSIGNED`.                                                            |
| POST   | `/work-orders/:id/transitions` | `transitionWorkOrderInputSchema` | `workOrderSchema`. `action` is `start`, `waitForParts`, `resume`, `complete`, `invoice` or `cancel`.                                               |

- **Transitions** follow the status machine in `packages/shared/src/work-order-status.ts`. An action that is not allowed from the current status, or not for this role, answers 409 `INVALID_TRANSITION`.
- **`complete`** also needs every checklist item done.
- **Every write** sends `version` and adds a timeline event.

### Checklist

| Method | Path                                 | Body                             | Answers                   |
| ------ | ------------------------------------ | -------------------------------- | ------------------------- |
| GET    | `/work-orders/:id/checklist`         |                                  | `checklistSchema`         |
| POST   | `/work-orders/:id/checklist`         | `createChecklistItemInputSchema` | `201 checklistItemSchema` |
| PATCH  | `/work-orders/:id/checklist/:itemId` | `updateChecklistItemInputSchema` | `checklistItemSchema`     |
| DELETE | `/work-orders/:id/checklist/:itemId` |                                  | `204`                     |

Office roles add, rename and delete items. Ticking an item (`done` alone) is also open to the assigned technician.

### Time entries

| Method | Path                                     | Body                         | Answers               |
| ------ | ---------------------------------------- | ---------------------------- | --------------------- |
| GET    | `/work-orders/:id/time-entries`          |                              | `timeEntriesSchema`   |
| POST   | `/work-orders/:id/time-entries`          | `createTimeEntryInputSchema` | `201 timeEntrySchema` |
| DELETE | `/work-orders/:id/time-entries/:entryId` |                              | `204`                 |

Time is logged as the signed-in user, by office roles or the assigned technician: 1 minute to 24 hours per entry.

## Members and invitations

| Method | Path               | Auth                     | Body / query                  | Answers                                                                   |
| ------ | ------------------ | ------------------------ | ----------------------------- | ------------------------------------------------------------------------- |
| GET    | `/members`         | owner, admin, dispatcher | `memberListQuerySchema`       | `paginatedMembersSchema`. Filter with `role`, e.g. `technician`.          |
| PATCH  | `/members/:id`     | owner, admin             | `updateMemberInputSchema`     | `memberSchema`                                                            |
| DELETE | `/members/:id`     | owner, admin             |                               | `204`. The person is signed out and keeps their account.                  |
| GET    | `/invitations`     | owner, admin             | `invitationListQuerySchema`   | `paginatedInvitationsSchema`: pending, newest first                       |
| POST   | `/invitations`     | owner, admin             | `createInvitationInputSchema` | `201 invitationSchema`. Its `id` is the secret in the link `/invite/:id`. |
| DELETE | `/invitations/:id` | owner, admin             |                               | `204`: revoked                                                            |

- **Only owners** invite owners, change an owner's role, make someone an owner or remove an owner.
- **The last owner** cannot be demoted or removed: 409 `LAST_OWNER`.
- **A customer user keeps the customer role.** Nobody removes themselves.
- **An email that already belongs to an organization** cannot be invited (ADR-012).

The accept page uses three endpoints. The link is the secret, so the preview needs no session:

| Method | Path                   | Auth      | Body                          | Answers                                                                                   |
| ------ | ---------------------- | --------- | ----------------------------- | ----------------------------------------------------------------------------------------- |
| GET    | `/invites/:id`         | none      |                               | `invitationPreviewSchema`: organization, role, email and status (`pending`, `expired`, …) |
| POST   | `/invites/:id/accept`  | signed in |                               | `meResponseSchema` in the new organization. The session's email must match.               |
| POST   | `/invites/:id/sign-up` | none      | `invitationSignUpInputSchema` | `201 meResponseSchema` and the session cookie: a new account that joins at once.          |

An invitation that has expired, was used or was revoked answers 410 `INVITATION_UNAVAILABLE`. The sign-up is rate limited like `/sign-up`.

## Customer portal

For customer users only (403 for every other role). Everything is limited to the customer the user belongs to, and the shapes leave out internal fields: no assignee, internal statuses folded into what a customer needs (`portalStatusSchema`).

| Method | Path                 | Body / query                      | Answers                                                                                               |
| ------ | -------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| GET    | `/portal/machines`   | `portalMachineListQuerySchema`    | `paginatedPortalMachinesSchema`, with the last service and open orders per machine                    |
| GET    | `/portal/orders`     | `portalOrderListQuerySchema`      | `paginatedPortalOrdersSchema`                                                                         |
| GET    | `/portal/orders/:id` |                                   | `portalOrderSchema`                                                                                   |
| POST   | `/portal/orders`     | `createServiceRequestInputSchema` | `201 portalOrderSchema`: a service request, which the office sees as a `NEW` order from the customer. |

## Demo

| Method | Path           | Auth            | Body                    | Answers                                                                                          |
| ------ | -------------- | --------------- | ----------------------- | ------------------------------------------------------------------------------------------------ |
| POST   | `/demo`        | none            |                         | `meResponseSchema` and the session cookie: a new demo organization, signed in as its dispatcher. |
| POST   | `/demo/switch` | signed in, demo | `demoSwitchInputSchema` | `meResponseSchema` as the demo's `dispatcher`, `technician` or `customer`. 404 outside a demo.   |

Each visitor gets their own organization with sample data. Demos older than 24 hours, and the oldest beyond 100, are deleted the next time one starts. `POST /demo` is rate limited to 5 per 10 minutes per client address.
