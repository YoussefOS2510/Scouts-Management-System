# SMSR Analytics Upgrade Plan (Per-Team & Executive Overview)

## 1. Overview & Goals
Upgrade both **Per-Team Analytics** (`TeamAttendanceAnalytics.tsx`) and **Overall Executive Analytics** (`/admin/analytics`) to be:
- **Arabic-first (RTL):** Clean Arabic terminology, readable KPI summaries, and clear visual hierarchy in both light and dark mode.
- **Actionable:** Surface concrete follow-up actions (dropout risk, late patterns, inactive units, pending approvals, missing member data, and one-click WhatsApp/Call actions) instead of static numbers.
- **Visually Rich & Lightweight:** Build crisp, responsive custom **SVG charts** (area trend lines, donut/ring gauges, stacked bars, and attendance heatmaps) with Tailwind CSS—avoiding heavy external charting libraries.
- **Scope-Aware:** Respect RBAC/ABAC scopes so `system_admin` and `general_leader` see the full organization while `sector_leader` and `general_group_leader` can view executive rollups scoped strictly to their sector or age stage.

---

## 2. Current Baseline & Identified Gaps

| Area | Current File | Current State | Key Gaps |
|---|---|---|---|
| **API** | `frontend/src/app/api/analytics/route.ts` | Returns basic `executive` and `team` summaries | No time-range/event-type filters, no period-over-period deltas, no weekly trend series, no Handicrafts metrics, no consecutive-absence / streak / heatmap matrix |
| **Team Analytics** | `frontend/src/components/TeamAttendanceAnalytics.tsx` | KPI cards, patrol list, scout table | No visual trend chart, no session composition stacked bar, no scout × session heatmap, no punctuality (`متأخر`) score, no direct parent contact buttons |
| **Executive Analytics** | `frontend/src/app/admin/analytics/page.tsx` | 4 KPI cards, unit bars, Inventory category utilization | No trend arrows/deltas, no Sector/Stage comparison, no "Needs Attention" feed, no Handicrafts panel, no click-to-drill-down from unit rows |

---

## 3. Implementation Plan & Steps

### Phase 1 — Analytics API & Data Layer Upgrade (`frontend/src/app/api/analytics/route.ts`)

1. **Add Query Parameters:**
   - `range`: `'4w' | 'month' | 'quarter' | 'all'` (default `'all'` or `'quarter'`).
   - `eventType`: `'all' | 'meeting' | 'camp' | 'trip' | 'service'`.
   - `actorUserId` (optional header/query) to enforce scope containment for `sector_leader` and `general_group_leader`.
2. **Upgrade `type=executive` Response:**
   - **KPI Deltas:** Compare current period vs. previous equivalent period (`attendanceDelta`, `sessionsDelta`).
   - **Weekly Trend Series (`weeklyTrend`):** Last 8–12 weeks with overall rate, Boys rate, and Girls rate.
   - **Sector & Age-Stage Rollups (`sectorStats`, `stageStats`):**
     - Sectors: `بنين`, `بنات`, `جوالة`.
     - Stages: `أشبال / زهرات`, `كشافة / مرشدات`, `متقدم / رائدات`, `جوالة`.
   - **Roster Completeness (`rosterHealth`):** Total `has_missing_data` count & completion % per unit and overall.
   - **Handicrafts Utilization (`handicraftsUtilization` & `handicraftsHealth`):** Mirror Inventory metrics using `handicraft_items`, `handicraft_categories`, and `handicraft_bookings`.
   - **Actionable Alerts (`alerts`):**
     - Teams with no attendance session in the last `7+` days.
     - Count of scouts with `>= 2` consecutive absences per unit.
     - Pending Inventory & Handicrafts booking requests awaiting approval.
3. **Upgrade `type=team` Response:**
   - **Session Composition:** Return exact `present`, `late`, `excused`, `absent`, and `total` per session in `sessionsHistory`.
   - **Scout × Last-8-Sessions Matrix (`heatmap`):** Array of last 8 session statuses per scout (`present | late | excused | absent | null`) for instant visual pattern scanning.
   - **Punctuality & Streaks:** Compute `onTimeRate`, `lateCount`, `currentStreak`, and `recentDelta` (last 4 sessions vs. prior 4 sessions) per scout.
   - **Patrol Combined Score:** Attendance % + On-Time % + Unexcused penalty for patrol ranking.
   - **Follow-Up Contact Info:** Include `father_phone`, `mother_phone`, and `member_phone` on `needsFollowUp` items so leaders can call/WhatsApp directly.

---

### Phase 2 — Per-Team Analytics Upgrade (`frontend/src/components/TeamAttendanceAnalytics.tsx`)

1. **Filter Command Bar:**
   - Add time-range pills (`آخر ٤ أسابيع` | `هذا الشهر` | `الموسم كامل`) and event-type dropdown (`كل الأنشطة` | `اجتماع أسبوعي` | `مخيم` | `رحلة` | `يوم روحي`).
2. **Visual Charts Section (Lightweight SVG):**
   - **Attendance Trend Area Chart:** Plot attendance % across the last 8–12 sessions with a dashed **80% target line** and hover tooltips showing `حاضر / متأخر / بعذر / غياب`.
   - **Session Composition Stacked Bars:** Show proportional color segments (emerald = حاضر, amber = متأخر, sky = بعذر, rose = بدون عذر) for recent sessions.
3. **Patrol Leaderboard & Punctuality (`متأخر`) Card:**
   - Rank patrols/sixes with progress bars, on-time %, and a top-patrol badge.
4. **Scout × Session Heatmap Matrix:**
   - Add a compact dot-matrix column in the scouts view (or dedicated mini-matrix tab) showing the last 8 sessions as colored dots (`●` present, `◐` late, `○` excused, `✕` absent).
5. **Actionable Follow-Up & Data Completeness:**
   - On **"يحتاج متابعة"** scout cards (`< 75%` or `>= 2` consecutive absences), add direct **اتصال (`tel:`)** and **واتساب (`https://wa.me/...`)** action buttons.
   - Add a **اكتمال بيانات الفريق** banner/card showing scouts missing patrol assignment, parent phone, or `أب الاعتراف`.
6. **Team Summary Export:**
   - Add an **تصدير تقرير الفريق (Excel)** button using the already-installed `xlsx` package.

---

### Phase 3 — Overall Executive Analytics Upgrade (`frontend/src/app/admin/analytics/page.tsx`)

1. **Executive KPI Strip with SVG Rings & Deltas:**
   - Upgrade the 4 top KPI cards (`متوسط الحضور`, `إجمالي الفوج`, `جاهزية العهدة والأشغال`, `اكتمال البيانات ونشاط الفرق`) with SVG circular progress rings and period-over-period delta badges (`▲ +4.2%` / `▼ -1.8%`).
2. **Organization-Wide Weekly Trend Chart:**
   - Add a responsive SVG line/area chart over the last 8–12 weeks with a toggle to overlay **بنين vs. بنات**.
3. **Sector & Age-Stage Comparison Cards:**
   - Side-by-side comparison cards for **قطاع البنين / قطاع البنات / الجوالة** and the 4 age stages.
4. **"يحتاج انتباه" (Needs Attention) Feed:**
   - Unified alerts card highlighting inactive teams (`> 7` days without attendance), consecutive-absence hotspots, pending Inventory/Handicrafts approvals, and incomplete scout profiles.
5. **Interactive Unit Performance Table (Click-to-Drill-Down):**
   - Make every unit row clickable to switch directly to `TeamAttendanceAnalytics` for that specific `unitId`.
   - Include columns for `الفريق | العدد | الحضور % | التأخير % | آخر جلسة | اكتمال البيانات`.
6. **Combined Inventory & Handicrafts Utilization:**
   - Display both **العهدة (Inventory)** and **الأشغال اليدوية (Handicrafts)** category utilization side-by-side.
7. **Scope-Aware Executive Access:**
   - Allow `sector_leader` and `general_group_leader` (who hold `admin.analytics`) to see the Executive tab filtered strictly to their assigned sector/stage.

---

### Phase 4 — Verification & Rollout Checklist

- [ ] **TypeScript Check:** Run `npx tsc --noEmit -p frontend/tsconfig.json` — must exit `0` with zero errors.
- [ ] **API & RBAC Verification:** Test `/api/analytics?type=executive` and `/api/analytics?type=team&unitId=...` across:
  - `system_admin` / `general_leader` (full org data)
  - `sector_leader` (boys-only or girls-only scoped data)
  - `group_leader` (single-team data only)
- [ ] **UI & RTL Check:** Verify all SVG charts, tooltips, heatmap dots, and tables render cleanly in Arabic (`rtl`), desktop + mobile viewports, and light + dark mode.
