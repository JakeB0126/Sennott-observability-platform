# Capstone handoff · room 6107 winter issue replay

1. Open [live Priorities](http://127.0.0.1:18482/priorities). It refreshes after each quarter-hour collection boundary. The queue shows one current issue per polled sensor. Use **Refresh** to repeat the check.
2. In floor-wide Historical Replay, select **February 6107 baseline** or open [the February 6107 baseline](http://127.0.0.1:18484/priorities/replay/6107). **Unusual for this room** lists three episodes, most recent first. Compare the measured and estimated temperatures and duration. Expand **Demo bounds** to see seven separate episodes from consecutive quarter-hour measurements outside the illustrative 63–77°F interval.
3. Open [Explore](http://127.0.0.1:18482/explore), select **6107** and **View room history** for the underlying quarter-hour measurements. February 1–2 includes the first example below. All displayed times are Pittsburgh local.

## What triggered the three flags

Each estimate reconstructs one completed hour using the existing 6107 model and four valid quarter-hour buckets per contributing peer. All 6107 histories are excluded from the predictors. The separate measured room average also requires four valid quarters in the same hour. An episode requires two consecutive matched hours with absolute residual **strictly greater than 1.271019°F** (full precision retained). The start is the beginning of the first hour. Detection becomes possible at the end of the second. A normal, missing or unqualified hour breaks the run. Longer runs keep one ID.

The cutoff is the nearest-rank 95th percentile of 680 absolute errors from three expanding development folds. Each fold refit the peer-temperature/calendar ridge on earlier development dates within each season. Winter validation covered Dec 25–Jan 6 (292 matches), Jan 7–18 (191) and Jan 19–31 (197). Calibration used research hourly aggregates from dense minute readings. The February test uses PostgreSQL quarter-hour aggregates and the frozen platform model. This difference in sampling and the absence of historical arrival timestamps limit extrapolation to live operation. [Calibration and pinned model digest](../backend/prediction/anomaly-6107.json)

| February 2026 episode | Duration | Latest measured | Latest estimated | Latest residual |
|---|---:|---:|---:|---:|
| Feb 1, noon–2 p.m. | 2 h | 63.635°F | 65.318°F | −1.68°F |
| Feb 8, noon–3 p.m. | 3 h | 65.345°F | 66.873°F | −1.53°F |
| Feb 20, 9 a.m.–noon | 3 h | 70.835°F | 72.325°F | −1.49°F |

There were 672 estimates and 529 matched hours (78.7%). All 143 unmatched hours lacked a qualified room measurement. Eighteen matched hours exceeded the threshold. Eight of those hours belonged to the three episodes. The temperature estimate MAE was 0.441°F. Incident labels, precision, recall and false-alert rate remain unknown. Historical values can include backfills. The [silent winter trial](prediction-pilot.md#room-6107--december-2026-silent-winter-trial) continues independently.

## Other candidate cases

- **6211** has a supported medium-confidence assignment to H5110-3333. The prior study identifies warm peer contrasts on Dec 2–3 and 6–7, 2025. PostgreSQL had 47/48 and 48/48 qualified hours in those windows.
- **6113** has a confirmed assignment to H5100-3E7C. The prior study identifies a cold peer contrast from Dec 11, 2025 through Jan 4, 2026. PostgreSQL had 598/600 qualified hours in that window.

Neither room has a validated platform head or a calibrated room-specific threshold in this checkout. Their dated contrasts remain separate investigation leads. The source is the neighboring data checkout's `analyses/phase-2/study/REPORT.md`, in the dated anomaly case tables. Work orders, complaints or independently verified operational events would be needed to score detection.

## Live behavior and local reproduction

Azure supplies measurements. In the local preview, a recent local Govee collector poll can also supply explicit device connectivity for the same mapped sensor. Every confirmed offline issue requires a recent explicit false response. A recently polled sensor with stale or missing readings is **Not reporting** unless the poll confirmed offline. Sensors with no recent poll are outside this queue. One snapshot cannot establish issue duration. Current issues sort by review severity, confirmed loss of connectivity, most recent poll, then stable room and sensor IDs. Historical review labels and demo limits carry no live alert policy. Facilities has supplied no approved live temperature bounds.

### Prerequisites for a new checkout

Set up the [Python and Node dependencies](../README.md#verify-from-a-clean-checkout). The live preview needs a local PostgreSQL database with the reviewed sensor registry and an authorized connection to the team’s Azure database. See the [database integration notes](pass-2.md#azure-backed-local-preview). Apply migrations 001–004 in order to an existing local database that does not have them. Generate the February 6107 estimates and anomaly report with the commands below. The demo data is not bundled with the checkout.

From the repo root in the activated Python environment:

```sh
npm --prefix frontend run build
bash backend/prediction/preview_demo.sh
```

The preview already running for the handoff uses ports 18481 and 18482. The command above is for restarting it. It uses the existing local database socket and the operator's unlocked SSH identity. It generates a process-local API key. Set `SENNOTT_PYTHON` to select a different Python environment with the backend and server requirements.

To regenerate the estimates and report in the configured preview environment:

```sh
export POSTGRES_HOST="$HOME/Library/Application Support/Sennott Observatory"
export POSTGRES_DB=sennott_pass1 POSTGRES_PORT=56481 POSTGRES_USER="$(id -un)"
export SENNOTT_AZURE_IDENTITY="$HOME/.ssh/id_ed25519_azure"
psql -X -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -d "$POSTGRES_DB" -f database/migrations/004_issue_replay.sql
python -c 'import asyncio, json; from datetime import datetime as D; from pathlib import Path; from backend.prediction.replay import replay; artifact = json.loads(Path("backend/prediction/model-6107.json").read_text()); asyncio.run(replay(D.fromisoformat("2026-02-01T05:00:00+00:00"), D.fromisoformat("2026-03-01T05:00:00+00:00"), artifact))'
python -m backend.prediction.anomaly_replay
```

The first Python command generates the 672 February 6107 estimate rows. If those rows already exist, skip it. Reruns replace one derived local report. The API exposes it through the authenticated `GET /api/replays/6107-winter` route only with `SENNOTT_REPLAY_DEMO=1`. The report includes the rule, coverage, and episodes with stable IDs, first detection time, interval, duration, severity and latest evidence. The live endpoint never appends replay events. The stored threshold can be reproduced in the research Python environment with `python backend/prediction/calibrate_anomaly.py ../building-observability-data`.

**Verified locally.** The PostgreSQL report matched the same-origin API response. Chrome showed all three residual episodes, the seven demo bounds episodes, the live issues-only queue and its refresh, and 6107 history in Explore. All 93 displayed February 1 quarter-hours matched the history API. The four readings behind the first episode’s final hour were 63.68, 63.68, 63.68 and 63.50°F, averaging 63.635°F. A second replay produced identical episode IDs and evidence. Automated checks cover hour-end alignment, missing peers and targets, gaps, strict threshold comparison, streak confirmation, ranking, freshness, refresh timing and separation of live and replay requests.
