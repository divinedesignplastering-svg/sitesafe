# SiteGuard OHS Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Email Verification**: Every write requires an authenticated user with `request.auth.token.email_verified == true`.
2. **PII Isolation**: `/users/{userId}` contains user email and department; only the profile owner (`request.auth.uid == userId`) or the verified bootstrapped HR admin (`divinedesignplastering@gmail.com` with `email_verified == true`) can read it.
3. **No Self-Escalation**: Non-admin users cannot set `role: "hr_auditor"` on `/users/{userId}` creation or modify `role` on update.
4. **Master Gate Relational Sync**: Every subcollection document under `/workspaces/{workspaceId}/...` requires the parent workspace to exist and verifies the caller is the workspace owner, a current member in `/workspaces/{workspaceId}/members/{uid}`, or the verified bootstrapped HR admin.
5. **Immutable Audit Logs**: `/workspaces/{workspaceId}/auditLogs/{logId}` is strictly append-only (`allow update, delete: if false`). `actorUid` must equal `request.auth.uid` and `createdAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, string `.size()` ceilings, regex ID validation `^[a-zA-Z0-9_\-]+$`, bounded `authorizedUids` list (`1..10` strings), and server timestamps (`request.time`).
7. **Secure List Queries**: No `allow list` uses `get()` or `exists()`. Every `allow list` validates `resource.data` directly against `request.auth.uid`.
8. **Terminal State Protection**: Once an `OhsRecord` has `hrAuditStatus == 'Verified'`, non-HR-auditor contributors cannot alter its `hrAuditStatus` or overwrite HR review fields.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Reading `/workspaces/ws-1/records/inc-1` with `auth == null`.
2. **Unverified Email Admin Spoof**: Calling with `email: "divinedesignplastering@gmail.com"` and `email_verified: false`.
3. **Self-Role Escalation on User Create**: Non-admin creating `/users/uid-2` with `role: "hr_auditor"`.
4. **Role Escalation on User Update**: User updating their own `/users/uid-2` to change `role` from `"supervisor"` to `"hr_auditor"`.
5. **Cross-User PII Read**: User `uid-2` reading `/users/uid-1`.
6. **Shadow Field Injection**: Creating an `OhsRecord` with an extra ghost field `isAdminBypass: true`.
7. **ID Poisoning**: Creating a record with a 200-character or special-character document ID `bad/../../id!`.
8. **Client Timestamp Forgery**: Creating an `OhsRecord` with a backdated client timestamp instead of `request.time`.
9. **Owner Hijacking on Update**: Updating a workspace or record to change `ownerId` or `workspaceOwnerId` to another UID.
10. **Array Exhaustion**: Writing `authorizedUids` with 15 UIDs (exceeds strict max bound of 10).
11. **Audit Log Tampering**: Updating or deleting an entry in `/workspaces/ws-1/auditLogs/log-1`.
12. **Blanket List Scraping**: Listing `/workspaces/ws-1/records` without belonging to `workspaceOwnerId` or `authorizedUids`.
