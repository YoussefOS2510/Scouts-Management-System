-- ==========================================================
-- Scout Organization Management Platform - PostgreSQL Functions
-- Compatible with PostgreSQL 15+ / 16+
-- ==========================================================

-- 1. Helper / Compatibility Functions for MSSQL CONVERT compatibility
CREATE OR REPLACE FUNCTION CONVERT(target_type TEXT, val DATE, style INT DEFAULT 120)
RETURNS TEXT AS $$
BEGIN
    RETURN TO_CHAR(val, 'YYYY-MM-DD');
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION CONVERT(target_type TEXT, val TIMESTAMPTZ, style INT DEFAULT 120)
RETURNS TEXT AS $$
BEGIN
    IF style = 127 THEN
        RETURN TO_CHAR(val, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    ELSE
        RETURN TO_CHAR(val, 'YYYY-MM-DD HH24:MI:SS');
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 2. Granular Leader Permission Evaluation Function (Multi-Dimensional Scoping + Non-Linear Presets)
CREATE OR REPLACE FUNCTION fn_check_leader_permission(
    p_user_id UUID,
    p_permission_key VARCHAR,
    p_unit_id INT DEFAULT NULL,
    p_event_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
    v_email TEXT;
    v_role_id INT;
    v_role_name TEXT;
    v_scope_type VARCHAR(20);
    v_sector VARCHAR(10);
    v_include_gawala BOOLEAN := FALSE;
    v_stage_group VARCHAR(50);
    v_age_gender VARCHAR(10);
    v_unit_ids INT[] := '{}';
    v_event_ids TEXT[] := '{}';
    v_role_pattern VARCHAR(10);
    v_is_global BOOLEAN := FALSE;
    v_effective_unit_ids INT[] := '{}';
    v_perm_id INT;
    v_has_override BOOLEAN := FALSE;
    v_override_granted BOOLEAN := FALSE;
    v_is_global_resource_key BOOLEAN := FALSE;
    v_is_media_key BOOLEAN := FALSE;
    v_uid INT;
    v_unit_override BOOLEAN;
    v_base_granted BOOLEAN := FALSE;
BEGIN
    IF p_user_id IS NULL OR p_permission_key IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT LOWER(email) INTO v_email FROM users WHERE id = p_user_id LIMIT 1;

    -- Tier 1: Root System Admin bypass
    IF v_email = 'admin@scouts.org' THEN
        RETURN TRUE;
    END IF;

    -- Load primary role
    SELECT ur.role_id, r.name
    INTO v_role_id, v_role_name
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_user_id
    ORDER BY ur.id ASC
    LIMIT 1;

    -- Hard guardrail 1: admin.system_logs is strictly system_admin only
    IF p_permission_key = 'admin.system_logs' THEN
        IF v_role_name NOT IN ('system_admin', 'admin') THEN
            RETURN FALSE;
        END IF;
    END IF;

    -- Hard guardrail 2: secretary can never hold members.delete
    IF p_permission_key = 'members.delete' AND v_role_name = 'secretary' THEN
        RETURN FALSE;
    END IF;

    -- Lookup permission ID
    SELECT id INTO v_perm_id FROM permissions WHERE "key" = p_permission_key LIMIT 1;
    IF v_perm_id IS NULL THEN
        RETURN FALSE;
    END IF;

    -- Resolve user_scopes (with fallback to user_roles)
    SELECT
        us.scope_type,
        us.sector,
        us.include_gawala,
        us.stage_group,
        us.age_gender,
        COALESCE(us.unit_ids, '{}'),
        COALESCE(us.event_ids, '{}'),
        us.role_pattern
    INTO
        v_scope_type,
        v_sector,
        v_include_gawala,
        v_stage_group,
        v_age_gender,
        v_unit_ids,
        v_event_ids,
        v_role_pattern
    FROM user_scopes us
    WHERE us.user_id = p_user_id
    LIMIT 1;

    IF v_scope_type IS NULL THEN
        IF v_role_name IN ('system_admin', 'admin', 'general_leader', 'secretary_leader') THEN
            v_scope_type := 'global';
        ELSE
            v_scope_type := 'teams';
            SELECT COALESCE(ARRAY_AGG(DISTINCT ur.unit_id), '{}')
            INTO v_unit_ids
            FROM user_roles ur
            WHERE ur.user_id = p_user_id AND ur.unit_id IS NOT NULL;
        END IF;
    END IF;

    IF v_scope_type = 'global' THEN
        v_is_global := TRUE;
        SELECT COALESCE(ARRAY_AGG(id), '{}') INTO v_effective_unit_ids FROM units;
    ELSIF v_scope_type = 'sector' THEN
        SELECT COALESCE(ARRAY_AGG(id), '{}')
        INTO v_effective_unit_ids
        FROM units
        WHERE (v_sector = 'boys' AND gender = 'boys')
           OR (v_sector = 'girls' AND gender = 'girls')
           OR (v_include_gawala AND code = 'rovers');
    ELSIF v_scope_type = 'age_group' THEN
        SELECT COALESCE(ARRAY_AGG(id), '{}')
        INTO v_effective_unit_ids
        FROM units
        WHERE stage_group = v_stage_group
          AND (
              (v_age_gender = 'male' AND gender = 'boys')
              OR (v_age_gender = 'female' AND gender = 'girls')
          );
    ELSE
        v_effective_unit_ids := COALESCE(v_unit_ids, '{}');
    END IF;

    -- Scope Gate Check
    v_is_global_resource_key := p_permission_key IN (
        'inventory.view', 'inventory.manage', 'inventory.approve',
        'handicrafts.view', 'handicrafts.manage', 'handicrafts.approve',
        'admin.system_logs'
    );
    v_is_media_key := p_permission_key IN ('media.upload', 'media.view_all');

    IF NOT v_is_global AND NOT v_is_global_resource_key THEN
        IF v_is_media_key THEN
            IF p_unit_id IS NOT NULL THEN
                IF NOT (p_unit_id = ANY(v_effective_unit_ids)) THEN
                    RETURN FALSE;
                END IF;
            ELSIF p_event_id IS NOT NULL THEN
                IF NOT (p_event_id = ANY(v_event_ids)) THEN
                    RETURN FALSE;
                END IF;
            ELSE
                IF COALESCE(cardinality(v_effective_unit_ids), 0) = 0
                   AND COALESCE(cardinality(v_event_ids), 0) = 0 THEN
                    RETURN FALSE;
                END IF;
            END IF;
        ELSE
            IF p_unit_id IS NOT NULL THEN
                IF NOT (p_unit_id = ANY(v_effective_unit_ids)) THEN
                    RETURN FALSE;
                END IF;
            ELSE
                IF COALESCE(cardinality(v_effective_unit_ids), 0) = 0 THEN
                    RETURN FALSE;
                END IF;
            END IF;
        END IF;
    END IF;

    -- Determine base role/pattern grant
    IF v_role_name = 'inventory_leader' AND v_role_pattern IN ('A', 'B', 'C') THEN
        IF v_role_pattern = 'A' THEN
            v_base_granted := p_permission_key IN ('members.view', 'inventory.view', 'inventory.book');
        ELSIF v_role_pattern = 'B' THEN
            v_base_granted := p_permission_key IN ('members.view', 'inventory.view', 'inventory.book', 'inventory.approve');
        ELSIF v_role_pattern = 'C' THEN
            v_base_granted := p_permission_key IN ('inventory.view', 'inventory.manage', 'inventory.approve');
        END IF;
    ELSIF v_role_name = 'handicrafts_leader' AND v_role_pattern IN ('A', 'B', 'C') THEN
        IF v_role_pattern = 'A' THEN
            v_base_granted := p_permission_key IN ('members.view', 'handicrafts.view', 'handicrafts.book');
        ELSIF v_role_pattern = 'B' THEN
            v_base_granted := p_permission_key IN ('members.view', 'handicrafts.view', 'handicrafts.book', 'handicrafts.approve');
        ELSIF v_role_pattern = 'C' THEN
            v_base_granted := p_permission_key IN ('handicrafts.view', 'handicrafts.manage', 'handicrafts.approve');
        END IF;
    ELSIF v_role_id IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1 FROM role_permissions rp
            WHERE rp.role_id = v_role_id AND rp.permission_id = v_perm_id
        ) INTO v_base_granted;
    END IF;

    -- Check Overrides
    IF p_unit_id IS NOT NULL THEN
        SELECT TRUE, upo.is_granted
        INTO v_has_override, v_override_granted
        FROM user_permission_overrides upo
        WHERE upo.user_id = p_user_id
          AND upo.permission_id = v_perm_id
          AND (upo.unit_id = p_unit_id OR upo.unit_id IS NULL)
        ORDER BY CASE WHEN upo.unit_id = p_unit_id THEN 1 ELSE 2 END
        LIMIT 1;

        IF v_has_override THEN
            RETURN v_override_granted;
        END IF;
        RETURN v_base_granted;
    ELSE
        -- Global override check first
        SELECT TRUE, upo.is_granted
        INTO v_has_override, v_override_granted
        FROM user_permission_overrides upo
        WHERE upo.user_id = p_user_id
          AND upo.permission_id = v_perm_id
          AND upo.unit_id IS NULL
        LIMIT 1;

        IF v_has_override THEN
            RETURN v_override_granted;
        END IF;

        -- If user has scoped units and unit-level overrides exist, check if at least one unit is allowed
        IF COALESCE(cardinality(v_effective_unit_ids), 0) > 0 AND EXISTS (
            SELECT 1 FROM user_permission_overrides upo
            WHERE upo.user_id = p_user_id AND upo.permission_id = v_perm_id AND upo.unit_id IS NOT NULL
        ) THEN
            FOREACH v_uid IN ARRAY v_effective_unit_ids LOOP
                SELECT upo.is_granted INTO v_unit_override
                FROM user_permission_overrides upo
                WHERE upo.user_id = p_user_id AND upo.permission_id = v_perm_id AND upo.unit_id = v_uid
                LIMIT 1;

                IF v_unit_override IS TRUE OR (v_unit_override IS NULL AND v_base_granted) THEN
                    RETURN TRUE;
                END IF;
            END LOOP;
            RETURN FALSE;
        END IF;

        RETURN v_base_granted;
    END IF;
END;
$$ LANGUAGE plpgsql STABLE;

-- Alias for callers that do SELECT dbo.fn_check_leader_permission
CREATE SCHEMA IF NOT EXISTS dbo;
CREATE OR REPLACE FUNCTION dbo.fn_check_leader_permission(
    p_user_id UUID,
    p_permission_key VARCHAR,
    p_unit_id INT DEFAULT NULL,
    p_event_id TEXT DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN fn_check_leader_permission(p_user_id, p_permission_key, p_unit_id, p_event_id);
END;
$$ LANGUAGE plpgsql STABLE;
