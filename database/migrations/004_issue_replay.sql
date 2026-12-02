-- Derived local replay summaries. No measurement or live issue rows.
CREATE TABLE IF NOT EXISTS platform_db.issue_replay (
    replay_id text PRIMARY KEY,
    report jsonb NOT NULL
);
