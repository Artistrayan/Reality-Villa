# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Privilege Escalation (RBAC Hierarchy) | `core/src/rbac/access-control.ts` | 127 | `admin` role held `identity:role:assign` and could promote accounts to `super_admin` or alter `super_admin` users. | High | Fixed | Added `assertRoleAssignmentAllowed` enforcing rank ordering so only `super_admin` can assign or modify peer/higher roles. |
| Audit Scope & Bus Exposure | `core/src/api/v1-router.ts` | 485 | `GET /api/v1/core/audit` executed an unfiltered list query (blocked by rules for non-admins) and returned global `recentBusDispatches` to any signed-in user. | Medium | Fixed | Scoped non-admin queries via `queryByField('audit_events', 'actorUid', actor.uid)` and restricted `recentBusDispatches` to `AUDIT_READ_ALL` roles. |
| Audit Role Spoofing in Rules | `firestore.rules` | 280 | `audit_events` create rule verified `actorUid` but allowed non-admins to supply an arbitrary `actorRole` string. | Medium | Fixed | Enforced `incoming().actorRole == get(.../users_public/$(request.auth.uid)).data.role` for non-admin writes. |
| Missing Rate Limiting & Security Headers | `core/src/middleware/security.ts` | 1 | `/api/v1/core/*` lacked request rate limiting, strict CORS allowlisting, and defensive HTTP headers. | High | Fixed | Added sliding-window `createRateLimiter` (429), strict `createCorsMiddleware` (403 on disallowed origin), and `securityHeadersMiddleware`. |
| Suspended User Access on `/identity/me` | `core/src/api/v1-router.ts` | 123 | `requireAuth` and `GET /identity/me` did not block `suspended` accounts before returning profile data. | Medium | Fixed | Enforced `actor.status === AccountStatus.ACTIVE` in `requireAuth` and added `requirePermission(IDENTITY_SELF_READ)`. |
| DNS-Rebinding SSRF & Env Bootstrap | `core/src/registry/service-registry.ts` | 88 | URL validation checked literal IPs only without resolving hostnames, and bootstrap admin email lacked env override. | Medium | Fixed | Added `dns.lookup` verification via `assertSafeServiceUrlAndResolve` and moved bootstrap admin email to `CORE_BOOTSTRAP_ADMIN_EMAIL` (dev-only fallback). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firebase Token Claims | `core/src/identity/firebase-verifier.ts` | Validates signature via `firebase-admin/auth` `verifyIdToken` plus explicit `aud`, `iss`, `uid`, and `email_verified` assertions. |
| PII Isolation | `firestore.rules` | Emails live exclusively in `users_private/{userId}` with `get`/`list` restricted to document owner or verified admin. |
| Database Fault Resilience | `core/src/storage/firestore-rest.ts` | All Firestore REST calls enforce `AbortController` 10s timeouts and return sanitized `503` errors without leaking internal details. |

## PoC Verification

### Vertical Role Escalation by Admin Account
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Hierarchy Check on Role Assignment |
| Impact | High |
| Affected File | `core/src/rbac/access-control.ts:127` |
| Test Scenario | Authenticated `admin` sends `PATCH /api/v1/core/identity/users/target_1/role` with `{ "role": "super_admin", "status": "active" }`. |

#### How It Was Fixed
Added `assertRoleAssignmentAllowed(actorRole, targetCurrentRole, nextRole)` inside `AccessControlService` and invoked it in `IdentityService.assignRoleAndStatus` before committing the atomic batch update.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PATCH /api/v1/core/identity/users/target_1/role` passes `requireAuth` and `requirePermission(IDENTITY_ROLE_ASSIGN)` | Enters `IdentityService.assignRoleAndStatus` |
| 2 | `this.rbac.assertRoleAssignmentAllowed('admin', existing.role, 'super_admin')` checks `ROLE_RANK` | `ROLE_RANK['super_admin'] (6) >= ROLE_RANK['admin'] (5)` |
| 3 | Throws `PlatformError(CORE_FORBIDDEN, 403)` before any database commit | **Blocked Safely (HTTP 403)** |

#### Conclusion
**Fix Verified** - An `admin` account can no longer escalate another user to `super_admin` or modify existing `super_admin` accounts.

### DNS-Rebinding & Internal Metadata SSRF
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery via Service Registration / Probe |
| Impact | Medium |
| Affected File | `core/src/registry/service-registry.ts:88` |
| Test Scenario | Admin registers or probes `http://169.254.169.254/latest/meta-data/` or a hostname resolving to `127.0.0.1`. |

#### How It Was Fixed
`assertSafeServiceUrlAndResolve` validates scheme, strips credentials, blocks reserved hostnames/IPv4/IPv6 ranges (including CGNAT `100.64.0.0/10`), resolves DNS A/AAAA records via `dns.lookup(..., { all: true })`, and verifies every resolved address is public; probes also disable HTTP redirects (`redirect: 'error'`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload arrives at `POST /api/v1/core/services` or `POST /services/:id/probe` | Enters `ServiceRegistryService` |
| 2 | `assertSafeServiceUrlAndResolve` validates hostname and resolved IP addresses | Detects `169.254.169.254` or `127.0.0.1` via `isBlockedIpAddress` |
| 3 | Throws `PlatformError(CORE_VALIDATION_FAILED, 400)` prior to `fetch` | **Blocked Safely (HTTP 400)** |

#### Conclusion
**Fix Verified** - Outbound service probes cannot reach loopback, private networks, or cloud metadata endpoints.
