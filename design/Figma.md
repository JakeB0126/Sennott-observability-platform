# Figma dashboard playbook

## Purpose and entry criteria

Read [dashboard integration](../docs/dashboard-integration.md) first. Design for Sennott operators reviewing current issues and exploring historical evidence. This is project Markdown linked from AGENTS.md, not an automatically discovered/installable skill.

Figma file/node links are pending. Before future writes, verify the target file, access and available plugin capabilities; use the available design/component skills. No Figma mockups are created in this documentation task. The inspected HTML supplies historical visualization guidance; its generator/version must be reconciled before integration.

## First milestone

Create three connected editable screens and a small shared component set:

1. **Priorities:** a readable sortable/filterable issue table grounded in the intended live API.
2. **Issue detail:** observation, rule/comparison, chart, limitations, verification step and Open in Explore.
3. **Explore:** matching historical room/zone/date/metric context with a return path preserving filters.

Include a small Data status surface. Use plain operator labels and distinguish API-reported online/offline state, stale data, unknown coverage and ambiguous mappings. Preserve the inspected visualizer's meaning while simplifying navigation through progressive disclosure. Treat priority bands and the linked mentor document's rule proposals as drafts awaiting review, not approved triggers.

## Ordered workflow

1. Inspect existing Figma styles, variables and components before creating replacements.
2. Establish shared typography, spacing, light neutral surfaces, one blue/teal accent and consistent chart colors/units. Prefer calm hierarchy and readable table density; avoid decorative gradients and walls of KPI cards.
3. Build editable frames with Auto Layout and shared tokens/components for navigation, filters, tables, status/evidence labels, chart containers and detail actions. Include relevant states.
4. Connect one coherent desktop investigation flow. Carry location/date/metric context and annotate sorting, filtering, return and review transitions. A screenshot does not establish interactivity.
5. Iterate on empty, loading, API-error, stale, insufficient-data and ambiguous-location states. Label fictional fixture data prominently, including mock live values.
6. Review at realistic desktop and narrower widths for table overflow, clipped labels, units, legends and reading order. Pair status color with text, annotate keyboard/focus behavior, and test prototype navigation where available. Styling alone does not establish accessibility.
7. Record actual file/node URLs, review decisions, limitations and unresolved questions. Review the three-screen milestone before implementation; repository and Figma do not automatically sync.

## Checks to evolve with the design

Check that observation labels and charts are source-backed or clearly fictional; historical windows are distinct from live observation/freshness times; missing values never appear normal; and issue detail and Explore share context or explain unavailable history. Keep priority, review status and confidence distinct. Avoid unsupported causal claims and final numeric rules.

Use screenshots to inspect layout and actual prototype interactions to inspect navigation. Refine accessibility and missing-data behavior throughout design and eventual implementation; runtime keyboard, focus and data-state behavior require implementation checks. There is no separate upfront acceptance document.

## References and later implementation

This repo governs content, behavior and evidence; Figma governs reviewed visual design. Architecture is undecided.

Recommended, not installed: [shadcn/ui skills](https://ui.shadcn.com/docs/skills) if React is selected, and [Vercel agent resources](https://vercel.com/docs/agent-resources/skills), including web-design-guidelines and building-components. Verify applicability later.

[Carbon data-table guidance](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) supports readable tables and progressive disclosure. The [Agent Skills specification](https://agentskills.io/specification) defines reusable packages with SKILL.md YAML name/description and optional references/scripts; a custom package is unnecessary for this project playbook.
