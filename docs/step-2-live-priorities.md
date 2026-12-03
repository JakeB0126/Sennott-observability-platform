# Step 2 — floor-wide Live Priorities

Implemented and verified locally on December 2, 2026. Production alerts remain disabled. No remote writes, deployment, collector restart, trial writes, or historical replay changes were performed.

## Behavior

`backend/live_priorities.py` reads the entire PostgreSQL registry, evaluates mapped sixth-floor sensor histories, and persists active episodes and a separate coverage report. `GET /api/priorities/live` reads that report; browser refresh does not drive detection. Priorities contains active issues only, High before Review, with room, full sensor identity, first detection/evidence/last-reading times and the rule's evidence. Raw readings remain in Explore. Unmapped identities and unsupported checks are available in separate disclosures. A room-number claim with an uncertain/unresolved mapping status is not promoted to a confirmed assignment.

| Rule | Opens | Recovers |
|---|---|---|
| High: Temperature outside bounds | First fresh, finite, valid measured quarter outside the range effective on its Pittsburgh date; no collector poll or qualified model hour required | Newer fresh valid in-range measurement |
| Review: Temperature deviation | Same completed UTC-aligned hour with four distinct valid measured quarters and a verified, available prediction; absolute measured minus expected difference **strictly >1°F** | Newer matched qualified hour with absolute difference ≤1°F |
| Review: Sensor offline | Recent collector poll explicitly says `false` | Newer recent collector poll explicitly says `true`; a reading alone cannot prove connectivity recovery |
| Review: Not reporting | Reporting is expected but no fresh, valid measured temperature is available | Fresh valid temperature; an Offline classification suppresses the row but does **not** close its episode |

Freshness and −40…185°F validity use the Step 1 definitions. Availability, bounds and the fresh-temperature coverage indicator use the same latest fresh, valid aligned reading; a newer blank, invalid or non-aligned attempt does not displace it. Bounds still processes qualifying rows chronologically to preserve first detection and recovery. `last_reading` identifies the latest valid aligned reading returned by the source query (which may be stale); `latest_attempt_at` separately records the newest attempted row. No fabricated or carried-forward observation extends freshness. Temperature bounds default to disabled; a live configuration must explicitly record Facilities approval of both limits and effective season dates. A demo configuration only operates in the explicit `local-test` scope on a separate `sennott_step2_test*` database. The UI prominently labels those fictional verification fixtures. No ranges were approved or activated by this work.

A fresh live observation or recent collector discovery establishes a persistent reporting expectation for that identity. Old archives alone do not establish one. The first live cycle therefore cannot classify all historical replacement devices as Not reporting. An independently maintained retirement/expected-device roster is still absent. An operator can explicitly override a row in `live_priority_expectation` with `expected=false`, a reason, and effective timestamp; no such overrides were made here. Do not infer retirement from a gap. This table is not a browser setting.

The live episode lifecycle deliberately follows Step 2's instruction to preserve an issue through unknown evidence. The older Step 1 pure `advance` function describes continuity segments and is **not used** to close live issues. Unknown evidence does not advance a recovery watermark. Old/duplicate evidence cannot close a newer episode. A transaction, advisory lock and partial unique index enforce one open episode per scope/sensor/rule. Offline and Not reporting remain separate stored rules; the former suppresses the latter in the visible availability classification. When its poll becomes stale, an unresolved Offline episode remains open internally but is omitted from the current queue. It no longer suppresses Not reporting. A fresh explicit Offline confirmation takes precedence again without closing the Not reporting episode. Only positive recovery closes the Offline episode.

## Model evidence and timing

Only the verified targets in Step 1 are supported: `H5100-4520` (6105, winter and summer) and `H5100-486E` (6107, winter). Model artifact SHA-256s are pinned; missing/changed artifacts make that check unavailable without blocking the other rules. Current registry mappings are checked again for same-room peer leakage. These are the existing experimental peer/calendar variants, not a new accuracy validation.

The evaluator uses the frozen model coefficients and existing inference code. It stores a separate first-available prediction, its model digest, qualified peer inputs and availability time in `live_priority_prediction`. It does not write `temperature_trial`, `temperature_estimate`, or `issue_replay`. Target readings never enter the prediction. Both target and peers require four distinct aligned valid quarters; no fill creates target truth. The frozen model's existing missing-peer handling is retained.

At startup, only the latest completed hour is considered. Subsequent runs revisit unfinished hours since startup within a bounded 24-hour lookback, permitting late target/peer evidence. The first available prediction is frozen; later target arrival may qualify the comparison. A late older recovery cannot close an issue with newer evidence. Delays beyond that bounded window are not retrospectively backfilled into Live Priorities. Original source rows lack receipt timestamps: the new records document when this evaluator first saw usable evidence, not the original device measurement latency. Restarting the evaluator preserves its episodes, expectations and predictions.

`data_loader.event_loop` invokes the evaluator after each indoor ingestion attempt, even if that collector call failed, only when `SENNOTT_LIVE_PRIORITIES=1`. Local PostgreSQL can therefore supply evidence independently of that poll. For the existing local Azure preview, the separate `--azure` worker reads Azure PostgreSQL with the existing read-only adapter and persists only local derived state. Its standalone loop checks each 15-minute boundary plus 30 seconds. It does not change the remote collector, and no remote post-ingestion webhook has been installed. An API report older than 30 minutes shows a stale-evaluation warning and preserves unresolved episodes.

## Actual evidence checked

Read-only Azure snapshot at **December 2, 2026, 6:45:59 PM EST** (23:45:59 UTC), joined to a copy of the current local Step 1 registry and collector metadata. Derived results were written solely to `sennott_step2_test_audit`. This is a point-in-time availability check, not a claim that these counts remain current.

| Evidence | Observed result |
|---|---:|
| Mapped sixth-floor histories / distinct mapped rooms evaluated | 47 / 43 |
| Histories with fresh valid temperature | 17 |
| Histories without fresh valid temperature | 30 |
| Explicit recent collector Offline issues | 29 |
| Unresolved identities, kept separate | 11 |
| Explicit floor-five histories excluded | 2 |
| Verified target models with qualified latest-hour comparison | 1 (6107) |
| Verified target lacking a qualified measured hour | 1 (6105) |
| Other mapped histories lacking a verified target model | 45 |

The older 6317 device (sensor 53) had neither fresh readings nor a recent collector poll; its expectation remains unresolved rather than healthy. Both 6329 devices remain distinct and had fresh evidence. The current 6514 replacement had fresh evidence; the older 6514 history remained separate and was explicitly reported offline by the collector. Bounds were disabled for **all** sensors in this actual-evidence audit. The latest qualified 6107 hour did not open a deviation issue in this snapshot; this is not proof of general normality or prospective accuracy.

[Every sensor and check](step-2-live-evidence.csv) lists all 60 database identities: 47 mapped, 11 unresolved, two excluded. `fresh_valid_temperature` is a point-in-time boolean, not longitudinal coverage; timestamps are UTC. N/A means the mapped-floor rule was not applicable. The unresolved set consists of the six Step 1 unresolved histories (3310, 502D, 0F29, 5E3D, OD3F, 1169) plus five unassigned discovered identities (4B7E, 2743, 6926, 664F, H5110-4769). A filename containing a room/floor hint is not an independently verified mapping.

## Local verification

| Boundary or case | Verified result |
|---|---|
| PostgreSQL → evaluator → API | Real isolated PostgreSQL, authenticated FastAPI TestClient; persisted rows equal API episodes |
| Fresh Azure-source row with no poll | High opens using the Azure adapter's normalized row contract; no poll is present. The real Azure source was separately read successfully; no synthetic reading was inserted remotely |
| Stale temperature | Not reporting opens for an established expectation; existing High remains active |
| Exactly 1°F / 1.01°F | Exactly 1 stays clear; 1.01 opens deviation, using actual frozen-model inference on controlled quarter-hour fixtures |
| Missing target quarter / late arrival | Missing quarter cannot recover; later qualifying target matches the previously frozen prediction |
| Explicit offline / unknown connectivity | Only explicit false opens Offline; gaps create Not reporting, never inferred Offline |
| Deduplication / recovery | Repeated cycles preserve episode ID; newer qualifying recovery closes it; a later recurrence creates a new episode |
| Missing model / failed collector | Other rules continue; unsupported model is disclosed; collector failure still invokes the evaluator hook |
| Future and old evidence | Future readings ignored; older recovery cannot close a newer issue |
| API → browser | Loopback Vite proxy and FastAPI read the PostgreSQL fixture; High precedes Review, each row shows evidence and last-reading time |
| Browser controls | Search, temperature filter, clear filters, refresh preserving filters, mapped-check and unresolved disclosures all operated; no console warnings/errors |
| Regression | Backend/policy/prediction tests, server tests, 65 frontend tests, lint and production build passed |

Browser fixtures were clearly marked fictional and used an isolated database. They are not live building incidents. The original 6107 model, trial, winter-trial, anomaly artifact and replay source hashes remained unchanged. The existing Step 1 files were preserved; the new live lifecycle is documented here. No Historical Replay Step 3 implementation was started.

## Reproduction and configuration

Use a disposable local PostgreSQL database. The test suite refuses other database names; it truncates only its explicitly selected test database. Do not point fixture commands at a research, archive or deployment database.

```sh
python -m pip install -r backend/requirements.txt -r server/requirements-test.txt
export POSTGRES_HOST='/path/to/local/postgres/socket'
export POSTGRES_PORT=56481 POSTGRES_USER="$USER" POSTGRES_PASSWORD=''
export POSTGRES_DB=sennott_step2_test
python backend/setup_live_priorities_test.py
python -m unittest backend.test_live_priorities backend.test_floor_issue_policy
python -m unittest discover -s server -p 'test*.py'
python -m backend.seed_live_priorities_demo
```

For the loopback fixture UI, set the same temporary `API_KEY` in both processes (never a VITE-prefixed variable), `SENNOTT_PRIORITIES_TEST_VIEW=1` for the API, then run `uvicorn server.main:app --host 127.0.0.1 --port 18491` and `SENNOTT_API_ORIGIN=http://127.0.0.1:18491 npm --prefix frontend run dev -- --host 127.0.0.1 --port 18492`. The demo fixture dates are December 2026–February 2027. The deterministic tests use fixed December 2 timestamps.

For a future explicitly authorized local live run, first apply `database/migrations/005_live_priorities.sql` to that local database. Set `SENNOTT_LIVE_PRIORITIES=1` for the ingestion hook or use `python -m backend.live_priorities --once` / `--azure --once` (omit `--once` for the standalone quarter-hour loop). The Azure adapter additionally needs the existing authorized `SENNOTT_AZURE_IDENTITY`; its destination `POSTGRES_*` must be local. Do not run both adapters against the same scope: select one measurement source. The test-view flag does not enable ingestion. The bounds file is optional; omit it to keep bounds disabled. No production environment variables or services were enabled in this step.

## Focused corrections before Step 3

Two PostgreSQL regressions first reproduced the reported failures: expired Offline evidence hiding Not reporting, and newer blank/invalid attempts displacing a still-fresh valid temperature. The fixes separate current poll confirmation from unresolved episode state and share valid-reading selection across availability, bounds and coverage. Regression cases include null, out-of-range, NaN and infinity temperatures; validity expiry; renewed Offline precedence without false recovery; and positive recovery. The original point-in-time evidence CSV above is preserved, not regenerated as new live evidence.

Focused verification after the corrections: **28 PostgreSQL/policy tests and six API tests passed**; `git diff --check` passed. The 6107 model, anomaly artifact, trial, winter-trial and replay source hashes still match the Step 2 verification baseline. No deployment settings or historical replay/trial data were changed, and Step 3 was not started.
