# Project context

## Implemented dashboard

Pass 1 connects React to the [room reads](../server/README.md). The [local verification record](pass-1.md) describes the archive, mappings, storage cadence and tested boundaries. The planning notes below describe the original design brief. Current local behavior and setup are in the [README](../README.md).

The opt-in [6107 winter issue replay](step-2-replay.md) is available in the local preview. The live queue uses recent collector evidence and the replay uses completed historical hours.

The [floor-wide rule policy and sensor inventory](floor-issue-policy.md) now feed the opt-in [Step 2 live evaluator](step-2-live-priorities.md). Live Priorities reads persisted episodes. The February 6107 baseline and the silent 6107 trial retain their original rules.

The local [floor-wide Historical Replay](step-3-historical-replay.md) now applies the shared rules to period-eligible sensor histories, with separate coverage, unresolved mappings and a February 6107 fallback.

Deployment support now includes `/dashboard/`, the replay reader in the API image, and the allowlisted replay routes. Live evaluation and replay require their respective environment flags, reviewed metadata, and prepared derived tables; the UI does not infer issues from missing observations. The deployment bootstrap accepts only assignments corroborated by the committed audited inventory and the existing database room. It preserves disputed assignments as unresolved. The reviewed retirement roster prevents replaced devices from appearing as current issues. Live bounds require Facilities approval; illustrative historical bounds retain their demo label.

## Purpose and user flow

Help nontechnical Sennott building managers/operators decide what needs review, understand where and when it happened, inspect evidence, and choose a verification step.

**Priorities → issue detail → matching Explore view → return with filters preserved.** Priorities uses live API data in a ranked table: priority, issue, room/zone, evidence, observed time/duration, and review status. Detail explains the observation and exact rule/comparison, annotated chart, data/mapping limitations, suggested verification step, and Open in Explore. Carry room/zone, dates and metric across the flow; if matching history is unavailable, say so.

Explore uses historical visualizations. A small Data status surface separates missing coverage, stale/API-error states and ambiguous mappings from building conditions. The proposed review workflow is New → Investigating → Action taken → Verified resolved; an action alone does not prove resolution.

## Data boundary and current decisions

The user confirmed **live API for Priorities and historical data for Explore**. This is the intended architecture; no live endpoint or deployment has been verified. The pipeline owns cleaning and processing. The UI owns presentation, context preservation, and correct handling of API loading, errors, freshness and missing values.

Expected fields are temperature, humidity, sensor_id, room number, online/offline state, and timestamps. These are field concepts, not a verified schema. Confirm exact keys/types, units, timezone, timestamp meanings, polling cadence, freshness/status semantics and handling of corrections. If timestamps are ambiguous, clarify observation time versus receipt time (observed_at / received_at concepts, not promised field names). Current readings alone cannot support duration, recurrence or persistent issue state: confirm that the pipeline/backend supplies recent history or derived issue events/aggregates so detection does not depend on a browser staying open. No endpoint or credentials are defined here. Historical HTML uses °F and % RH; that does not verify the future API's units.

The [private Pitt-owned issue-rule draft](https://docs.google.com/document/d/1D7mf8h22QPbzJj1JYiLZbBbrvs1Uu308-SR-AM8eN2A/edit) contains the proposed temperature target and numeric rule proposals for mentor review. It is pending mentor approval, not the canonical approved rule specification or a compliance standard. Keep numeric proposals there rather than duplicating them across repo files. Duration, recurrence, schedules, humidity rules, ranking, ownership and resolution evidence remain open. Review soon / Review / Monitor are proposed priority labels.

## Existing visualizations: inspected attachment

Source inspected on 2026-10-22: **environmental_patterns_thermal_zones(1).html**, title **Environmental patterns · Sensor explorer**, supplied Library attachment `libfile_1bf189f9632c8191843a602de0b86578`. Its HTML source contains eight views:

| View | Existing controls / content to preserve |
| --- | --- |
| Daily | Mean hourly profiles, variation bands and sample support |
| Weekly | Day/hour heatmaps; actual values or difference from sensor average |
| Weekday / weekend | Matched comparisons, profiles and uncertainty/support |
| Working hours | Working/outside-hours comparisons with schedule caveats |
| Repeatability | Cross-period comparisons of daily swing and signed effects |
| Indoor / outdoor | Daily full-period or hourly weekly detail; cached outdoor estimates |
| Across seasons | Temperature/RH/calculated dew point, comparison periods, sensor/cohort selection, coverage/calendar/day-mix/flatline controls, optional outdoor overlay; timeline, distributions, profiles and estimates |
| Thermal Zones | Comparison cohort, metric, minute basis, zone focus and room/sensor detail; membership, daily profiles, coverage, distributions, peer deviations and between-zone comparisons |

The first views share period/calendar and searchable sensor selection where applicable. The file is standalone HTML/CSS/SVG/JavaScript with embedded data; inspection found no external scripts or live network calls. It is an Explore reference, not the new live API implementation. It includes keyboard tab navigation, focus/tooltips and responsive styles in source; this inspection does not establish runtime or accessibility conformance.

Preserve comparison cohorts, units, weighting, support/uncertainty notes and visible gaps. Outdoor data is a cached gridded estimate, not an on-site sensor. Thermal comparisons assume historical sensor placement and timezone; the single-room Orange zone cannot support within-zone peer comparisons. Its display filters do not redefine its analysis cohort. Calculated dew point is derived, not an independent measurement.

Before integration, reconcile this attachment with its generator and source version in the data repository. Do not blindly replace validated calculations, infer a newer version from a filename, or copy embedded sensor data into this repo. React remains undecided.

## Evidence and documentation boundaries

Keep online/offline state, freshness, coverage, mapping confidence, priority and workflow status distinct. Missing observations are neither zero nor normal; absence alone does not prove offline. Show observed/updated timestamps for live information and historical windows/data-through times in Explore. Never present historical fixtures as actual live readings.

Temperature/humidity alone do not establish HVAC faults, health/compliance, occupancy or energy savings. Mockups use verified examples or clearly labeled fictional fixtures. Accessibility and missing-data behavior are iterative design/implementation checks, not a separate upfront acceptance document.

Use [building-observability-data](https://github.com/JakeB0126/building-observability-data) for historical data, reports and past decisions rather than duplicating a decision log here. Existing provenance pointers: [report source](https://github.com/JakeB0126/building-observability-data/blob/main/second-pass-analysis-and-reports/code/report.html), [generated report](https://github.com/JakeB0126/building-observability-data/blob/main/second-pass-analysis-and-reports/reports/environmental_patterns.html), and [findings document](https://docs.google.com/document/d/1S4MNsOrfVYah9TJe4gUN0GolT1Sf0_naxvc1hKIOh0E/edit). They are historical references, not claims that main matches the inspected attachment.

Keep confirmed API details and reviewed rule decisions concise as they become available. [DOE operations support guidance](https://www.energy.gov/cmei/femp/operations-support-energy-management-information-systems) informs the separation of prioritization, diagnosis, action and verification; it does not set this project's thresholds.
