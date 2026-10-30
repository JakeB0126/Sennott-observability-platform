# Explore source mapping and prepared historical assets

Explore now covers all **27 visualization/evidence items across eight analyses** in the reconciled environmental report. See the [migration checklist](MIGRATION.md) for each item, controls, eligible rooms/windows, dependencies, baseline status and final status. These are historical outputs, not synthetic sensor readings or live data. Issue Detail remains separate and unimplemented.

## Reconciled source versions

- The local source checkout has `second-pass-analysis-and-reports/reports/environmental_patterns.html` deleted. Its tracked HEAD version was inspected read-only through Git: six views, SHA-256 `3f6deff3032cfdb851288ba7acb98836cbd154195b38d3e934da345ff613db71`.
- The complete seven-view report is saved at `second-pass-analysis-and-reports/verification/thermal_zones/seven_tab_baseline.html`, SHA-256 `7f38ccca78f6d42fe563991ce9104e6358434359f2b6987803d9c2003cb1692f`. All eight prepared-data sections from the six-view report are identical. The first five renderers are identical; Indoor/outdoor adds calendar shading/legend, with the same matching and numerical data.
- [`environmental_patterns_thermal_zones.html`](https://github.com/JakeB0126/building-observability-data/blob/cfd4caf85f7b3c380e42ecbd89cda3403331c4ba/environmental_patterns_thermal_zones.html) is the reconciled eight-view reference. Its local Git blob is `4b3ed5d3846a6510c32a97b8d129880979f05800`, SHA-256 `afd69b215950daa7d155d346f971418643a4646a868770e98e44bf11a312cc08`. The thermal builder verifies that the seven-view report-data and renderers are unchanged.
- The source `code/report.html`, `code/report.py` and README are older than the complete seasonal/thermal report. They were inspected alongside `patterns.py`, `weather.py`, thermal builder/readme and saved output schemas; they were not run to regenerate data.

No source-analysis repository files were changed. No raw minute exports, whole HTML report or analysis pipeline were copied into this frontend.

## Reuse map

| Dashboard location | Reused original functions / outputs | Preserved coverage and controls |
|---|---|---|
| Daily patterns | `series…daily`, statistics, methodsSupport; `lineChart`, `shapeInsight`, `supportTable` | Both 17-sensor/16-room periods, both metrics/calendars, all eligible multi-selections; single-sensor quartiles, omitted-week shape checks and exact dates. |
| Weekly patterns | `series…weekly`, baseline/statistics/support; `heatmap`, `heatColor` | Actual or sensor-average difference; shared scales across selected sensors; fewer than three dates remains gray/unavailable. |
| Weekday versus weekend | `comparison`, supplied signed effects and bootstrap intervals; `lineChart` | Same qualifying calendar weeks, equal week weights; limited/no-support states; all P cohorts/calendars/metrics. |
| Working hours / off-hours | `working`, supplied statistics; `intervalChart` | Same paired weekdays, assumed 09:00–17:00 versus the other 16 hours; no interval below four weeks. |
| Repeatability | `shared`, both periods' statistics; `scatter` | Eight fixed sensors/seven rooms; daily swing, weekday/weekend and working/outside effects; both metrics/calendars. Crosses distinguish limited support. |
| Indoor versus outdoor | Prepared weather/indoor hourly outputs; `weatherMatched`, `weatherPlot`, original daily/full-period summary logic | All eligible rooms and both periods; multi-room complete-date intersection; daily or source seven-day hourly windows; full-period denominator remains fixed under zoom. Cached weather and original UTC joins are preserved. |
| Across seasons | Prepared per-room hourly summaries; unchanged `seasonalSample`, `daySelection`, `dayEstimate`, `seasonEstimate`, `contrastInterval`, `quantile`; adapted `seasonTimeline`, `distributionPlot`, `lineChart` | All 11 source rooms and arbitrary selected subsets; verified cohorts; all metrics/rules/calendars/day mixes/flatline settings, both pairs and four-season available history; distributions, profiles, estimates, exact support and sensitivities. |
| Thermal zones | All saved `thermal-zone-data` summaries/support; `tzProfile`, `tzSupport`, `tzBoxes`, `tzBetween`, membership/coverage/sensitivity logic | Three cohorts, both metrics/bases, all zones; room/sensor distributions, contemporaneous peer deviations, full difference matrix, exact support and membership/minute sensitivity. |

## Architecture and asset size

`patterns/` splits the report's prepared profiles/statistics/support into four period/calendar assets. `weather/` splits its aligned hourly cache by period. `seasonal/` loads only the selected rooms (11 files, about 480–493 kB each uncompressed) plus its catalog. `thermal.json` contains saved weighted summaries, not raw hourly room observations. The old two-room seasonal fixture copies and duplicate Daily-only data were removed.

This carries the report's full eligible coverage rather than reducing it to examples. Total prepared JSON is about 7.4 MB uncompressed across all analyses; a selected seasonal room loads about 143–160 kB gzipped. All rooms together remain available. Each production chunk is below 500 kB uncompressed. No arbitrary-period picker or fabricated room eligibility is introduced.

The original seasonal browser calculations are reused **unchanged** in `source/seasonalCalculations.js`, isolated behind a worker so changing a cohort does not block controls. They select/intersect already prepared hourly summaries and calculate the same report estimates/intervals; they do not clean, remap, resample or process raw sensor data. This supersedes the earlier bounded fixture-only implementation. A failed room asset/worker shows an error and retry, never a substitute room. Results from obsolete selections are discarded. Presentation-only switches do not rerun interval calculations.

React owns navigation, filters, cards, evidence tables and disclosures. Existing SVG chart geometry/encodings are adapted to responsive widths and shared styles. Changes to chart code are presentation: readable labels, keyboard value navigation, explicit roles, and contrast-aware matrix text. No new chart library or embedded report iframe is used. Source precision, units, ordering, gaps, sample gates, quantiles and uncertainty calculations are retained.

`frontend/scripts/capture-report-assets.mjs` accepts the reconciled report explicitly, verifies its hash and extracts prepared assets only. `frontend/scripts/verify-report-parity.mjs` compares them with the original report and its seven-tab baseline. Neither script invokes source generators or modifies the source repository. Numerical evidence is recorded in [report-parity.json](../../../verification/report-parity.json).

## Evidence boundaries

- Patterns use sensor-specific complete dates. Multiple selected curves are not automatically date-matched. Daily bands are middle 50% ranges, not confidence intervals. Shape checks are exploratory, not forecasts.
- Outdoor comparisons intersect all selected sensors and weather into complete 24-hour dates. Missing values break lines. Hourly indoor means and outdoor hour-start estimates retain their distinct meanings. The table always summarizes the whole selected period, even during weekly zoom. ERA5-Land is a regional cache, not an on-site sensor.
- Seasonal support is rechecked on the exact selected room intersection. Failed months withhold seasons. Four-season history is available, but no verified four-season cohort passes. Standard 5:2 mixing changes the weighted estimate, not the observed daily distribution. Matched flatline sensitivities compare retained/masked values on identical masked-qualified dates. Dew point is a previously derived estimate, not a new sensor reading.
- Thermal display filters never redefine the cohort. Main and Matched retain identical 620 hours; Longer uses 918. Exact-minute sensitivity retains the same hours even below 54 simultaneous minutes. Rooms and clock hours are equally weighted. Orange's single room has no peer comparison; it is not rendered as zero. The matrix always retains all six zones.
- Date strings, source UTC joins and timezone/DST exclusions remain intact. Historical placement and source-clock interpretation caveats remain visible. Calendar/schedule assumptions are not occupancy evidence. No HVAC diagnosis, safety/compliance or savings claim is made.

## Verification scope

47 source-parity cases compare every bundled prepared value and representative original-function results, including all seasonal rooms, metrics, rules, day mixes, calendars, flatline settings, custom/full cohorts and supported/unsupported comparisons. Tests cover chart encodings, gaps, functional controls, keyboard value inspection, accessibility structure, evidence states and Priorities navigation. Browser checks include real worker results and 1440/1280/900/390px layouts. This is representative interaction testing plus full prepared-value equality, not an exhaustive browser test of every possible subset.
