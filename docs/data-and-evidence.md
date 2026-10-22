# Data and evidence

## Canonical sources and version reconciliation

Sensor data and source analyses remain in [building-observability-data](https://github.com/JakeB0126/building-observability-data). Do not copy raw exports into this repository or modify source mappings, resampling, or calculations as part of dashboard presentation work.

The project handoff identifies the main-branch baseline as a six-view, Python-generated offline HTML/CSS/SVG/JavaScript visualizer, not React:
- [Source report.html](https://github.com/JakeB0126/building-observability-data/blob/main/second-pass-analysis-and-reports/code/report.html)
- [Generated environmental_patterns.html](https://github.com/JakeB0126/building-observability-data/blob/main/second-pass-analysis-and-reports/reports/environmental_patterns.html)

The [newer findings document](https://docs.google.com/document/d/1S4MNsOrfVYah9TJe4gUN0GolT1Sf0_naxvc1hKIOh0E/edit) describes seasonal and thermal-zone additions in newer attachments/local files that have not yet been recovered. These links are provenance pointers from the project handoff, not a claim that this setup task revalidated their contents.

**Before integration:** recover the latest files, compare them with main, identify the generating source and source-data window, and record verified paths/commit or artifact identity, views, units, timezone, mappings, and calculation behavior. Resolve discrepancies before choosing what to integrate. Preserve validated calculations and avoid an unnecessary rewrite.

## Evidence rules

- Explicitly label historical/batch data and show the actual data-through timestamp, observation window, units, and timezone. No live-monitoring claim.
- An issue must identify its source metric, location, exact rule/comparison, time/duration, and supporting chart. Reference the source version and any derivation.
- Keep coverage and mapping confidence visible and separate from priority/severity. Unknown coverage is not normal. Missing exports do not establish that a sensor is offline.
- Temperature/humidity alone do not establish HVAC faults, health/compliance, occupancy, or energy savings. Use observations and verification steps, not unsupported diagnoses.
- Operator-approved thresholds, duration/recurrence rules, schedules, and ownership are pending. Do not substitute generic comfort ranges as approved rules.
- Mockups must use verified historical examples or conspicuously labeled fictional fixtures. Never fabricate an observed event or a data-through date.

## Later documentation

After reconciliation, create a compact data contract for actual fields, units, timestamps, identifiers, provenance, coverage, and mapping confidence. After operator agreement, document issue-rule definitions with examples, exclusions, and verification criteria. Until then, keep uncertainty explicit rather than filling gaps with assumptions.
