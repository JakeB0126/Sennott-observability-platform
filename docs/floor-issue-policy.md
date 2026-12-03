# Floor-wide issue policy · Step 1

[Per-sensor coverage table](floor-issue-inventory.md) · [Shared evaluator](../backend/floor_issue_policy.py) · [Boundary and lifecycle tests](../backend/test_floor_issue_policy.py)

## Demo window and evidence

Use **December 1 at 6 p.m. through December 2 at 6 p.m., 2026**, Pittsburgh time, end exclusive. This was the newest complete 24-hour window at audit time. Azure PostgreSQL held 1,631 valid temperature buckets from 17 mapped sensors across 16 of 43 rooms. Sixteen sensors had 96/96 quarters and room 6107 had 95/96. Both 6329 devices reported. December 1 midnight to midnight had the same room breadth and 1,632 buckets. The earlier December 1–2 report had 39 of 40 matched 6107 hours; extending its original window through 6 p.m. gave 41 of 42.

| Issue | What the newer window supports |
|---|---|
| Temperature outside bounds | Fresh-at-the-time replay of mapped quarter-hours. As an explicitly demo-only seasonal entry, the existing illustrative 63–77°F band covering these dates gives 57 outside readings. These are readings, not 57 incidents. Facilities has supplied neither an approved band nor approved season dates. |
| Temperature deviation | 6107 had 24 peer estimates and 23 matched hours. The single missing target hour ended Dec 2 at 5 a.m. Thirteen matched hours exceeded 1°F, forming two contiguous runs within this window. 6105 had peer estimates for all 24 hours but zero qualified target hours. |
| Sensor offline | The local collector's Dec 2, 6 p.m. snapshot explicitly reported 29 mapped devices offline and 17 online. One mapped device had no explicit status. These are device responses, including separate replacement histories. Azure stores measurements; the local collector overwrites its last poll. The end-of-window snapshot cannot reconstruct earlier offline episodes. |
| Not reporting | Temperature gaps are observable. Historical expectations for individual devices and poll attempts over the window are unavailable. A replacement history or a missing quarter alone cannot establish this issue. The current queue can use an independently evidenced expectation for a particular device and slot. |

Only the packaged **6105** target (supported summer and winter) and **6107** target (winter evidence only) qualify for the new deviation rule. The remaining rooms may support bounds and status checks when evidence permits. They have no verified platform prediction head. Both supported models exclude every target-room history from their predictors.

**February 6107 remains the verified fallback.** The original report still has 672 estimates, 529 matches, 143 missing target hours and three two-hour-or-longer episodes under its development-derived 1.271019°F cutoff. The December counts above use the new first-hour, strictly-greater-than-1°F rule. Both are retrospective reconstructions. The silent trial uses its own unchanged immutable records. [Original replay](step-2-replay.md)

## Evaluation contract

Both future views can call the same pure functions. They accept evidence from one mapped sixth-floor sensor at a time. Live calls supply observations actually available at evaluation time. Replay advances an as-of clock in evidence order. When ingestion timestamps are absent, historical quarters become eligible at bucket close and completed-hour aggregates at hour close, under a documented retrospective assumption. Polls need their own timestamped evidence. All comparisons use aware instants; only seasonal date selection uses Pittsburgh local time.

| Rule and rank | Opens or updates | Clears on evidence |
|---|---|---|
| **Temperature outside bounds · High** | First valid, fresh quarter strictly below the lower limit or above the upper limit. Select the season by the bucket’s Pittsburgh date. Both endpoints are in range. | First fresh valid reading within that reading’s effective limits. |
| **Temperature deviation · Review** | First qualified completed hour with absolute measured minus estimated temperature **>1°F**. Match room, exact target identity, frozen model version, supported season and identical exclusive hour end. Both values must be available. | Qualified matched absolute deviation ≤1°F. |
| **Sensor offline · Review** | Recent explicit false collector response for this sensor. | Recent explicit true collector response. A temperature reading alone cannot confirm connectivity. |
| **Not reporting · Review** | A reading is expected for this sensor and slot, and a fresh valid temperature is missing. An explicit offline result takes precedence over this availability row. | Fresh valid temperature, or supersession by explicit offline. Supersession is not evidence of sensor recovery. |

Freshness follows the current dashboard convention: at the as-of time, the current UTC quarter and immediately preceding quarter are eligible when visible. Temperature must be finite and in the existing physical data-validity range of −40 to 185°F. The measurement pipeline supplies the four distinct aligned valid quarters in the completed hour; the evaluator checks qualification and the hour join. Each sensor history keeps its own identity. Bounds and deviation can both be present when each has evidence. Within a rank, more recent evidence comes first, then room, sensor and rule provide deterministic ties.

**Configuration.** The default schedule is empty. A season entry contains explicit inclusive start and exclusive end local dates and lower and upper Fahrenheit values. Entries can span New Year. Gaps leave the rule unavailable; overlaps and invalid bounds are rejected. A demo schedule is honored only in replay. A live-capable schedule requires a Facilities approval reference covering both the dates and the limits. Step 1 supplies no such schedule. A reference records authorization obtained outside the software.

For example, an operator can pass this **demo-only** JSON to `Bounds.from_file(path)`. The dates and temperatures here are illustrative. No production configuration is loaded by either view.

```json
{"scope":"demo","seasons":[{"start":"2026-12-01","end":"2027-03-01","low_f":63,"high_f":77}]}
```

A reviewed configuration uses `scope: facilities_approved` and a nonempty `facilities_reference`.

**One row per ongoing issue.** Keep state per mode/run, policy version, room, target sensor and rule. Use the triggering evidence-slot timestamp as the episode start and identity suffix. Update the same row each consecutive qualifying slot, retaining its start and replacing the latest evidence. Duplicate or older slots are idempotent. Feed the reducer quarter slots for bounds/connectivity/availability and exclusive hour ends for deviation. A missing or unqualified slot ends continuity with unknown outcome. It cannot establish recovery or extend duration. A later qualifying slot starts a new observed episode. For a replay starting mid-episode, label the duration as observed within the window. Refreshing a page provides no additional observation.

## Inputs and Step 2 decisions

- Mappings come from the neighboring data repo's `metadata/phase2_sensor_registry_20261118.csv` and the corrected manifest selected by `1-minute-interval-data/master/current_phase2_dataset.json`. The importer checks names, assignments, status, confidence and provenance against that manifest. The audit separately verifies the private deployment inputs against `analyses/phase-2/data-correction-2026-11-18/evidence/{preferred_registry,room_confirmations}.json`. These inputs are available in the local checkout. [Source paths and hashes](pass-1.md)
- Reproduce the table using the existing preview’s local PostgreSQL variables and unlocked read-only Azure SSH identity: `python backend/audit_floor_coverage.py ../building-observability-data 2026-12-02T23:00+00:00`. The temperature window is fixed. The collector-status column always reflects the latest available local poll at the time of the run.
- Facilities needs to supply the seasonal bounds, effective Pittsburgh dates, applicable rooms and approval reference before live temperature bounds checks can be enabled. If different room classes require different schedules, callers must select the approved schedule for the room.
- Agree on an effective-dated expected-device roster or a documented positive expectation per poll. Decide whether to retain timestamped connectivity/expectation history for future replay. Without it, historical offline and availability coverage remains limited.
- This implementation assigns **Review** to Not reporting, matching the existing availability queue. The requested ranking fixes High for bounds and equal Review for deviation and offline. Confirm the availability label and within-rank tie ordering for presentation. Treat deviations as review candidates; prospective accuracy and verified incident labels remain separate questions.
