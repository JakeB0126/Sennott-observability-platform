# Sennott mentor walkthrough

Use the loopback preview on the demo Mac. All times below are Pittsburgh time on December 1–2, 2026 unless noted.

| Open | What to show |
|---|---|
| [Explore](http://127.0.0.1:18484/explore) | Select **6107** for the latest measured temperature, humidity, reading time and freshness. Select **View room history**, set Start and End to February 1, 2026, then **Apply**. The 93 stored quarter-hour temperatures match Azure PostgreSQL. Missing quarters remain gaps. |
| [Live Priorities](http://127.0.0.1:18484/priorities) | The queue shows ongoing issues and refreshes every 15 minutes. Expand **Coverage and unsupported checks** for the evidence behind omissions. **Sensor offline** requires an explicit collector response. **Not reporting** requires an expected device with missing or stale temperature. Live bounds are disabled pending Facilities approval of limits and season dates. |
| [Historical Replay](http://127.0.0.1:18484/priorities/replay) | Keep the default Dec 1, 6 p.m. to Dec 2, 6 p.m. The archive has **45 eligible histories / 43 rooms**. **17 sensors / 16 rooms supplied 1,631 measured quarters**. Nine unresolved identities appear separately. |
| High in room **6127** | Select room 6127, sensor 34 and **Temperature outside bounds**. There are 57 positive measured quarters in one episode using the **demo-only** 77°F winter upper limit. The first supporting quarter began Dec 1 at 10:30 p.m. Change Start to midnight Dec 2. The visible interval clips and the known start and episode ID persist. |
| Review in room **6107** | Restore the default dates and select room 6107, sensor 16 and **Temperature deviation**. Thirteen of 23 matched completed hours exceeded 1°F. Select Dec 2, 4–5 a.m. and open **Unresolved earlier episodes**. The missing hour supplies no new evidence of deviation or recovery. The model comparison is retrospective. No incident label has been verified. |
| Archived Offline responses | Clear the room and sensor filters, select **Sensor offline**, then apply Dec 2, **6–6:15 p.m.** The archive has 45 explicit mapped responses, 28 Offline. The old collector saved a bucket label. Its local log proves that batch had finished at **6:00:56.875 p.m.** Replay labels that evidence as batch completion. The individual response times were never retained. |
| [February 6107 fallback](http://127.0.0.1:18484/priorities/replay/6107) | Original held-out report and two-consecutive-hour rule. Use this link to reproduce the original baseline. The floor-wide Replay applies its own strict greater-than-1°F rule. |

The newer 24-hour windows ending at 7 and 8 p.m. also had 1,631 valid quarters, 17 reporting sensors in 16 rooms and 23 matched 6107 hours. The 6 p.m. default makes it easy to show the same floor first without historical connectivity evidence, then with a dated poll. Verified model targets are 6105 in supported winter/summer months and 6107 in winter. Other targets show **Unsupported target**.

## Start the local preview

Run from the platform repository root. The prepared Mac needs its local PostgreSQL socket, the existing mapped archive and February report in `sennott_pass1`, and authorized SSH read access to Azure `observability_t13`. Explore obtains measurement rows from Azure. The local database supplies the registry, collector status, live evaluator output and replay index. The prepared data is required to reproduce the archive. If the links above already open on this Mac, use the running preview.

On the configured Mac, these are the defaults used for the walkthrough:

```sh
export POSTGRES_HOST="$HOME/Library/Application Support/Sennott Observatory"
export POSTGRES_PORT=56481 POSTGRES_DB=sennott_pass1 POSTGRES_USER="$USER" POSTGRES_PASSWORD=''
export SENNOTT_AZURE_IDENTITY="$HOME/.ssh/id_ed25519_azure"
ssh-add "$SENNOTT_AZURE_IDENTITY"       # if the key is not already unlocked
export SENNOTT_PYTHON=/private/tmp/sennott-pass1-env/bin/python
bash backend/prediction/preview_demo.sh --floor
```

If the temporary Python environment has expired, use Python 3.10+ to create `.venv`, install `backend/requirements.txt` and `server/requirements.txt`, and set `SENNOTT_PYTHON="$PWD/.venv/bin/python"`. The frontend needs Node 22.12+ and `npm --prefix frontend ci`. The launcher builds the UI, starts FastAPI on 18483 and Vite on 18484, and runs the Azure-read/local-write evaluator on its quarter-hour schedule. It creates a temporary server-side API key shared by FastAPI and Vite. Leave the launcher running during the demo. Ctrl-C stops its three processes. A stale evaluator is indicated in Priorities after 30 minutes.

The original walkthrough used the loopback launcher above. Docker deployment now packages the replay reader and shared policy and allowlists the replay routes. A deployment still needs its reviewed mapping metadata, derived replay index, baseline report, and feature flags; the walkthrough's private poll captures are not supplied by a clean checkout.

## Rebuild only if the local index needs preparing

With the variables above, initialize the local live-evaluator tables and rebuild the archive to the verified 8 p.m. cutoff. The first command is idempotent. The second atomically publishes the derived local index.

```sh
psql -X -v ON_ERROR_STOP=1 -h "$POSTGRES_HOST" -p "$POSTGRES_PORT" -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -f database/migrations/005_live_priorities.sql
"$SENNOTT_PYTHON" -m backend.historical_replay --azure --through 2026-12-03T01:00+00:00 \
  --data-repo ../building-observability-data --collector-log "$POSTGRES_HOST/collector.log"
```

Use the matching private reviewed room confirmations and registry described in the [Step 3 archive notes](step-3-historical-replay.md). The prepared database already retains the dated poll snapshots. For a fresh reconstruction, import the matching private audit captures with repeated `--poll-inventory PATH` options. The collector log supplies batch completion times only. It cannot reconstruct a missing device response. An unversioned quarter-aligned poll without corroborating timing evidence supplies no Offline finding. Current status cannot classify an old gap.

## Verification

The PostgreSQL/API regression deploys a device at 05:07 UTC. A range ending at 05:09 excludes the 05:09 Offline poll. A range extending past it returns evidence at 05:09 and the original 05:00 aggregation bucket. A separate sequence verifies re-confirmation and recovery within that quarter, stable identity across date filters, and suppression before deployment. The next scheduled local collection verified this on real devices. At 8:15 p.m. the collector stored 59 distinct device response times from 8:15:06.417292 through 8:15:13.477590. It stored 18 measurements in the single 8:15 quarter-hour bucket. Those collector totals cover all discovered devices. The dashboard counts mapped sixth-floor histories.

At 8:15:32 p.m., the local live evaluator had 17 fresh mapped temperatures and 29 explicitly Offline issues. Explore showed 67.82°F and 34.4% RH for room 6107 at 8:15 p.m. Those values matched a direct read of Azure PostgreSQL. The extra live Offline row was sensor 20 in room 6514. The live evaluator still receives an explicit device status for this replaced sensor. Historical Replay honors the reviewed November 10 service cutoff and excludes it from the December inventory. Treat that row as device evidence. The live service roster still needs reconciliation before operational use. Chrome also exercised the four replay filters, removal of a replacement from the list before its first documented presence, missing-hour evidence, and the February fallback. A separate disposable fixture exercised High ranking and the distinction between Not reporting and Offline. Live bounds, notifications and production services were not enabled by this walkthrough.

The focused run passed 44 backend tests, six server API tests, four replay/policy integration and episode tests, and 67 frontend tests. Frontend lint and the production UI build also passed.
