CREATE TABLE IF NOT EXISTS platform_db.temperature_estimate (
    room_id text NOT NULL,
    timestamp timestamptz NOT NULL,
    model_version text NOT NULL,
    temperature double precision,
    unavailable_reason text,
    PRIMARY KEY (room_id, timestamp, model_version),
    CHECK ((temperature IS NULL) = (unavailable_reason IS NOT NULL))
);
