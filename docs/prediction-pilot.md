# Temperature reconstruction pilot · room 6105

In Explore, open 6105 → View room history → February pilot replay → Apply.
The dashed temperature line estimates the preceding completed hour. The solid
line shows original quarter-hour measurements. The map snapshot and humidity
series continue to use the ordinary measurement API.

## Frozen research reference

The source is the untracked local research directory
`analyses/phase-2/focused-validation-2026-11-18` on the
`codex/phase-2-audit` checkout (HEAD `48d996a`). The directory lookup on
GitHub main returned 404. Use the local corrected manifest and registry.
The research code refits the frozen specification from prepared training
arrays. The platform ships the exported head and preprocessing parameters.

The frozen unchanged36 candidate supplies installation roles. The protocol
selects `ridge_physical_weather` for room temperature. The feature sequence
starts with Pittsburgh clock harmonics, weekend and season, then permitted
peer T/RH channels, their missing indicators, weather/radiation at 0, 6 and
24 hours, five physical peer summaries and their missing flags, and two
solar/bearing interactions. Seasonal training coverage gates, transitive
target exclusions and the 96 paired-hour minimum precede fitting. Regression
uses equal season weights, training-only weighted scaling and ridge alpha 100.
The full feature order, weights, fills, physical groups, room mappings, source
hashes and one reference input are in `backend/prediction/model.json`.
Artifact SHA-256: `d2268773210f37291c651669170d4251f1b759c5c6a25d817b413b8ef3137fb1`.

Export verifies the active/reference and fallback predictions against the frozen
comparison array for the entire evaluation period (absolute tolerance 1e-5°F).
The packaged reference reproduces 72.938034°F for the source hour beginning
August 4, 2025 at midnight. The operational scorer withholds missing external
inputs and all-peer outages. The research calendar/weather fallback is a shadow
output. Its estimate was not approved for reporting by the research availability
gates.

## Platform contract and validation

Version `phase2-6105-peerT-q4-v1` separately refits the same research engine
with calendar and peer temperature only. It uses 32 eligible peer histories.
All target-room histories are excluded before feature selection. One pooled
head serves summer and winter with frozen season-specific input gates. The
research training mean plus an explicit missing flag handles a missing allowed
peer. Zero qualified gated peers and dates outside DJF/JJA withhold the estimate.
The pilot has no weather, solar, target measurements, target lags or humidity
features. Target measurements are read separately for evaluation only.

The research dense-minute hourly qualification requires 54 temperature minutes.
The platform requires four distinct aligned quarter-hour buckets, each with
temperature in [-40,185] °F, in the UTC interval [start,end). Their arithmetic
mean represents that hour. Calendar features use the start of the interval;
the estimate becomes available and is plotted at its end. A quarter exactly
on that end belongs to the next hour. The historical database has measurement
bucket times but no ingestion timestamps, so retrospective checks cannot prove
when a subsequently backfilled row first arrived.

| Evaluation on 6105 | Summer MAE °F | Winter MAE °F |
|---|---:|---:|
| Frozen research reference, issued dense-minute comparison | 0.544 | 0.645 |
| Peer-temperature variant, dense-minute comparison | 0.617 (666 hours) | 0.717 (672 hours) |
| Platform replay, February 2026 | — | 0.728 (670 matched hours) |

February yielded 672 estimates in 672 hours. Two hours lacked a qualified
target measurement. A second run retained 672 distinct stored timestamps.
The February chart's half-open display range includes 671 estimates; the final
hour ends at midnight March 1. Browser verification compared every displayed
estimate's coordinates to the SQL/API timestamp and temperature. The research
summer comparison includes later winter training; neither historical comparison
is a new prospective test.

December 1 produced 24 estimates in 24 hours, with zero qualified target hours.
The inputs support an unscheduled silent trial; prospective accuracy for
6105 remains unknown. Keep this experimental until independent target readings
are available. The research candidate does not imply a sensor removal.

## Running locally

Use the preview's backend and server Python dependencies, SSH identity
(`SENNOTT_AZURE_IDENTITY`), and local `POSTGRES_*` connection variables.
Apply `database/migrations/002_temperature_estimate.sql` to local PostgreSQL.
The job reads Azure PostgreSQL via the existing read-only adapter and writes
bounded replays to the local `platform_db.temperature_estimate` table. A replay upsert is keyed
by room, hour-end UTC timestamp and immutable model version.

```sh
python backend/prediction/replay.py 2026-02-01T05:00+00:00 2026-03-01T05:00+00:00
python -m unittest backend.prediction.test_replay
python -m backend.prediction.check_hourly
```

Use bounded replay for historical analysis. The silent trial below keeps a separate issuance record.
`GET /api/rooms/6105/estimates?start=<offset timestamp>&end=<offset timestamp>`
returns versioned, ordered estimates and per-hour unavailable reasons. Other
rooms return `unsupported_room`; an empty pilot window returns
`window_not_replayed`. To reproduce the offline model export, run
`backend/prediction/export_model.py <local data checkout>` with the research
NumPy/Pandas dependencies.

## Silent trial · December 2 handoff

The trial estimates the average temperature of the preceding completed hour.
For an hour ending at 10:00 the eligible bucket starts are 09:00, 09:15,
09:30 and 09:45. A sample observed at 10:14 receives bucket label 10:00 and
belongs to the hour ending at 11:00. Four distinct, aligned valid values
qualify each peer. The frozen pilot determines winter/summer eligibility and
missing-input treatment. The trial uses the same exported model as February.

### Issue and evaluate locally

From the project root, use the preview's Python environment, local
`POSTGRES_*` connection variables and unlocked `SENNOTT_AZURE_IDENTITY`.
Apply migration 003 once to the local database. Example for the existing Mac
preview (PostgreSQL client utilities must be on PATH):

```sh
export POSTGRES_HOST="$HOME/Library/Application Support/Sennott Observatory"
export POSTGRES_PORT=56481 POSTGRES_DB=sennott_pass1 POSTGRES_USER="$(id -un)"
export SENNOTT_AZURE_IDENTITY="$HOME/.ssh/id_ed25519_azure"
psql -X -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -d "$POSTGRES_DB" -f database/migrations/003_temperature_trial.sql
python -m backend.prediction.trial issue
python -m backend.prediction.trial evaluate 2026-12-02T20:00+00:00 2026-12-02T21:00+00:00
```

Run `issue` just after each hour closes while the local host and SSH agent
are available. It accepts no historical timestamp. The old `replay.py --latest`
entry point now calls this same immutable operation. One manual issuance was
verified. No scheduler or alert was activated.

Each trial row records hour end, local database issuance time, Azure statement
snapshot time, model version and artifact digest, and per-peer eligibility,
visible quarter-hour values and qualified mean. This records the values actually
visible at the query time, including partial histories. A late invocation shows
its actual delay. An Azure read failure leaves the hour unrecorded; a successful
query with insufficient inputs records an unavailable reason. Concurrent or
repeated invocations keep the first committed row. Database triggers also reject
updates, deletes and truncation. Historical replay writes to a separate table.
A missed trial hour cannot be recreated retrospectively.

Evaluation accepts a UTC window of **input hours** [start,end), up to 31 days,
and includes issuance records with hour ends in (start,end]. It reports missing
issuances, withheld estimates, missing qualified target measurements, matched
hours, and MAE on matches. Target readings are fetched separately at evaluation
time. Ground-truth backfills can improve scoring coverage; they never enter
the prediction or alter the recorded inputs. A null MAE means no comparison
was possible.

### Coverage and decision

| 6105 period, Pittsburgh | Estimates | Matched | MAE °F |
|---|---:|---:|---:|
| February baseline replay | 672 / 672 | 670 | 0.728 |
| December 1 retrospective replay | 24 / 24 | 0 | unavailable |
| December 2, hour ending 4 p.m., manual silent issuance at 4:25 p.m. | 1 / 1 attempted | 0 | unavailable |

Azure's 6105 record (sensor ID 27, device 4520) has zero rows on December 1.
Its last stored reading was March 23 at 4 p.m. Pittsburgh time. The missing
truth is upstream of hourly qualification; the hosted data do not explain
the physical cause. Eight of 25 winter-eligible pilot peers qualified for the
manual issuance, yielding 68.586°F.

**Recommend 6107 for a scorable winter trial.** Its unchanged36 research winter
issued MAE was 0.390°F. Using the frozen temperature input audit, winter gates
and individually mapped non-target peers, eight peers qualified each hour across
December 1 and December 2 through 4 p.m. Pittsburgh. Room 6107 (Azure sensor
51, 486E) and peers jointly qualified for 24/24 and 15/16 hours respectively.
That is coverage evidence only. The packaged platform head belongs to 6105.
A separately versioned and verified 6107 head excluding every 6107 history is
required before issuing 6107 estimates. Using 6105 coefficients to score 6107
would measure a different task.

**Hold Step 2 model-based issue detection.** Obtain prospective matched hours
and review error and missing-input coverage on a scorable room first. Explore
continues to show 15-minute observations. Priorities keeps its 15-minute
issues-only refresh and uses “Not reporting” for stale data, with “offline”
reserved for an explicit connectivity report. Future temperature-range issues
require a fresh measurement and approved bounds; model-based behavior checks
belong on completed hours.

## Room 6107 · December 2026 silent winter trial

The independent head is `phase2-6107-peerT-q4-v1`. Its [artifact](../backend/prediction/model-6107.json)
pins the final local Phase 2 inputs and includes the original research head,
its known input and expected prediction, and the separately fitted platform
head. The source is the neighboring data checkout's
`analyses/phase-2/focused-validation-2026-11-18` directory. With its scientific
environment, `python backend/prediction/export_model.py ../building-observability-data 6107`
reproduces the export. Both the original comparison array and the packaged
research inference were checked. At midnight Pittsburgh time February 1, the
frozen reference is 62.5596733°F and the reconstructed value is 62.5596737°F.

The platform fit uses the same combined-season development split, ridge penalty
of 100, seasonal gates, missingness flags and calendar features as the 6105 pilot.
6107 has **zero summer and 1,168 winter qualified target training hours**.
Its coefficients therefore have winter target support only. The fit excludes
the entire corrected target-location group. All 25 platform peer histories map
to other sixth-floor rooms. The registry assigns `H5100_486E-Rosta_Off` to
6107. Its four-quarter-hour mean is queried independently at scoring time.
An estimate reconstructs a completed hour. It is timestamped at actual issuance.

| 6107 winter evidence | Estimates | Matched hours | MAE °F | Worst absolute error °F |
|---|---:|---:|---:|---:|
| Peer/calendar variant, held-out February dense research data | — | 525 | 0.420 | 2.327 |
| Same variant, February PostgreSQL quarter-hour replay | 672 | 529 | 0.441 | 2.732 |

143 February replay estimates lacked qualified target readings. In the 40
hours starting December 1 at midnight Pittsburgh time, peers qualified in all
40 and the target qualified in 39. These retrospective results establish the
basis for a prospective test. The 6105 artifact and February rows have separate
model and room keys.

### Local collection and scoring

The fixed input window runs from **December 2 at 5 p.m. to December 5 at
5 p.m. Pittsburgh time** (22:00 UTC at both ends). The local Mac LaunchAgent
`local.sennott.trial-6107-20261202` runs an isolated copy of the worker and
checks the pinned artifact hash before use. It attempts each completed hour at
two minutes past. A start or issuance after five minutes counts as late. A
worker waking more than ten minutes after close skips that slot. Each attempt
reserves its UTC hour in the private run directory before contacting Azure.
A successful source snapshot yields one immutable estimate or missing-input
record in local PostgreSQL. A connection failure is an attempted hour without
a record. Reruns leave completed attempts alone.

Keep the Mac awake, logged in, network-connected and able to use the unlocked
Azure SSH identity. The user LaunchAgent resumes on login and restarts after a
worker crash. Azure connections are read-only. The worker exits after its final
score at **5:10 p.m. on December 5**. If scoring fails, it saves a diagnostic
and the operator can rerun the score. No missed hours are issued retroactively.

Run the installed read-only scorer at any time:

```sh
"$HOME/Library/Application Support/Sennott Observatory/trials/6107-20261202T2200Z/trial" score
```

The same directory contains `worker.log`, per-hour attempt timestamps, and
eventually `final.json` or `scoring-pending.json`. Each score reports due,
attempted, missed and late hours, attempts without an immutable row, missing
qualified peers, issued estimates, missing target measurements among those
estimates, matched hours, MAE and the worst absolute error with its hour end.
Updated ground truth can change a later score. It cannot change an issuance.

For this trial the working coverage criterion is at least 65 of 72 on-time
matched hours (90%, rounded up). This is a local evaluation choice. The
requested accuracy target is MAE ≤1°F on all matched issuances, including late
ones. The [Step 2 historical demo](step-2-replay.md) does not depend on this trial. Defer operational use of model-based flags until prospective evidence and Facilities review are available. Any favorable result applies to 6107 in winter only.

The repo entry point is `python -m backend.prediction.winter_trial ACTION START DIRECTORY`.
`collect` takes a whole UTC input-hour start and an existing private directory
for that window. `score` takes the same start and directory. The installed
wrapper sets the PostgreSQL and SSH environment and fixes both arguments to
this trial. The standalone score command reads the immutable database records
and recomputes errors from the qualified target buckets currently in Azure.
