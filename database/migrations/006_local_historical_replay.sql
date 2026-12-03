-- Local replay workspace, initialized only by the opt-in replay builder.
CREATE SCHEMA IF NOT EXISTS floor_replay;
CREATE TABLE IF NOT EXISTS floor_replay.service (
    sensor_id integer PRIMARY KEY, deployed_at timestamptz NOT NULL, retired_at timestamptz,
    source text NOT NULL, CHECK (retired_at > deployed_at)
);
CREATE TABLE IF NOT EXISTS floor_replay.poll (
    sensor_id integer NOT NULL, polled_at timestamptz NOT NULL, online boolean,
    PRIMARY KEY (sensor_id, polled_at)
);
CREATE TABLE IF NOT EXISTS floor_replay.inventory (
    sensor_id integer PRIMARY KEY, room_id text, mapping_status text, present_from timestamptz,
    presence_source text, retired_at timestamptz, model text
);
CREATE TABLE IF NOT EXISTS floor_replay.evidence (
    sensor_id integer NOT NULL, rule text NOT NULL, slot timestamptz NOT NULL, until_time timestamptz NOT NULL,
    episode timestamptz, measured double precision, estimated double precision, low_f real, high_f real,
    evaluated boolean NOT NULL, PRIMARY KEY(sensor_id,rule,slot)
);
CREATE INDEX IF NOT EXISTS evidence_window ON floor_replay.evidence(slot);
CREATE INDEX IF NOT EXISTS evidence_episode ON floor_replay.evidence(sensor_id,rule,episode,slot DESC)
    WHERE episode IS NOT NULL;
CREATE TABLE IF NOT EXISTS floor_replay.episode (
    sensor_id integer NOT NULL, rule text NOT NULL, first_slot timestamptz NOT NULL,
    known_start boolean NOT NULL, recovered timestamptz, PRIMARY KEY(sensor_id,rule,first_slot)
);
CREATE TABLE IF NOT EXISTS floor_replay.build (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), first_slot timestamptz NOT NULL,
    through_time timestamptz NOT NULL, bounds_source text NOT NULL
);
-- A rebuild publishes the current format after indexing the source evidence.
ALTER TABLE floor_replay.build ADD COLUMN IF NOT EXISTS format_version integer NOT NULL DEFAULT 1;
-- Unversioned, quarter-aligned inventory snapshots from the legacy collector have
-- unknown receipt precision. An explicit source can vouch for an exact boundary poll.
ALTER TABLE floor_replay.poll ADD COLUMN IF NOT EXISTS exact_time boolean;
-- Direct dated poll records are exact. Inventory imports explicitly supply NULL
-- for unversioned snapshots; existing rows also retain their unknown precision.
ALTER TABLE floor_replay.poll ALTER COLUMN exact_time SET DEFAULT true;
CREATE TABLE IF NOT EXISTS floor_replay.legacy_batch (
    bucket_start timestamptz PRIMARY KEY, completed_at timestamptz NOT NULL CHECK(completed_at >= bucket_start)
);
ALTER TABLE floor_replay.evidence ADD COLUMN IF NOT EXISTS legacy_poll_bucket timestamptz;
