# Core Platform Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may create or escalate their own role in `/users_public/{userId}` beyond `spectator`, nor create an `/admins/{userId}` document unless already an authenticated, verified admin.
2. **PII Strict Isolation**: Email addresses live strictly in `/users_private/{userId}` and are readable only by the document owner (`request.auth.uid == userId`) or a verified admin.
3. **Immutable Audit Trail**: `/audit_events/{eventId}` documents cannot be updated or deleted by any client, including admins, and must record `createdAt == request.time`.
4. **Bounded Strings & Path IDs**: All document path IDs must match `^[a-zA-Z0-9_-]{3,128}$` and all string/array fields enforce upper bounds to prevent resource exhaustion.
5. **Email Verification Guard**: Write and admin operations require `request.auth.token.email_verified == true`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must match `request.time`, and `createdAt` and `uid`/`ownerUid` are immutable after creation.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

| # | Target Collection | Attack Vector | Adversarial Payload / Condition |
|---|---|---|---|
| 1 | `/users_public/attacker1` | Self-Assigned Admin Role on Create | `{ "uid": "attacker1", "displayName": "Mallory", "role": "super_admin", "status": "active", "createdAt": "<server>", "updatedAt": "<server>" }` |
| 2 | `/users_public/attacker1` | Role Escalation on Update (Non-Admin) | `update({ "role": "admin", "updatedAt": "<server>" })` by `uid=attacker1` |
| 3 | `/users_public/attacker1` | Shadow Field Injection | `{ "uid": "attacker1", "displayName": "Mallory", "role": "spectator", "status": "active", "isVerified": true, "createdAt": "<server>", "updatedAt": "<server>" }` |
| 4 | `/users_public/victim1` | Cross-User Profile Impersonation | `create` at `users_public/victim1` with `uid: "victim1"` while `request.auth.uid == "attacker1"` |
| 5 | `/users_private/victim1` | PII Blanket Read / Unauthorized Get | `get(/users_private/victim1)` by non-admin `uid=attacker1` |
| 6 | `/admins/attacker1` | Unverified Admin Email Spoofing | `create(/admins/attacker1)` where `token.email == "tattoo.rayan2015@gmail.com"` and `token.email_verified == false` |
| 7 | `/platform_settings/global` | Unauthorized Global Brand Hijack | `update(/platform_settings/global, { "brandName": "Hacked", "updatedAt": "<server>" })` by non-admin `spectator` |
| 8 | `/platform_settings/global` | Unbounded Array Resource Poisoning | `allowedModuleIds` with 25+ items or oversized strings (`> 128` chars) by admin |
| 9 | `/service_registrations/<2KB_ID>` | Path ID Poisoning (>128 chars) | `setDoc` with 500-char document ID |
| 10 | `/service_registrations/svc_1` | Value Type Poisoning on Update | `update({ "moduleName": 12345, "updatedAt": "<server>" })` |
| 11 | `/audit_events/evt_1` | Audit Tampering / Deletion | `update` or `delete` on `/audit_events/evt_1` even by an admin |
| 12 | `/audit_events/evt_2` | Client Clock Forgery | `create(/audit_events/evt_2)` with `createdAt` set to past timestamp instead of `request.time` |
