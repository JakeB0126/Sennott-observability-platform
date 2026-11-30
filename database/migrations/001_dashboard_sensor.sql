ALTER TABLE platform_db.sensor
    ADD COLUMN IF NOT EXISTS mapping_confidence text,
    ADD COLUMN IF NOT EXISTS mapping_status text,
    ADD COLUMN IF NOT EXISTS mapping_source text,
    ADD COLUMN IF NOT EXISTS last_poll_at timestamptz,
    ADD COLUMN IF NOT EXISTS reported_online boolean;
