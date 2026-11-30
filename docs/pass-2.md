# Explore floor map

The React Explore route reads the existing [Pass 1 room API](../server/README.md).
Latest shows the latest stored value per sensor. Historical requests a
floor-wide snapshot at the selected instant. Its room charts use a separate
Pittsburgh date range, converted to a half-open UTC interval. Each chart uses
the full time axis and breaks at absent 15-minute buckets and null values for
that measurement. Singleton samples remain visible as dots.

The directory and SVG open the same room detail. Arrow keys move focus around
the plan and Enter or Space opens a room. The narrow layout uses a modal drawer.
Multiple histories initially display a sensor count. Opening a room selects the
first sensor in API ID order, and the selector can switch to any other history.
Map tooltips identify the sensor behind each displayed value. Last reported
connectivity carries its poll time. Historical views show connectivity as unknown.
Temperature classifications await approved range and near-limit rules.

## Geometry reconciliation

The local inputs in `~/Downloads/building-observability/` were:

| Input | SHA-256 |
| --- | --- |
| `config/buildings/sennott_square/floor6_geometry.json` | `a9b601e6b51ba567518a04fc542e8d12a35eda1c01f104ee368cca86a2ef1be0` |
| `img/6th SENSQ floorplan - Labeled.pdf` | `a0db2817493a218ef93505560c3b99a5f245d64f7af6d96432b0c344c238cf40` |

The plan digest matches the geometry's declared source. The rendered PDF was
inspected and all 88 unique numbered label centers were checked against their
source polygons. The app stores simplified integer-coordinate room polygons,
the perimeter, numeric IDs and label placements. Room 6135 has a label marker
at the PDF position because the geometry source flags its polygon as merged
with surrounding corridors. Its individual boundary remains unverified.

All 43 [mapped room IDs](pass-1.md) match the plan by exact string. The following
45 additional numbered spaces have no mapped sensor in the local database:

```text
6091 6106 6108 6109 6115 6116 6123 6125 6135 6137 6146
6150 6204 6206 6207 6213 6311 6312 6323 6401 6403 6404
6406 6407 6409 6410 6411 6413 6414 6415 6416 6425 6501
6502 6504 6505 6506 6508 6509 6510 6511 6516 6804 6805
6806
```

Rooms without readings remain selectable. A future sixth-floor API room with no
matching shape appears in the directory with “No outline”. Fifth-floor IDs are
excluded. The map does not identify current device installations.

## Local verification

The compiled dashboard was exercised in Chrome against FastAPI and the local
PostgreSQL archive. Checks covered 6205 and 6419, plan-only 6091, both sensors in
6329, the 13:29/13:30 Pittsburgh snapshot boundary on September 17, 2024, an
empty historical date, keyboard navigation, a 390px modal drawer, service
loading, error recovery, and returning to Priorities. A browser configured for
Tokyo still displayed Pittsburgh time and requested UTC boundaries. An isolated
PostgreSQL database supplied fresh measurements and explicit connectivity
reports. Production ingestion, current installations and surveyed dimensions
were not verified.
