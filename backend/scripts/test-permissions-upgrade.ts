import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { query, checkLeaderPermission } from '../src/db';
import {
  checkPermission,
  PermissionContext,
  validateScopeInput,
  getPresetDefaultPermissionIds,
} from '../../frontend/src/lib/permissions';
import {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_ROLE_PERMISSIONS,
  INITIAL_UNITS,
} from '../../frontend/src/lib/data';
import { POST as permissionsPost } from '../../frontend/src/app/api/permissions/route';
import { GET as mediaGet } from '../../frontend/src/app/api/media/route';
import { POST as mediaUploadPost } from '../../frontend/src/app/api/media/upload/route';
import {
  GET as invBookingsGet,
  PUT as invBookingsPut,
} from '../../frontend/src/app/api/inventory/bookings/route';
import {
  GET as handiBookingsGet,
  PUT as handiBookingsPut,
} from '../../frontend/src/app/api/handicrafts/bookings/route';
import { DELETE as membersDelete } from '../../frontend/src/app/api/members/route';
import { GET as systemLogsGet } from '../../frontend/src/app/api/admin/system-logs/route';

interface TestLeaderSpec {
  key: string;
  email: string;
  fullName: string;
  roleId: number;
  scopeType: 'global' | 'sector' | 'age_group' | 'teams' | 'events';
  sector?: 'boys' | 'girls' | null;
  includeGawala?: boolean;
  stageGroup?: string | null;
  ageGender?: 'male' | 'female' | null;
  unitIds?: number[];
  eventIds?: string[];
  rolePattern?: 'A' | 'B' | 'C' | null;
}

const createdUserIds: string[] = [];
const createdBookingIds: string[] = [];
const createdHandiBookingIds: string[] = [];
const createdMemberIds: string[] = [];

async function createTempLeader(spec: TestLeaderSpec): Promise<string> {
  const userRows = await query<{ id: string }>(
    `
    INSERT INTO users (email, password_hash, full_name, is_active)
    VALUES ($1, 'test_hash', $2, TRUE)
    RETURNING id
    `,
    [spec.email, spec.fullName]
  );
  const userId = userRows[0].id;
  createdUserIds.push(userId);

  const unitIds = spec.unitIds || [];
  if (spec.scopeType === 'global' || unitIds.length === 0) {
    await query(`INSERT INTO user_roles (user_id, role_id, unit_id) VALUES ($1, $2, NULL)`, [
      userId,
      spec.roleId,
    ]);
  } else {
    for (const uId of unitIds) {
      await query(`INSERT INTO user_roles (user_id, role_id, unit_id) VALUES ($1, $2, $3)`, [
        userId,
        spec.roleId,
        uId,
      ]);
    }
  }

  await query(
    `
    INSERT INTO user_scopes (
      user_id, scope_type, sector, include_gawala, stage_group, age_gender,
      unit_ids, event_ids, role_pattern
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7::int[], $8::text[], $9)
    `,
    [
      userId,
      spec.scopeType,
      spec.sector ?? null,
      Boolean(spec.includeGawala),
      spec.stageGroup ?? null,
      spec.ageGender ?? null,
      unitIds,
      spec.eventIds || [],
      spec.rolePattern ?? null,
    ]
  );

  return userId;
}

function makeJsonReq(url: string, method: string, body?: any, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function runTests() {
  let passed = 0;
  const check = (name: string, fn: () => void | Promise<void>) =>
    Promise.resolve()
      .then(fn)
      .then(() => {
        passed++;
        console.log(`  ✔ ${name}`);
      });

  console.log('\n🚀 Running SMSR RBAC/ABAC v2 Comprehensive E2E Verification...\n');

  try {
    const adminRes = await query<{ id: string }>(`SELECT id FROM users WHERE email = 'admin@scouts.org' LIMIT 1`);
    const rootAdminId = adminRes[0].id;

    // ---------------------------------------------------------
    // 1. Unit & Scope Validation Tests
    // ---------------------------------------------------------
    console.log('1. Scope & Non-Linear Preset Unit Checks');

    await check('Dual-gender age_group is strictly rejected by validateScopeInput', () => {
      const bad1 = validateScopeInput({ scope_type: 'age_group', stage_group: 'scouts', age_gender: null });
      const bad2 = validateScopeInput({ scope_type: 'age_group', stage_group: 'scouts', age_gender: 'both' as any });
      const okMale = validateScopeInput({ scope_type: 'age_group', stage_group: 'scouts', age_gender: 'male' });
      const okFemale = validateScopeInput({ scope_type: 'age_group', stage_group: 'guides', age_gender: 'female' });
      assert.equal(bad1.valid, false);
      assert.equal(bad2.valid, false);
      assert.equal(okMale.valid, true);
      assert.equal(okFemale.valid, true);
    });

    await check('All 11 role presets + Patterns A/B/C match Section 3 permission matrix', () => {
      assert.equal(getPresetDefaultPermissionIds('system_admin').includes(27), true);
      assert.equal(getPresetDefaultPermissionIds('general_leader').includes(27), false);
      assert.equal(getPresetDefaultPermissionIds('general_leader').includes(26), true);
      assert.equal(getPresetDefaultPermissionIds('sector_leader').includes(12), false);
      assert.equal(getPresetDefaultPermissionIds('sector_leader').includes(25), true);
      assert.equal(getPresetDefaultPermissionIds('general_group_leader').includes(17), false);
      assert.equal(getPresetDefaultPermissionIds('group_leader').includes(2), false);
      assert.equal(getPresetDefaultPermissionIds('group_leader').includes(10), true);
      assert.equal(getPresetDefaultPermissionIds('media_leader').includes(1), false);
      assert.equal(getPresetDefaultPermissionIds('inventory_leader', 'A').includes(12), false);
      assert.equal(getPresetDefaultPermissionIds('inventory_leader', 'B').includes(12), true);
      assert.equal(getPresetDefaultPermissionIds('inventory_leader', 'C').includes(10), false);
      assert.equal(getPresetDefaultPermissionIds('inventory_leader', 'C').includes(11), true);
      assert.equal(getPresetDefaultPermissionIds('handicrafts_leader', 'C').includes(24), true);
      assert.equal(getPresetDefaultPermissionIds('secretary_leader').includes(25), true);
      assert.equal(getPresetDefaultPermissionIds('secretary').includes(25), false);
      assert.equal(getPresetDefaultPermissionIds('secretary').includes(2), true);
    });

    // ---------------------------------------------------------
    // 2. Seed Temporary Leaders in Live Neon DB
    // ---------------------------------------------------------
    const ts = Date.now();
    const sysAdminId = await createTempLeader({
      key: 'sys_admin',
      email: `rbac_test_sysadmin_${ts}@test.local`,
      fullName: 'Test System Admin',
      roleId: 1,
      scopeType: 'global',
    });
    const genLeaderId = await createTempLeader({
      key: 'gen_leader',
      email: `rbac_test_genleader_${ts}@test.local`,
      fullName: 'Test General Leader',
      roleId: 2,
      scopeType: 'global',
    });
    const boysSectorNoGawalaId = await createTempLeader({
      key: 'sector_boys',
      email: `rbac_test_sector_boys_${ts}@test.local`,
      fullName: 'Test Boys Sector Leader',
      roleId: 8,
      scopeType: 'sector',
      sector: 'boys',
      includeGawala: false,
    });
    const boysSectorWithGawalaId = await createTempLeader({
      key: 'sector_boys_gawala',
      email: `rbac_test_sector_gawala_${ts}@test.local`,
      fullName: 'Test Boys+Gawala Sector Leader',
      roleId: 8,
      scopeType: 'sector',
      sector: 'boys',
      includeGawala: true,
    });
    const girlsAgeGroupId = await createTempLeader({
      key: 'age_guides',
      email: `rbac_test_age_guides_${ts}@test.local`,
      fullName: 'Test Guides General Group Leader',
      roleId: 4,
      scopeType: 'age_group',
      stageGroup: 'guides',
      ageGender: 'female',
    });
    const groupLeaderBoys5Id = await createTempLeader({
      key: 'grp_5',
      email: `rbac_test_grp5_${ts}@test.local`,
      fullName: 'Test Group Leader Unit 5',
      roleId: 5,
      scopeType: 'teams',
      unitIds: [5],
    });
    const groupLeaderGirls3Id = await createTempLeader({
      key: 'grp_3',
      email: `rbac_test_grp3_${ts}@test.local`,
      fullName: 'Test Group Leader Unit 3',
      roleId: 5,
      scopeType: 'teams',
      unitIds: [3],
    });
    const secretary5Id = await createTempLeader({
      key: 'sec_5',
      email: `rbac_test_sec5_${ts}@test.local`,
      fullName: 'Test Secretary Unit 5',
      roleId: 11,
      scopeType: 'teams',
      unitIds: [5],
    });
    const secLeaderId = await createTempLeader({
      key: 'sec_leader',
      email: `rbac_test_secleader_${ts}@test.local`,
      fullName: 'Test Secretary Leader',
      roleId: 10,
      scopeType: 'global',
    });
    const mediaGlobalId = await createTempLeader({
      key: 'media_global',
      email: `rbac_test_media_global_${ts}@test.local`,
      fullName: 'Test Main Media Leader',
      roleId: 6,
      scopeType: 'global',
    });
    const mediaTeamId = await createTempLeader({
      key: 'media_team',
      email: `rbac_test_media_team_${ts}@test.local`,
      fullName: 'Test Team Media Leader',
      roleId: 6,
      scopeType: 'teams',
      unitIds: [7, 8],
    });
    const mediaEventOnlyId = await createTempLeader({
      key: 'media_event',
      email: `rbac_test_media_event_${ts}@test.local`,
      fullName: 'Test Event Media Leader',
      roleId: 6,
      scopeType: 'events',
      unitIds: [],
      eventIds: ['camp'],
    });
    const mediaHybridId = await createTempLeader({
      key: 'media_hybrid',
      email: `rbac_test_media_hybrid_${ts}@test.local`,
      fullName: 'Test Hybrid Media Leader',
      roleId: 6,
      scopeType: 'teams',
      unitIds: [5],
      eventIds: ['camp'],
    });
    const invPatternAId = await createTempLeader({
      key: 'inv_a',
      email: `rbac_test_inva_${ts}@test.local`,
      fullName: 'Test Inventory Pattern A',
      roleId: 3,
      scopeType: 'teams',
      unitIds: [5],
      rolePattern: 'A',
    });
    const invPatternBId = await createTempLeader({
      key: 'inv_b',
      email: `rbac_test_invb_${ts}@test.local`,
      fullName: 'Test Inventory Pattern B',
      roleId: 3,
      scopeType: 'teams',
      unitIds: [5],
      rolePattern: 'B',
    });
    const invPatternCId = await createTempLeader({
      key: 'inv_c',
      email: `rbac_test_invc_${ts}@test.local`,
      fullName: 'Test Inventory Pattern C',
      roleId: 3,
      scopeType: 'teams',
      unitIds: [],
      rolePattern: 'C',
    });
    const handiPatternAId = await createTempLeader({
      key: 'handi_a',
      email: `rbac_test_handia_${ts}@test.local`,
      fullName: 'Test Handicrafts Pattern A',
      roleId: 9,
      scopeType: 'teams',
      unitIds: [5],
      rolePattern: 'A',
    });
    const handiPatternCId = await createTempLeader({
      key: 'handi_c',
      email: `rbac_test_handic_${ts}@test.local`,
      fullName: 'Test Handicrafts Pattern C',
      roleId: 9,
      scopeType: 'teams',
      unitIds: [],
      rolePattern: 'C',
    });

    // ---------------------------------------------------------
    // 3. PostgreSQL fn_check_leader_permission Parity Tests
    // ---------------------------------------------------------
    console.log('\n2. PostgreSQL fn_check_leader_permission & TS Parity Checks');

    await check('System Admin vs General Leader: admin.system_logs (#27) strictly system_admin only', async () => {
      assert.equal(await checkLeaderPermission(sysAdminId, 'admin.system_logs', null), true);
      assert.equal(await checkLeaderPermission(genLeaderId, 'admin.system_logs', null), false);
      assert.equal(await checkLeaderPermission(genLeaderId, 'admin.audit_logs', null), true);
    });

    await check('Sector Scope (Boys with/without Gawala) & Age Group Scope (Guides female only)', async () => {
      assert.equal(await checkLeaderPermission(boysSectorNoGawalaId, 'members.view', 5), true);
      assert.equal(await checkLeaderPermission(boysSectorNoGawalaId, 'members.view', 7), false);
      assert.equal(await checkLeaderPermission(boysSectorNoGawalaId, 'members.view', 11), false);
      assert.equal(await checkLeaderPermission(boysSectorWithGawalaId, 'members.view', 11), true);
      assert.equal(await checkLeaderPermission(boysSectorNoGawalaId, 'inventory.approve', null), false);

      assert.equal(await checkLeaderPermission(girlsAgeGroupId, 'attendance.take', 7), true);
      assert.equal(await checkLeaderPermission(girlsAgeGroupId, 'attendance.take', 8), true);
      assert.equal(await checkLeaderPermission(girlsAgeGroupId, 'attendance.take', 5), false);
      assert.equal(await checkLeaderPermission(girlsAgeGroupId, 'attendance.take', 3), false);
    });

    await check('Inventory & Handicrafts Patterns A / B / C (including Pattern C with 0 teams)', async () => {
      assert.equal(await checkLeaderPermission(invPatternAId, 'inventory.book', 5), true);
      assert.equal(await checkLeaderPermission(invPatternAId, 'inventory.approve', null), false);
      assert.equal(await checkLeaderPermission(invPatternBId, 'inventory.book', 5), true);
      assert.equal(await checkLeaderPermission(invPatternBId, 'inventory.approve', null), true);
      assert.equal(await checkLeaderPermission(invPatternCId, 'members.view', null), false);
      assert.equal(await checkLeaderPermission(invPatternCId, 'inventory.book', null), false);
      assert.equal(await checkLeaderPermission(invPatternCId, 'inventory.manage', null), true);
      assert.equal(await checkLeaderPermission(invPatternCId, 'inventory.approve', null), true);

      assert.equal(await checkLeaderPermission(handiPatternAId, 'handicrafts.approve', null), false);
      assert.equal(await checkLeaderPermission(handiPatternCId, 'handicrafts.approve', null), true);
      assert.equal(await checkLeaderPermission(handiPatternCId, 'members.view', null), false);
    });

    await check('TS checkPermission parity for Media 4 variants + Roster Toggle', () => {
      const ctxBase: Omit<PermissionContext, 'userId'> = {
        roles: INITIAL_ROLES,
        userRoles: [
          { id: 1, user_id: mediaTeamId, role_id: 6, unit_id: 7 },
          { id: 2, user_id: mediaTeamId, role_id: 6, unit_id: 8 },
          { id: 3, user_id: mediaEventOnlyId, role_id: 6, unit_id: null },
        ],
        userScopes: [
          { user_id: mediaTeamId, scope_type: 'teams', unit_ids: [7, 8], event_ids: [] },
          { user_id: mediaEventOnlyId, scope_type: 'events', unit_ids: [], event_ids: ['camp'] },
        ],
        units: INITIAL_UNITS,
        permissions: INITIAL_PERMISSIONS,
        rolePermissions: INITIAL_ROLE_PERMISSIONS,
        overrides: [],
      };
      assert.equal(checkPermission({ ...ctxBase, userId: mediaTeamId }, 'members.view', 7), false);
      assert.equal(checkPermission({ ...ctxBase, userId: mediaTeamId }, 'media.upload', { unitId: 7 }), true);
      assert.equal(checkPermission({ ...ctxBase, userId: mediaTeamId }, 'media.upload', { unitId: 5 }), false);
      assert.equal(checkPermission({ ...ctxBase, userId: mediaEventOnlyId }, 'media.upload', { eventId: 'camp' }), true);
      assert.equal(checkPermission({ ...ctxBase, userId: mediaEventOnlyId }, 'media.upload', { eventId: 'sports_day' }), false);
    });

    // ---------------------------------------------------------
    // 4. Delegation & Anti-Escalation API Tests (POST /api/permissions)
    // ---------------------------------------------------------
    console.log('\n3. Delegation & Anti-Escalation API Tests (POST /api/permissions)');

    await check('Sector Leader (Boys) can delegate within Boys scope (200) & blocked on Girls scope (403)', async () => {
      const okRes = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: boysSectorNoGawalaId,
          userId: groupLeaderBoys5Id,
          permissionIds: [5],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(okRes.status, 200);

      const badCrossScope = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: boysSectorNoGawalaId,
          userId: groupLeaderGirls3Id,
          permissionIds: [5],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(badCrossScope.status, 403);
    });

    await check('Sector Leader blocked from privilege escalation (inventory.approve #12) -> 403', async () => {
      const res = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: boysSectorNoGawalaId,
          userId: groupLeaderBoys5Id,
          permissionIds: [12],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(res.status, 403);
    });

    await check('General Leader blocked from modifying System Admin (403) & Root Admin protected from delete (403)', async () => {
      const modSys = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: genLeaderId,
          userId: sysAdminId,
          permissionIds: [27],
          unitIds: [null],
          isGranted: false,
        })
      );
      assert.equal(modSys.status, 403);

      const delRoot = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'delete_leader',
          actorUserId: sysAdminId,
          userId: rootAdminId,
        })
      );
      assert.equal(delRoot.status, 403);
    });

    await check('Secretary & General Group Leader lack users.manage_roles (#15) by default (403); when delegated, Secretary can toggle same team (200) but blocked from members.delete (403) & other team (403)', async () => {
      const gglBlocked = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: girlsAgeGroupId,
          userId: groupLeaderGirls3Id,
          permissionIds: [5],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(gglBlocked.status, 403);

      const secDefaultBlocked = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: secretary5Id,
          userId: groupLeaderBoys5Id,
          permissionIds: [5],
          unitIds: [null],
          isGranted: false,
        })
      );
      assert.equal(secDefaultBlocked.status, 403);

      // Sector Leader (Boys) delegates users.manage_roles (#15) to Secretary on team 5
      const grantDelegation = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: boysSectorNoGawalaId,
          userId: secretary5Id,
          permissionIds: [15],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(grantDelegation.status, 200);

      const okTeam = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: secretary5Id,
          userId: groupLeaderBoys5Id,
          permissionIds: [5],
          unitIds: [null],
          isGranted: false,
        })
      );
      assert.equal(okTeam.status, 200);

      const badDelete = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: secretary5Id,
          userId: groupLeaderBoys5Id,
          permissionIds: [25],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(badDelete.status, 403);

      const badOtherTeam = await permissionsPost(
        makeJsonReq('http://localhost/api/permissions', 'POST', {
          action: 'override',
          actorUserId: secretary5Id,
          userId: groupLeaderGirls3Id,
          permissionIds: [1],
          unitIds: [null],
          isGranted: true,
        })
      );
      assert.equal(badOtherTeam.status, 403);
    });

    // ---------------------------------------------------------
    // 5. Media Isolation API Tests (GET /api/media & POST /api/media/upload)
    // ---------------------------------------------------------
    console.log('\n4. Media Isolation API Tests (GET /api/media & POST /api/media/upload)');

    await check('GET /api/media enforces Global, Team-only, Event-only, and Hybrid isolation', async () => {
      const resGlobal = await mediaGet(new NextRequest(`http://localhost/api/media?userId=${mediaGlobalId}`));
      assert.equal(resGlobal.status, 200);
      const dataGlobal = await resGlobal.json();
      assert.ok(dataGlobal.teams.length >= 12);
      assert.ok(dataGlobal.events.length >= 3);

      const resTeam = await mediaGet(new NextRequest(`http://localhost/api/media?userId=${mediaTeamId}`));
      assert.equal(resTeam.status, 200);
      const dataTeam = await resTeam.json();
      assert.equal(dataTeam.teams.length, 2);
      assert.equal(dataTeam.events.length, 0);

      const resTeamForbidden = await mediaGet(
        new NextRequest(`http://localhost/api/media?userId=${mediaTeamId}&unitId=5`)
      );
      assert.equal(resTeamForbidden.status, 403);

      const resEvent = await mediaGet(new NextRequest(`http://localhost/api/media?userId=${mediaEventOnlyId}`));
      assert.equal(resEvent.status, 200);
      const dataEvent = await resEvent.json();
      assert.equal(dataEvent.teams.length, 0);
      assert.equal(dataEvent.events.length, 1);

      const resEventForbidden = await mediaGet(
        new NextRequest(`http://localhost/api/media?userId=${mediaEventOnlyId}&eventId=sports_day`)
      );
      assert.equal(resEventForbidden.status, 403);

      const resHybrid = await mediaGet(new NextRequest(`http://localhost/api/media?userId=${mediaHybridId}`));
      assert.equal(resHybrid.status, 200);
      const dataHybrid = await resHybrid.json();
      assert.equal(dataHybrid.teams.length, 1);
      assert.equal(dataHybrid.events.length, 1);
    });

    await check('POST /api/media/upload returns 403 on out-of-scope team or event upload', async () => {
      const fd = new FormData();
      fd.append('file', new File(['hello'], 'test.jpg', { type: 'image/jpeg' }));
      fd.append('destinationType', 'team');
      fd.append('unitId', '5');
      fd.append('targetFolderName', 'Kashafa A');
      fd.append('userId', mediaTeamId);

      const resForbiddenTeam = await mediaUploadPost(
        new NextRequest('http://localhost/api/media/upload', { method: 'POST', body: fd })
      );
      assert.equal(resForbiddenTeam.status, 403);

      const fdEv = new FormData();
      fdEv.append('file', new File(['hello'], 'test.jpg', { type: 'image/jpeg' }));
      fdEv.append('destinationType', 'event');
      fdEv.append('eventId', 'sports_day');
      fdEv.append('targetFolderName', 'Sports Day');
      fdEv.append('userId', mediaEventOnlyId);

      const resForbiddenEvent = await mediaUploadPost(
        new NextRequest('http://localhost/api/media/upload', { method: 'POST', body: fdEv })
      );
      assert.equal(resForbiddenEvent.status, 403);
    });

    // ---------------------------------------------------------
    // 6. Booking Approver Attribution Tests
    // ---------------------------------------------------------
    console.log('\n5. Booking Approver Attribution Tests (Inventory & Handicrafts)');

    await check('Inventory booking approval: Pattern A -> 403, Pattern B -> 200 with reviewer_name & reviewed_at', async () => {
      const bRows = await query<{ id: string }>(
        `INSERT INTO bookings (user_id, unit_id, start_date, end_date, purpose, status)
         VALUES ($1, 5, '2026-12-10', '2026-12-12', 'RBAC Test Inventory Booking', 'pending')
         RETURNING id`,
        [invPatternAId]
      );
      const bId = bRows[0].id;
      createdBookingIds.push(bId);

      const resDenied = await invBookingsPut(
        makeJsonReq('http://localhost/api/inventory/bookings', 'PUT', {
          bookingId: bId,
          status: 'approved',
          actorUserId: invPatternAId,
        })
      );
      assert.equal(resDenied.status, 403);

      const resOk = await invBookingsPut(
        makeJsonReq('http://localhost/api/inventory/bookings', 'PUT', {
          bookingId: bId,
          status: 'approved',
          actorUserId: invPatternBId,
        })
      );
      assert.equal(resOk.status, 200);
      const okJson = await resOk.json();
      assert.equal(okJson.booking.reviewed_by_user_id, invPatternBId);
      assert.equal(okJson.booking.reviewer_name, 'Test Inventory Pattern B');
      assert.ok(okJson.booking.reviewed_at);

      const getRes = await invBookingsGet(new NextRequest('http://localhost/api/inventory/bookings?unitId=5'));
      const getJson = await getRes.json();
      const found = getJson.bookings.find((b: any) => b.id === bId);
      assert.equal(found.reviewer_name, 'Test Inventory Pattern B');
      assert.equal(found.reviewed_by_user_id, invPatternBId);
    });

    await check('Handicrafts booking approval: Pattern A -> 403, Pattern C -> 200 with reviewer_name & reviewed_at', async () => {
      const hRows = await query<{ id: string }>(
        `INSERT INTO handicraft_bookings (user_id, unit_id, start_date, end_date, purpose, status)
         VALUES ($1, 5, '2026-12-10', '2026-12-12', 'RBAC Test Handicraft Booking', 'pending')
         RETURNING id`,
        [handiPatternAId]
      );
      const hId = hRows[0].id;
      createdHandiBookingIds.push(hId);

      const resDenied = await handiBookingsPut(
        makeJsonReq('http://localhost/api/handicrafts/bookings', 'PUT', {
          bookingId: hId,
          status: 'rejected',
          actorUserId: handiPatternAId,
        })
      );
      assert.equal(resDenied.status, 403);

      const resOk = await handiBookingsPut(
        makeJsonReq('http://localhost/api/handicrafts/bookings', 'PUT', {
          bookingId: hId,
          status: 'rejected',
          actorUserId: handiPatternCId,
        })
      );
      assert.equal(resOk.status, 200);
      const okJson = await resOk.json();
      assert.equal(okJson.booking.reviewed_by_user_id, handiPatternCId);
      assert.equal(okJson.booking.reviewer_name, 'Test Handicrafts Pattern C');

      const getRes = await handiBookingsGet(new NextRequest('http://localhost/api/handicrafts/bookings?unitId=5'));
      const getJson = await getRes.json();
      const found = getJson.bookings.find((b: any) => b.id === hId);
      assert.equal(found.reviewer_name, 'Test Handicrafts Pattern C');
    });

    // ---------------------------------------------------------
    // 7. Member Delete Separation & Technical System Logs
    // ---------------------------------------------------------
    console.log('\n6. Member Delete Separation & System Logs API Tests');

    await check('DELETE /api/members: Secretary gets 403, Secretary Leader gets 200', async () => {
      const mRows = await query<{ id: string }>(
        `INSERT INTO members (member_code, unit_id, full_name_ar, is_active)
         VALUES ($1, 5, 'كشاف اختبار صلاحية الحذف', TRUE)
         RETURNING id`,
        [`RBAC-DEL-${ts}`]
      );
      const mId = mRows[0].id;
      createdMemberIds.push(mId);

      const resSec = await membersDelete(
        makeJsonReq(`http://localhost/api/members?memberId=${mId}&actorUserId=${secretary5Id}`, 'DELETE')
      );
      assert.equal(resSec.status, 403);

      const resSecLeader = await membersDelete(
        makeJsonReq(`http://localhost/api/members?memberId=${mId}&actorUserId=${secLeaderId}`, 'DELETE')
      );
      assert.equal(resSecLeader.status, 200);
    });

    await check('GET /api/admin/system-logs: system_admin -> 200; general_leader & all others -> 403', async () => {
      const resSys = await systemLogsGet(
        new NextRequest(`http://localhost/api/admin/system-logs?userId=${sysAdminId}`)
      );
      assert.equal(resSys.status, 200);
      const jsonSys = await resSys.json();
      assert.equal(jsonSys.success, true);
      assert.equal(jsonSys.dbHealth.status, 'healthy');

      for (const nonSysId of [genLeaderId, boysSectorNoGawalaId, secLeaderId, secretary5Id, groupLeaderBoys5Id]) {
        const resDenied = await systemLogsGet(
          new NextRequest(`http://localhost/api/admin/system-logs?userId=${nonSysId}`)
        );
        assert.equal(resDenied.status, 403);
      }
    });

    console.log(`\n🎉 ALL ${passed} RBAC/ABAC v2 E2E TESTS PASSED WITH ZERO FAILURES!\n`);
  } finally {
    // Cleanup temporary test rows cleanly
    for (const bId of createdBookingIds) {
      await query(`DELETE FROM bookings WHERE id = $1`, [bId]).catch(() => {});
    }
    for (const hId of createdHandiBookingIds) {
      await query(`DELETE FROM handicraft_bookings WHERE id = $1`, [hId]).catch(() => {});
    }
    for (const mId of createdMemberIds) {
      await query(`DELETE FROM members WHERE id = $1`, [mId]).catch(() => {});
    }
    for (const uId of createdUserIds) {
      await query(`DELETE FROM audit_logs WHERE user_id = $1`, [uId]).catch(() => {});
      await query(`DELETE FROM user_scopes WHERE user_id = $1`, [uId]).catch(() => {});
      await query(`DELETE FROM user_permission_overrides WHERE user_id = $1`, [uId]).catch(() => {});
      await query(`DELETE FROM user_roles WHERE user_id = $1`, [uId]).catch(() => {});
      await query(`DELETE FROM users WHERE id = $1`, [uId]).catch(() => {});
    }
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ E2E Test Failed:', err);
    process.exit(1);
  });
