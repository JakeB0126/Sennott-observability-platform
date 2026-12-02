CREATE TABLE IF NOT EXISTS platform_db.temperature_trial (
    room_id text NOT NULL,
    hour_end timestamptz NOT NULL,
    model_version text NOT NULL,
    model_sha256 text NOT NULL,
    source_snapshot_at timestamptz NOT NULL,
    issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    inputs jsonb NOT NULL,
    temperature double precision,
    unavailable_reason text,
    PRIMARY KEY (room_id, hour_end, model_version),
    CHECK (hour_end <= source_snapshot_at),
    CHECK ((temperature IS NULL) = (unavailable_reason IS NOT NULL))
);

CREATE OR REPLACE FUNCTION platform_db.reject_trial_rewrite() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Silent trial records are append-only';
END;
$$;
CREATE OR REPLACE TRIGGER protect_trial
BEFORE UPDATE OR DELETE OR TRUNCATE ON platform_db.temperature_trial
FOR EACH STATEMENT EXECUTE FUNCTION platform_db.reject_trial_rewrite();
