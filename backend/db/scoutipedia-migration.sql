-- Scoutipedia Schema Migration: Multi-unit audience & Reviewer Rotation
ALTER TABLE scoutipedia_content ADD COLUMN IF NOT EXISTS target_unit_ids INT[];
ALTER TABLE scoutipedia_guides ADD COLUMN IF NOT EXISTS target_unit_ids INT[];

CREATE TABLE IF NOT EXISTS scoutipedia_reviewer_rotation (
    id SERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rotation_order INT NOT NULL DEFAULT 1,
    week_start DATE,
    week_end DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scoutipedia_rotation_user ON scoutipedia_reviewer_rotation(user_id);
CREATE INDEX IF NOT EXISTS idx_scoutipedia_rotation_order ON scoutipedia_reviewer_rotation(rotation_order);
