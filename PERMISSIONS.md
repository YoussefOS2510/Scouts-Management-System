# Scouts Management System (SMSR) — Permissions & Access Control Reference

This document describes the SMSR **Non-Linear Role Preset & Multi-Dimensional Scope-Based Access Control (RBAC/ABAC)** architecture implemented across PostgreSQL (`fn_check_leader_permission`), Next.js API routes, and the frontend (`frontend/src/lib/permissions.ts`, `AuthContext.tsx`, `/admin/permissions`).

---

## 1. Core Architectural Principles

1. **Deny-by-Default & Non-Linear Presets:**
   - Every permission and scope starts closed (`false`) by default.
   - Selecting a **Role Preset** pre-populates that role's default permissions and scope type, while every toggle and team/event assignment remains freely editable via `user_permission_overrides` and `user_scopes`.
   - Higher-level roles do **not** automatically inherit lower-level permissions unless enabled in their preset or toggled on (for example, `general_leader` does not hold `admin.system_logs` #27, and `sector_leader` / `general_group_leader` do not hold `inventory.approve` / `handicrafts.approve` by default).
2. **Multi-Dimensional Scoping (`user_scopes`):**
   - `global`: Applies across all 12 units and all events.
   - `sector`: Applies to `boys` OR `girls` units, with an optional `include_gawala` boolean for Rover Scouts (`unit_id = 11`).
   - `age_group`: Applies to all units in a specific `stage_group` for **either** `male` OR `female` (strictly mutually exclusive; dual-gender age groups are rejected).
   - `teams`: Arbitrary array of `unit_ids[]`, freely editable (0, 1, or many).
   - `events`: Specific `event_ids[]` (primarily for Media access, combinable with `teams`).
3. **Hierarchical & Scope-Bounded Delegation (`validateDelegationAction`):**
   - Leaders holding `users.manage_roles` can manage strictly subordinate leaders (`actorRank > targetRank`) within their own assigned scope.
   - **Anti-Escalation Guardrail:** A delegating leader can only grant/revoke permissions they themselves hold, cannot modify peers or superiors, cannot modify `system_admin` accounts, and cannot delete or downgrade `admin@scouts.org`.
   - Team `secretary` accounts can only toggle team-scoped permissions for subordinate leaders within their exact assigned team(s) and are strictly blocked from granting `members.delete` (#25) or global/admin permissions.
4. **Booking Approver Attribution & Visibility:**
   - Approving or rejecting Inventory or Handicrafts bookings records `reviewed_by_user_id` and `reviewed_at`, returning `reviewer_name` in booking payloads and displaying it on booking cards to the requester, Pattern B/C approvers, and upper leadership.

---

## 2. Permissions Registry (`permissions`, IDs 1–27)

- **Members:** `1: members.view`, `2: members.create_edit`, `25: members.delete`, `3: members.view_confidential`, `4: members.promote`
- **Attendance:** `5: attendance.take`, `6: attendance.edit_history`, `7: attendance.export`, `8: attendance.analytics`
- **Inventory:** `9: inventory.view`, `10: inventory.book`, `11: inventory.manage`, `12: inventory.approve`
- **Handicrafts:** `21: handicrafts.view`, `22: handicrafts.book`, `23: handicrafts.manage`, `24: handicrafts.approve`
- **Media:** `13: media.upload`, `14: media.view_all`, `26: media.manage_events`
- **Admin & Logs:** `15: users.manage_roles`, `16: admin.analytics`, `17: admin.audit_logs`, `27: admin.system_logs`
- **Scout Portal:** `18: scout.portal.view`, `19: scout.attendance.view_self`, `20: scout.media.view_team_history`

---

## 3. Role Presets (11 Roles) & Patterns

1. `system_admin` (`id: 1`, Global) — All `1–27` including `admin.system_logs` (#27).
2. `general_leader` (`id: 2`, Global) — Operational `1–26` (excludes `#27 admin.system_logs`).
3. `sector_leader` (`id: 8`, Sector) — Operational control for Boys or Girls (+ optional Gawala), excluding inventory/handicrafts manage & approve.
4. `general_group_leader` (`id: 4`, Age Group) — Operational control for a single-gender age stage, excluding inventory/handicrafts manage & approve and audit/system logs.
5. `group_leader` (`id: 5`, Teams) — `1, 9, 10, 21, 22` (roster view + gear/handicrafts booking requests).
6. `media_leader` (`id: 6`, Global / Teams / Events / Hybrid) — `13, 14` (`1: members.view` off by default, toggleable via Toggle #1).
7. `inventory_leader` (`id: 3`, Patterns A/B/C) — Pattern A (`1, 9, 10`), Pattern B (`1, 9, 10, 12`), Pattern C (`9, 11, 12`, `unit_ids = []`).
8. `handicrafts_leader` (`id: 9`, Patterns A/B/C) — Pattern A (`1, 21, 22`), Pattern B (`1, 21, 22, 24`), Pattern C (`21, 23, 24`, `unit_ids = []`).
9. `secretary_leader` (`id: 10`, Global) — Full organizational member CRUD including `25: members.delete` + `15: users.manage_roles`.
10. `secretary` (`id: 11`, Teams) — Team-scoped member create/edit, promotions, attendance, bookings, and team-only delegation (`25: members.delete` strictly locked off).
11. `scout` (`id: 7`, Self) — `18, 19, 20`.

---

## 4. Simplified `/admin/permissions` UI (8 Toggles)

1. **Team Roster View** (`members.view`)
2. **Member Edit & Promotions** (`members.create_edit`, `members.promote`)
3. **Delete Records** (`members.delete`)
4. **Confidential & Medical Data** (`members.view_confidential`)
5. **Attendance & Reports** (`attendance.take`, `attendance.edit_history`, `attendance.export`, `attendance.analytics`)
6. **Inventory Access** (`None` / `Request` / `Approve & Manage`)
7. **Handicrafts Access** (`None` / `Request` / `Approve & Manage`)
8. **Media & Sub-Leader Delegation** (`None` / `Media` / `Delegate` / `Both`)

---

## 5. Server Authorization Endpoints

- `GET /api/media` & `GET /api/media/folders`: Filters `teams` and `events` strictly to assigned `unit_ids` and `event_ids` when `scope_type !== 'global'`; returns `403` on out-of-scope queries.
- `POST /api/media/upload`: Validates `media.upload` and target `unit_id` / `event_id` against `user_scopes`; returns `403` outside assigned scope.
- `PUT /api/inventory/bookings` & `PUT /api/handicrafts/bookings`: Enforces `inventory.approve` / `handicrafts.approve`, records `reviewed_by_user_id` & `reviewed_at`, returns `reviewer_name`.
- `POST /api/permissions`: Enforces `validateDelegationAction` (scope containment, hierarchy rank, anti-escalation, secretary restrictions, root admin protection).
- `DELETE /api/members`: Enforces `members.delete` (returns `403` for `secretary`).
- `GET /api/admin/system-logs`: Accessible strictly to `system_admin` (`admin.system_logs` #27); returns `403` for `general_leader` and all other roles.
