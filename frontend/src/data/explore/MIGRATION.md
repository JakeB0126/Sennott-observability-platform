# Environmental report migration checklist

Source inventory: 29 October 2026. This checklist counts distinct visualizations and supporting evidence, not only navigation tabs. `environmental_patterns.html` is deleted in the local source checkout; the complete seven-view version is preserved as `verification/thermal_zones/seven_tab_baseline.html` (SHA-256 `7f38ccca78f6d42fe563991ce9104e6358434359f2b6987803d9c2003cb1692f`). The eight-view `reports/environmental_patterns_thermal_zones.html` preserves its report-data and seven renderers unchanged, then adds thermal zones. The tracked six-view report was also read through Git: its prepared-data sections match the seven-view baseline, its first five renderers are identical, and Indoor/outdoor only adds calendar shading/legend. The older `code/report.html`, `code/report.py` and source README describe fewer views and are not the complete reference. Neither source file nor source repository is modified.

## Coverage keys

- **P**: primary Mar 1–Apr 16, 2025 and repeat Feb 20–Apr 6, 2026; 17 supported sensors / 16 rooms per period (26 sensors total). Both calendar settings. Sensor-specific complete dates; ≥54 valid minutes in all 24 hours. Two metrics: °F and % RH; differences in RH points. No arbitrary date picker.
- **R**: fixed eight shared sensors / seven rooms across P's two windows. Both calendars; dates are not matched across years.
- **S**: all 11 source seasonal rooms, Mar 1, 2025–Feb 28, 2026. Three metrics (including calculated dew point), three rules, two calendars, four day mixes, retained/masked flatlines; arbitrary selected-room intersection and verified five-room presets. Pair comparisons and four-season available history. A failed month withholds its season, never substitutes rooms/dates.
- **T**: all six zones; Main 36 sensors / 34 rooms and Matched 32 / 30 on the identical 620 hours (Feb 7–Mar 13, 2026); Longer 32 / 30 on 918 hours (Feb 3–Mar 22). March 8 excluded. Both metrics, both minute bases; display focus does not redefine cohort.

| ID | Visualization / evidence | Controls / coverage | Prepared dependency / original function | Dashboard location | Baseline | Current |
|---|---|---|---|---|---|---|
| D1 | Daily mean profiles and single-sensor quartile band | P, multi-sensor, metric | series…daily / lineChart | Daily | Complete | Complete |
| D2 | Daily omitted-week shape check and full sample support | P | statistics.daily_cv_gain, methodsSupport / shapeInsight, supportTable | Daily details | Missing | Complete |
| W1 | Day × hour actual-value heatmaps | P, shared scale across selection | series…weekly / heatmap | Weekly | Missing | Complete |
| W2 | Day × hour sensor-average deviation heatmaps | P, color mode | weekly baseline / heatmap | Weekly | Missing | Complete |
| W3 | Weekly shape check and full sample support | P | statistics.weekly_cv_gain, methodsSupport | Weekly details | Missing | Complete |
| C1 | Matched-week weekday/weekend profiles | P | comparison weekday/weekend / lineChart | Weekday versus weekend | Missing | Complete |
| C2 | Signed weekday/weekend effects, intervals and support | P, ≥4 weeks for interval | statistics, methodsSupport / intervalText | Weekday versus weekend | Missing | Complete |
| H1 | Working/outside averages and signed interval chart | P; assumed 09–17 schedule | working, statistics / intervalChart | Working hours / off-hours | Missing | Complete |
| R1 | Daily swing cross-period scatter and values table | R, effect and metric | statistics / scatter | Repeatability | Missing | Complete |
| R2 | Weekday/weekend cross-period scatter and support | R, effect and metric | statistics / scatter | Repeatability | Missing | Complete |
| R3 | Working/outside cross-period scatter and support | R, effect and metric | statistics / scatter | Repeatability | Missing | Complete |
| O1 | Indoor/outdoor daily matched timeline | P; temperature only, intersect selected rooms | weather prepared hourly outputs / weatherMatched, weatherPlot | Indoor versus outdoor | Missing | Complete |
| O2 | Indoor/outdoor hourly weekly detail | P; source seven-day windows | same dependency; unchanged full-period denominator | Indoor versus outdoor | Missing | Complete |
| O3 | Matched full-period means, coverage and exact retained dates | P; selection/calendar, independent of zoom | weatherMatched, methodsSupport | Indoor versus outdoor details | Missing | Complete |
| S1 | Available-date seasonal timeline and partial outdoor overlay | S; temperature-only overlay | prepared hourly summaries / seasonalSample, seasonTimeline | Across seasons | Partial: 2 rooms | Complete |
| S2 | Seasonal daily distributions with quartiles and weighted diamond | S; selected seasons, rooms and day mix | distributionPlot, seasonEstimate | Across seasons / Distributions | Missing; disabled | Complete |
| S3 | Typical hourly profile by season | S | seasonEstimate / lineChart | Across seasons / Profiles | Partial: 2 rooms | Complete |
| S4 | Season estimates and deterministic week-block intervals | S; pairs, verified cohort or custom selection | seasonEstimate, contrastInterval | Across seasons / Estimates | Partial: 2 rooms; no cohorts | Complete |
| S5 | Monthly support and exact used dates | S | seasonalSample / seasonalMethods | Across seasons details | Partial: 2 rooms | Complete |
| S6 | Threshold sensitivity and identical-date flatline comparison | S; preserve selected rooms | seasonalSample, seasonEstimate overrideQuality | Across seasons / Sensitivity | Missing | Complete |
| T1 | Matched zone daily profiles, balanced means and membership | T | thermal datasets…bases…zones / tzProfile, tzMembership | Thermal zones | Complete | Complete |
| T2 | Clock-hour support bars and exact date × hour matrix | T | clockCounts, dateHours / tzSupport, tzCoverageTable | Thermal zones details | Partial: matrix absent | Complete |
| T3 | Room-level weighted distributions | T, display zones, level=room | bases…rooms.quantiles / tzBoxes | Thermal zones / Distributions | Missing; disabled | Complete |
| T4 | Sensor-level weighted distributions | T, display zones, level=sensor | bases…sensors.quantiles / tzBoxes | Thermal zones / Distributions | Missing; disabled | Complete |
| T5 | Room minus contemporaneous peer-room distributions | T, zone focus; Orange unavailable | rooms.deviation / tzBoxes, tzPeerNote | Thermal zones / Peer comparison | Missing | Complete |
| T6 | Between-zone matched-hour difference matrix | T; all zones remain in matrix | balanced means / tzBetween | Thermal zones / Zone comparison | Missing | Complete |
| T7 | Identical-hour membership and exact-minute sensitivity | T; metrics/bases | main36/matched32 and observed/exact / tzSensitivity | Thermal zones / Sensitivity | Missing | Complete |

## Migration groups and verification

1. Patterns: D2, W1–W3, C1–C2, H1, R1–R3. Reuse saved series/statistics and original chart functions.
2. Outdoor: O1–O3. Keep complete shared-date masks, hourly UTC labels and full-period support.
3. Thermal: T2–T7. Use saved quantiles/deviations; do not recompute from sensor observations.
4. Seasonal: S1–S6. Remove fixture restrictions using lazy per-room prepared summaries and the report's existing selection calculations, unchanged. Avoid enumerating exponentially many custom cohorts as fixtures. No raw minute exports are bundled or processed.

Every item must be accounted for before a full-migration claim. Source-native unsupported combinations (e.g. Orange peer comparison, failed seasonal months) are evidence states, not missing implementation. Implementation restrictions must remain Partial with a specific reason. Numerical parity, interaction, accessibility, responsive and regression results will be recorded here as groups are verified.

## Completed verification

- **Coverage:** 27/27 items complete. No implementation-limited room subsets, disabled distributions, partial items or blocked migrations remain. Source-native gaps and failed support are preserved, including the absent verified four-season cohort and Orange's unavailable peer reference. Source date eligibility is not expanded.
- **Numerical parity:** 47 recorded cases in `frontend/verification/report-parity.json`. Every bundled pattern/statistic/support value, thermal summary/quantile/deviation and seasonal prepared value matches the complete source report. Representative seasonal results and outdoor selections were evaluated against the original report functions, including multi-room cohorts and alternate controls.
- **Examples:** 6104's Monday 00:00 mean is 68.834°F (all dates) versus 69.0205°F (calendar exclusion); its working/outside effect changes from 0.14429256°F to 0.17272882°F. The five-room seasonal preset has 313 common dates; Panos summer mean is 75.88339326309067°F. Room 6139's same-hour Yellow-peer departure is 4.767207°F. Missing/unsupported values remain absent.
- **Tests:** 57 frontend tests across eight files pass, covering controls, selected data changes, reset, missing support, calendar/window behavior, original-value contracts, keyboard chart values, accessible structure and Priorities regressions. Lint and production build pass; no chunk-size warnings. Axe runs in jsdom with contrast disabled; visual/focus checks complement it.
- **Browser:** all eight default views fit 1440/1280/900/390px with no page overflow or off-page controls. Seasonal distributions/sensitivity and thermal distributions/peers/matrix/sensitivity also fit at 390px using keyboard-scrollable regions. The real seasonal worker reproduces the five-room estimates and withholds unsupported autumn. Screenshots cover all eight desktop views and expanded evidence views.
- **Presentation changes:** native selectors, one measurement at a time, dedicated evidence selectors within Seasonal/Thermal, responsive chart sizing, color-contrast improvements, disclosures and explicit unsupported states. Previous/next sensor browsing remains available inside the picker. Switching to a period that excludes a selected sensor removes it with an explanation; it never silently substitutes a different room.
- **Out of scope:** Issue Detail, live API/database/ingestion, raw-data regeneration, Figma changes, deployment, commits and pushes.
