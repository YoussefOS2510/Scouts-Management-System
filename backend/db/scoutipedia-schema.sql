-- Scoutipedia Module Schema
-- Extends the Scout Organization Management Platform

-- 1. Scoutipedia Categories
CREATE TABLE IF NOT EXISTS scoutipedia_categories (
    id VARCHAR(50) PRIMARY KEY,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    icon VARCHAR(10) NOT NULL,
    description_ar TEXT,
    description_en TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Scoutipedia Content (videos, PDFs)
CREATE TABLE IF NOT EXISTS scoutipedia_content (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('video', 'pdf')),
    title VARCHAR(300) NOT NULL,
    description TEXT,
    category_id VARCHAR(50) REFERENCES scoutipedia_categories(id) ON DELETE SET NULL,
    target_audience VARCHAR(20) NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'specific')),
    unit_id INT REFERENCES units(id) ON DELETE SET NULL,
    target_unit_ids INT[],
    -- Video fields
    video_url TEXT,
    duration VARCHAR(20),
    thumbnail_url TEXT,
    -- PDF fields
    file_url TEXT,
    file_size_bytes BIGINT,
    page_count INT,
    -- Metadata
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'rejected', 'archived')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scoutipedia_content_type ON scoutipedia_content(content_type, status);
CREATE INDEX IF NOT EXISTS idx_scoutipedia_content_category ON scoutipedia_content(category_id);
CREATE INDEX IF NOT EXISTS idx_scoutipedia_content_status ON scoutipedia_content(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scoutipedia_content_unit ON scoutipedia_content(unit_id);

-- 3. Scoutipedia Educational Guides
CREATE TABLE IF NOT EXISTS scoutipedia_guides (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(300) NOT NULL,
    description TEXT,
    category_id VARCHAR(50) REFERENCES scoutipedia_categories(id) ON DELETE SET NULL,
    target_audience VARCHAR(20) NOT NULL DEFAULT 'all' CHECK (target_audience IN ('all', 'specific')),
    unit_id INT REFERENCES units(id) ON DELETE SET NULL,
    target_unit_ids INT[],
    difficulty VARCHAR(20) NOT NULL DEFAULT 'easy' CHECK (difficulty IN ('easy', 'medium', 'hard')),
    materials TEXT[], -- PostgreSQL array of material strings
    safety_note TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'rejected', 'archived')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scoutipedia_guides_category ON scoutipedia_guides(category_id);
CREATE INDEX IF NOT EXISTS idx_scoutipedia_guides_status ON scoutipedia_guides(status, created_at DESC);

-- 4. Scoutipedia Guide Steps
CREATE TABLE IF NOT EXISTS scoutipedia_guide_steps (
    id SERIAL PRIMARY KEY,
    guide_id UUID NOT NULL REFERENCES scoutipedia_guides(id) ON DELETE CASCADE,
    step_order INT NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scoutipedia_steps_guide ON scoutipedia_guide_steps(guide_id, step_order);

-- 5. Scoutipedia Weekly Reviewer Rotation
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
