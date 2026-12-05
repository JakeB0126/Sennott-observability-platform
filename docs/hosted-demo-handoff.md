# Hosted demo handoff

[**Open the Sennott Observability Platform**](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/)

The Azure dashboard is the handoff. **You do not need a local checkout or Jake's Mac to view it.** It is a read-only tool for reviewing conditions and sensor evidence on the sixth floor of Sennott Square. All times shown below are Pittsburgh time.

## Three-view walkthrough

1. **[Live Priorities](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/priorities).** Open an issue to see what triggered it, which room and sensor it affects, and the latest supporting evidence. Expand **Coverage and unsupported checks** if you expected a check that is absent. This is an issues-only view. If the service reports monitoring unavailable or stale, that does not mean all rooms are healthy.
2. **[Explore](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/explore).** Select **6107** on the map or in the directory. Check its most recent stored temperature, humidity, timestamp, and freshness. Open **View room history** and apply a date range to inspect the original 15-minute readings. February 1, 2026 is a useful archived example. Missing readings are gaps, not zeros.
3. **[Historical Replay](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/priorities/replay).** Start with December 1, 2026 at **6 p.m.** through December 2 at **6 p.m.** Select a room and issue type, then open a row to see the evidence. The examples below were checked on the hosted dashboard. They describe the archive, not current building conditions. At handoff verification the hosted default showed 39 eligible sensor histories, with temperatures from 15 sensors in 14 rooms.

| Replay example | What to look for |
| --- | --- |
| **6127 · Temperature outside bounds** | The readings exceed the replay-only **77°F** upper limit for 57 quarters, recorded as one episode. The first supporting quarter began December 1 at **10:30 p.m.** Move Start to midnight to see the display clip without losing the known start. |
| **6107 · Temperature deviation** | The hosted detail shows **13 supporting hours** with differences greater than **1°F**, and marks a gap in evidence. The local verification had 23 matched hours, with no qualifying comparison for December 2, **4–5 a.m.**. |

For an offline example, use any **Sensor offline** issue in Live Priorities and inspect its collector timestamp. The historical offline batch described in the original local walkthrough was prepared separately; do not assume the hosted archive has the same poll coverage.

The separate [February 6107 baseline](https://cs1980capstonet13.swedencentral.cloudapp.azure.com/dashboard/priorities/replay/6107) is an optional historical comparison. Its original two-hour rule and threshold differ from floor-wide Replay; its episode count should not be compared directly with the newer rule.

## What the dashboard does and does not say

- **Outside bounds** ranks above deviation, Offline, and Not reporting. Live bounds need a Facilities-approved schedule. The replay's example numbers are not live limits or compliance guidance.
- **Deviation** means a qualified hourly measurement differs from the room-model estimate. It is a review prompt, not a diagnosis. Only 6105 (summer and winter) and 6107 (winter) have verified room models in the platform.
- **Offline** requires explicit device evidence. **Not reporting** requires an expected reading that did not arrive as a fresh valid reading. Unsupported, unmapped, or not-yet-installed devices do not get an invented status.

See [Dashboard integration](dashboard-integration.md) for evidence and rule details and [Model development](model-development.md) for the technical study. The study does not establish an all-room 1°F guarantee or authorize removing sensors.

## Optional: local reproduction for maintainers

Use [the root README](../README.md#optional-run-or-verify-locally) for clean-checkout checks and local setup. Reproducing the real-data preview requires a prepared PostgreSQL database and authorized access to the data sources. Replay additionally needs the reviewed service registry, derived index, and feature flag; a clean clone does not bundle private data, archived poll captures, or credentials. Keep rebuilds scoped to the intended development database.

The [original local walkthrough and verification record](https://github.com/JakeB0126/Sennott-observability-platform/blob/e4eafaa6ffdd8a59b8840871eb9d2ddb4ac70594/docs/step-4-mentor-handoff.md) preserves the prepared Mac's environment and reproduction steps. Those steps are not required to open the hosted dashboard.
