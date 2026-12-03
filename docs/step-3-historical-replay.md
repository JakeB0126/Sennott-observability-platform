# Floor-wide Historical Replay

The [Step 4 handoff](step-4-mentor-handoff.md) gives the current launcher, cutoff and verified poll timing. The examples and original snapshot below record Step 3.

Open [the local replay](http://127.0.0.1:18484/priorities/replay). The initial selection runs from December 1 at 6 p.m. through December 2 at 6 p.m. Pittsburgh time, end exclusive. The separate [February 6107 baseline](http://127.0.0.1:18484/priorities/replay/6107) still reads the original stored report and uses its original threshold and two-hour rule.

## Handoff examples

| Selection in Pittsburgh time | Verified result |
|---|---|
| Default 24 hours | 45 eligible mapped histories across 43 rooms. 17 sensors in 16 rooms supplied 1,631 usable quarters. Nine unresolved identities had evidence of presence by this period and appear in separate diagnostics. |
| Default, room 6127, sensor 34 | 57 quarters exceeded the demo upper limit of 77°F, forming one High episode. Its first positive bucket began Dec 1 at 10:30 p.m. Changing Start to Dec 2 at midnight clips the visible interval and preserves both ID and known start. |
| Default, room 6107, sensor 16 | 23 qualified matched hours. Thirteen differed by more than 1°F. The missing 4–5 a.m. measurement on Dec 2 leaves one Review episode with an evidence gap. Recovery requires a newer qualified comparison within 1°F. |
| Nov 5, 2025, noon–1:15 p.m.; then extend End to 2 p.m. | Room 6514's H5110 replacement (#40) first appears at 1:15 p.m. It enters the sensor filter and contributes three of three eligible quarters after extending the selection. |
| Oct 3, 2024, 4:45–5 p.m., room 6423 | The archive lacks an immediately preceding clear bucket for the observed breach. The episode reads **Already in progress**, with the time of first supporting evidence. |
| Dec 2, 2026, 6–6:15 p.m. | The archived 6 p.m. collector batch supports 45 mapped connectivity checks, including 28 explicitly offline. Seventeen reporting checks had fresh temperature; offline precedence withheld the other reporting checks. The same poll supplies zero checks in the preceding 24-hour demo. |

Select **Coverage and unsupported checks** for measured quarters, applicable bounds, eligible/matched model hours and period-specific poll/expectation evidence. High sorts before Review. Within a priority, the most recent evidence sorts first. Room, sensor and issue filters operate on the selected inventory. Period changes retain valid filter selections.

## Eligibility and issue evidence

- The reviewed registry supplies confirmed and supported individual-room assignments. The index excludes floor five and legacy 5390, and never assigns an unresolved sensor to a candidate room. An eligible history needs dated presence before the end of the range and cannot be past a documented service end. The first reliable aligned stored temperature **or humidity** can establish presence. A dated discovery or expectation can establish an earlier presence. The coverage table identifies the basis. A gap alone cannot establish removal or a reporting expectation.
- The private November 9, 2026 confirmation identifies replaced devices H5100-5196 in 6514 and H5100-1F17 in 6317. Starting November 10 these two histories are excluded from room service. This is the day after their documented confirmation, a conservative upper bound on service. Their exact removal times are unknown. Preserve their earlier history separately from the successors. The local `floor_replay.service` table can supply sourced deployment and retirement times if more precise evidence is obtained.
- The High rule uses each measured quarter's Pittsburgh date. In this snapshot, no Facilities-approved schedule was supplied. The replay-only illustration uses 65–79°F from May through September and 63–77°F from October through April. The limits are inclusive. Selecting a configured schedule evaluates only its effective dates. The live configuration is untouched.
- Hourly checks reuse the verified 6105 and 6107 heads, artifact hashes, target exclusion and Step 2 qualification. An estimate reconstructs the same completed hour as the independent four-quarter target mean. Unsupported targets, unsupported seasons and missing comparisons have no deviation result. 6105 supports winter and summer; 6107 has winter target evidence only. These retrospective estimates have no prospective issuance claim.
- Offline requires an explicit dated poll in the selected period. Not reporting requires a period discovery/poll or an effective positive expectation. A stored temperature alone does not retrospectively establish an ongoing expectation. The build can retain genuine PostgreSQL inventory snapshots in `floor_replay.poll`; a newly read current status can only apply at its own timestamp. The Azure measurement archive has no longitudinal poll ledger. The December audit snapshots provide limited connectivity evidence at 6 and 6:45 p.m. The default selection ends before both.
- Each canonical episode belongs to a sensor and rule, with the first supporting slot in the archive as its identity suffix. The builder processes the history before any display filters. Only a newer clear check recovers an episode. The API limits displayed evidence and recovery to checks available by the selected end. It clips the visible interval and reports the count of supporting slots; the interval may contain gaps. Earlier unresolved temperature episodes with zero positive checks in the selection appear separately. Historical offline and reporting rows require positive evidence inside the selection.

## Local index and API

The builder reads local PostgreSQL and optionally the existing read-only Azure adapter. For each identity, Azure supplies valid temperatures from its first valid temperature onward. Earlier local-only readings and devices missing from Azure retain local archive coverage. It never fills holes in an Azure interval with a contemporary local reading. The original measurement, live-priority, prediction and trial tables are read-only to this workflow. The builder writes only the dedicated replay schema and transaction-local staging table. Each rebuild publishes atomically. IDs are stable across date filters for a given archive and rule schedule. A source correction or policy change can change the reconstructed history.

On the configured Mac, with the existing preview's `POSTGRES_*` variables (local Unix socket), unlocked `SENNOTT_AZURE_IDENTITY`, and backend/server Python environment:

```sh
python -m backend.historical_replay --azure --data-repo ../building-observability-data \
  --through 2026-12-03T00:00+00:00
```

The prepared snapshot ends December 2 at 7 p.m. Pittsburgh time. The reviewed room-series evidence and its matching private confirmation file must be present in the local data checkout and original evidence location. Existing replay polls survive rebuilds. On a fresh database the optional repeatable `--poll-inventory PATH` imports an independently verified historical PostgreSQL snapshot with a `local` array of sensor ID, name, last poll time and explicit reported-online fields. The handoff used the December 1–2 floor audit capture and genuine raw poll rows retained by the Step 2 Azure audit. These private captures are local-only. Without them, historical poll coverage is unavailable for those slots.

`GET /api/replays/floor?start=...&end=...` requires the existing API key and `SENNOTT_REPLAY_DEMO=1`. Use offset-aware timestamps and a positive range of at most 31 Pittsburgh days. The response includes the frozen cutoff, eligible mapped sensors, separate unresolved identities, per-rule coverage, and episodes with their first supporting slot, known-start flag, clipped interval, latest evidence, gap indicator and confirmed recovery where available. The browser uses same-origin requests. The original `GET /api/replays/6107-winter` remains available.

To restart the separate loopback preview, set the same server-side API key for Vite and FastAPI, `SENNOTT_REPLAY_DEMO=1` and `SENNOTT_API_ORIGIN=http://127.0.0.1:18483`. Start `python -m uvicorn server.main:app --host 127.0.0.1 --port 18483` from the repo root. Build and serve the separate UI artifact:

```sh
npm --prefix frontend run build -- --outDir /private/tmp/sennott-step3-dist
npm --prefix frontend run preview -- --host 127.0.0.1 --port 18484 --strictPort --outDir /private/tmp/sennott-step3-dist
```

**Verification.** Chrome, the authenticated same-origin API and local PostgreSQL agreed on the default counts and episode evidence. The browser checks exercised all four filters, a mid-window first reading, clipped known and unknown starts, an unqualified hour, an old gap without status evidence, and the February fallback. An isolated PostgreSQL/API test checked exactly 1°F versus a first breach above 1°F, recovery after a gap, explicit period polls, a future deployment, and fifth-floor exclusion. Ongoing prospective accuracy, incident labels, exact installation/removal dates and continuous historical poll expectations remain unverified.
