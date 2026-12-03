-- Separate from immutable trials and historical replay; applied explicitly.
CREATE TABLE IF NOT EXISTS platform_db.live_priority_run (
    scope text PRIMARY KEY,
    started_at timestamptz NOT NULL,
    evaluated_at timestamptz NOT NULL,
    report jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS platform_db.live_priority_episode (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scope text NOT NULL,
    sensor_id integer NOT NULL REFERENCES platform_db.sensor(id),
    rule text NOT NULL,
    opened_at timestamptz NOT NULL,
    evidence_at timestamptz NOT NULL,
    closed_at timestamptz,
    evidence jsonb NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_live_episode
ON platform_db.live_priority_episode(scope,sensor_id,rule) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS platform_db.live_priority_check (
    scope text NOT NULL,
    sensor_id integer NOT NULL REFERENCES platform_db.sensor(id),
    rule text NOT NULL,
    evidence_at timestamptz NOT NULL,
    finding text NOT NULL,
    PRIMARY KEY(scope,sensor_id,rule)
);
CREATE TABLE IF NOT EXISTS platform_db.live_priority_expectation (
    scope text NOT NULL,
    sensor_id integer NOT NULL REFERENCES platform_db.sensor(id),
    expected boolean NOT NULL,
    reason text NOT NULL,
    established_at timestamptz NOT NULL,
    PRIMARY KEY(scope,sensor_id)
);
CREATE TABLE IF NOT EXISTS platform_db.live_priority_prediction (
    scope text NOT NULL,
    room_id text NOT NULL,
    hour_end timestamptz NOT NULL,
    model_version text NOT NULL,
    model_sha256 text NOT NULL,
    available_at timestamptz NOT NULL,
    temperature double precision NOT NULL,
    inputs jsonb NOT NULL,
    PRIMARY KEY(scope,room_id,hour_end,model_version)
);
