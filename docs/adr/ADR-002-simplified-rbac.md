# ADR-002: Simplified RBAC (2 Roles, No Permission Tables)

## Status
Accepted

## Context
The project rules mandate a 5-table permission-based RBAC system (users, roles, permissions, role_permissions, user_roles) with permission-naming conventions, `requirePermission()` middleware, and row-level filtering via `scopedWhere()`.

Infoswap has exactly **2 roles** with clearly distinct access patterns:

- **user:** Can create, read, update, and delete their own content (texts, files, swap links). Cannot see other users' data.
- **admin:** Can access all data for moderation and system management purposes.

There are no teams, no organizational hierarchies, no granular permissions (e.g., "can export but not delete"), and no foreseeable need for additional roles. Building 5 tables, a permission seed script, and a `requirePermission()` middleware for a binary user/admin distinction would be significant over-engineering.

**This ADR explicitly deviates from the project rules.**

## Decision
Use a **`role` enum field directly on the User table** instead of the 5-table RBAC system.

```
users
  id, email, name, role ("user" | "admin"), ...
```

Access control implementation:

- **Admin routes:** Middleware checks `user.role === "admin"`. Admin-only endpoints (user management, system stats, moderation) are protected by this middleware.
- **User data scoping:** All queries for user-owned resources include `WHERE userId = currentUser.id`. This is the implicit "own" scope — no `scopedWhere()` helper needed because every data-bearing table has a `userId` foreign key.
- **Default deny:** All API routes require authentication. Unauthenticated requests receive 401. Non-admin users accessing admin routes receive 403.

This deviates from the rule "never check roles in code" (`if (user.role === 'admin')` is explicitly used) because the alternative (permission tables for 2 permissions) adds complexity without value.

## Consequences
- **Simplicity:** No migration for permission tables, no seed scripts, no permission-naming conventions to maintain. Authorization logic is straightforward and auditable.
- **Migration trigger:** If a third role is introduced (e.g., "moderator" with partial admin access), or if granular permissions are needed (e.g., "can view reports but not delete users"), this decision must be revisited and migrated to the 5-table RBAC system from `authorization.md`.
- **Testing:** Authorization tests still follow the 3-test pattern: no-auth (401), wrong-role (403), correct-role (200). Row-level filtering tests verify users only see their own data.
- **YAGNI principle applied:** The 5-table system is the correct choice for apps with 3+ roles or granular permissions. For Infoswap's 2-role model, it is unnecessary overhead.
