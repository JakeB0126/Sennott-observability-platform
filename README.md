# Sennott observability platform

A planned dashboard for nontechnical Sennott building managers: review current environmental issues, inspect historical patterns, and decide what to verify next.

**Current implementation:** the shared application layout, Priorities and Explore frontend in [`frontend/`](frontend/), using React, JavaScript, Vite and CSS Modules. Priorities uses clearly fictional local fixtures. Explore uses prepared historical report outputs, with all eight report analyses and their distributions, comparisons and evidence views implemented. **Issue Detail was checked and is absent**; its existing unavailable links are preserved.

**Intended architecture:** live API outputs for Priorities; historical data for Explore. All frontend flows will be built before real API integration, which comes last. The pipeline owns cleaning and processing. The backend, PostgreSQL schema, ingestion and API-key-protected FastAPI service are now included from the backend branch. The frontend remains on local fixtures/prepared historical assets; no live API connection or deployed endpoint has been verified.

- [Project context](docs/project-context.md): canonical app brief, data boundary, inspected visualizer, and open decisions.
- [Figma playbook](design/Figma.md): design workflow and evidence boundaries.
- [Agent instructions](AGENTS.md): scope and completion expectations.

[building-observability-data](https://github.com/JakeB0126/building-observability-data) remains the reference for historical data, reports, analyses and past decisions. This repo governs the app's content and behavior; [Figma](https://www.figma.com/design/L48gr6oyEdFr8zBYv88DQQ?node-id=0-1) governs visual design, with no automatic sync implied. The context and playbook documents include earlier planning statements; this README records the implemented frontend scope and selected stack.

## Run locally

Use Node.js **22.12+** (or a newer supported release) and npm. From this repository:

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://127.0.0.1:5173/priorities`. `/` also opens Priorities. The dev server binds to loopback only. Fonts and the exact two Figma SVG icons are bundled locally; there are no remote font/image requests or application data requests. Vite uses its normal local development connection for hot reload.

```sh
npm test             # Unit, component, keyboard and accessibility-structure tests
npm run test:watch   # Watch tests during development
npm run lint         # JavaScript / React Hooks checks
npm run build        # Production assets in frontend/dist/
npm run preview      # Inspect that local build (normally port 4173)
```

## Frontend organization

| Path | Responsibility |
| --- | --- |
| `frontend/src/app/` | Entry point, route boundary and shared app layout |
| `frontend/src/features/explore/` | Eight historical analyses, adapters, source-derived chart renderers and tests |
| `frontend/src/data/explore/` | Complete eligible report coverage, lazy historical assets, source mapping and migration checklist |
| `frontend/src/features/priorities/` | Page, table/row, filters, local loading hook, selection/sorting logic and feature tests |
| `frontend/src/components/ui/` | Reusable button, search input, select, status badge and state panel |
| `frontend/src/mocks/` | Seven stable fictional records, fixed snapshot metadata and development scenarios |
| `frontend/src/styles/` | Shared Figma color/spacing tokens and global typography/focus styles |
| `frontend/src/assets/` | Exact Figma search and chevron SVGs, downloaded for local use |
| `frontend/src/utils/` | Measurement/time formatting and tests |
| `frontend/src/test/` | Shared test setup |

Feature-specific code stays with its feature. No application data is embedded in presentation components. The mock module is an internal frontend fixture shape, **not** a promised backend schema.

## What works

- Case-insensitive room/sensor search, priority and issue-type filters used together, result counts, no-match recovery and clearing all filters.
- Priority sort in either direction using supplied fixture priority order; ties keep their fixture order. There is no threshold evaluation or production ranking algorithm.
- Distinct missing readings, stale last-known readings, insufficient history, sensor Online/Offline state and page refresh metadata. Null readings stay missing; durations are supplied text and never inferred across gaps.
- Fixed illustrative snapshot: **22 October 2026, 10:42 AM Eastern Time**. Reading ages are relative to this snapshot, not today's clock. The planned ten-minute refresh is informational; the page does not poll or claim live updates.
- Keyboard-operable native inputs/selects/sort, skip link, focus treatment, semantic table and status announcements. Clearing filters returns focus to the search field.
- Priorities and Explore navigation works without discarding Priorities filters. Issue titles remain focusable, explicitly unavailable controls with an accessible explanation; Issue Detail is not implemented. Unknown direct URLs show a return-to-Priorities message.

## Development-only state testing

Append a query parameter to `/priorities`; there is no state-switching UI in the dashboard:

| URL suffix | State |
| --- | --- |
| `?mockState=loading` | Hold loading; controls disabled |
| `?mockState=error` | Local load failure; **Try again** restores fixtures |
| `?mockState=empty` | No qualifying issues, with missing-coverage caveat |
| `?mockState=no-results` | Seeds a nonmatching search; clear it to restore all seven items |
| No suffix or `?mockState=ready` | Full fixture queue, including stale/missing/insufficient-history examples |

Unknown scenarios are ignored. Production builds ignore **all** `mockState` overrides. Component tests cover all states and combinations; the axe check runs in jsdom with color contrast disabled because it has no layout/canvas. Real-browser visual and focus checks complement it; this is not a claim of full accessibility conformance.

Verified on 29 October 2026: all 22 tests, lint and the production build passed. Browser checks covered combined filters, clearing, keyboard sorting/focus, all four alternate states and recovery. The 1440px and 1280px layouts were compared with Figma; 900px and 390px viewport simulations stayed within the page width with a keyboard-scrollable table. The production preview ignored `?mockState=error`, and no browser console warnings or errors were observed. These are desktop browser viewport checks, not physical mobile-device testing.

## Design reference and deliberate differences

Implemented from the current [1440px Priorities frame](https://www.figma.com/design/L48gr6oyEdFr8zBYv88DQQ?node-id=4-2), [1280px compact frame](https://www.figma.com/design/L48gr6oyEdFr8zBYv88DQQ?node-id=8-144), shared variables/components and evidence-state examples, inspected on 29 October 2026. Figma was not modified.

The frontend preserves the two desktop layouts and uses horizontal table scrolling at narrower widths rather than clipping columns. Controls wrap on smaller screens. Small intentional differences: native select menus, a Clear filters action when filters are active, wider selected filters to fit their labels, explicit unimplemented-destination wording, and a local-mock explanation below the Figma content. Loading/error/no-match states extend the existing evidence-state styling because full equivalents were not supplied.

The draft numeric wording visible in the Figma is reproduced solely as illustrative interface copy; it is not executable detection logic. Rule approval and the future API contract remain unresolved. Do not implement data cleaning or duplicate historical analysis in this presentation layer. License remains undecided.


## Explore implementation

Explore retains the existing dashboard layout, shared controls and typography, and now includes Daily, Weekly, Weekday versus weekend, Working hours, Repeatability, Indoor versus outdoor, Across seasons and Thermal zones. The [27-item migration checklist](frontend/src/data/explore/MIGRATION.md) accounts for each visualization and supporting evidence table, including previously missing distributions and comparisons.

The [source mapping](frontend/src/data/explore/README.md) records the reconciled six-, seven- and eight-view reports, dependencies, coverage and provenance. All source-eligible rooms and windows are available: both 17-sensor pattern cohorts, the eight shared repeatability sensors, all 11 seasonal rooms, and all three thermal cohorts. Prepared assets load by analysis and seasonal room; no raw exports or entire report are embedded. The original seasonal calculations run on prepared summaries in a local worker. No raw processing, source-repository edits, live API or backend work is included.

Across Seasons offers timeline/profiles/estimates, daily distributions and threshold/flatline sensitivity. Thermal Zones offers profiles/support, room/sensor distributions, peer comparisons, the between-zone matrix and membership/minute sensitivity. Controls update results; unsupported source combinations explain why evidence is withheld. Exact dates, coverage and methods remain available through disclosures.

Development-only `exploreState=loading`, `error`, `empty` and `insufficient` parameters remain available for every analysis; production ignores them. Real asset/worker failures show retry. There is no test-state control in the normal interface. Chart values support hover/focus and arrow-key navigation; selectors, disclosures and horizontally scrollable evidence tables are keyboard accessible.

The migration passed 47 direct original-report parity cases and all 57 frontend tests, lint and production build. Browser checks covered all eight views at 1440, 1280, 900 and 390px, including detailed seasonal and thermal states. Prepared-value equality is exhaustive for bundled assets; interaction testing uses representative selections, not every possible room subset. Accessibility checks cover document structure plus browser focus/readability; they are not a claim of full conformance or physical-device testing.

Issue Detail remains unimplemented and outside this migration. Priorities is preserved. Figma and the source-analysis repository are unchanged; that migration did not include deployment.


## Backend integration

The following setup documentation comes from the backend branch. Its implementation and original commit history are retained alongside the existing frontend. Bringing both codebases into this repository does not connect the frontend to the API or deploy the stack.

### Observability Platform Backend

Collects indoor temperature and humidity from Govee sensors every 15 minutes
and outdoor temperature, humidity, and shortwave radiation from Open-Meteo
hourly. A Python 3.10 loader stores the readings in PostgreSQL 17.11.
FastAPI serves current readings, sensor history, and CSV downloads through Caddy.

Configure `backend/.env` with `GOVEE_API_KEY`, `BUILDING_LATITUDE`, and
`BUILDING_LONGITUDE`; configure `database/.env` with `POSTGRES_USER`,
`POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Set `API_KEY` in
`server/.env`. All three files are gitignored and must be supplied on the host.

```sh
docker compose up -d --build
```

Starts Postgres, the fetcher, FastAPI, and Caddy. The database initializes on
first startup; collection and the API wait for its health check.

Caddy uses the hostname in [caddy/Caddyfile](caddy/Caddyfile) for automatic HTTPS.
Point its DNS at the host and allow inbound TCP ports 80/443.
FastAPI and Postgres are only accessible inside the Compose network.

For a separate CSV import, upload files via SFTP to the project's gitignored
`import_data/` directory on the VM, then run from the project root:

```sh
docker compose run --rm --build importer
```

CSV timestamps default to Eastern time; override with `--timezone UTC` if needed.
Missing weather is fetched automatically. Normal startup does not run the importer.

See [API](server/README.md), [collection/import](backend/README.md), and
[database](database/README.md) for details.
