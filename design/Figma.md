# Figma dashboard playbook

## Purpose and entry criteria

Create a calm, legible dashboard that helps Sennott operators move from a review priority to evidence and a verification step. Read the [product brief](../docs/product-brief.md) and [data/evidence brief](../docs/data-and-evidence.md) first. This is ordinary project Markdown linked from AGENTS.md, not an automatically discovered or installable skill.

Figma file/node links are **pending**. No mockups are created by this documentation setup. Before future Figma work, verify the requested target file, access, available plugin capabilities and applicable design/component skills. Recover and verify the latest visualizer before integrating its views. A mockup can use clearly labeled fictional fixtures while evidence remains unresolved.

## First milestone: three connected editable screens

1. **Priorities:** a readable sortable/filterable issue table with priority, issue, room/zone, evidence, observed time/duration, and review status.
2. **Issue detail:** observation summary, exact source-backed rule/comparison, annotated chart, coverage and mapping limitations, suggested verification step, and Open in Explore.
3. **Explore:** matching room/zone, date, and metric context, with a clear return path preserving Priorities filters.

Include a small Data status surface/state within this scope. It separates missing coverage and ambiguous locations from building conditions. Proposed priority bands (Review soon, Review, Monitor) are unapproved design labels; distinguish them from review status and mapping confidence.

## Ordered design workflow

1. Inspect the target file's existing styles, variables and components before creating replacements. Use the available Figma design and component skills.
2. Establish shared typography, spacing, neutral surfaces, one blue/teal accent, semantic status treatment and chart colors/units. Prefer calm hierarchy and readable table density; avoid walls of KPI cards and decorative gradients.
3. Build editable frames with Auto Layout and a small reusable component set: navigation, filters, table rows/headers, status labels, evidence/coverage indicators, chart containers and detail actions. Include relevant component states.
4. Connect one coherent desktop investigation flow. Preserve room/date/metric context and annotate sorting/filtering, return behavior, and review-state transitions. Do not imply that a static screenshot is interactive.
5. Add empty, insufficient-data and ambiguous-location states, plus keyboard/focus annotations. Use plain operator language; pair color with text. Styling alone does not establish accessibility.
6. Review at realistic desktop and narrower widths for table overflow, clipped chart labels, legends, units, contrast, reading order and focus visibility. Inspect screenshots and the editable structure; test prototype navigation where available.
7. Record actual file/node URLs, reviewed decisions, unresolved questions and any differences from repository guidance. Review the milestone before implementation.

## Evidence and acceptance checklist

- Every observation has a source-backed metric/evidence label or a prominent **Fictional example** label.
- Historical/batch status, verified data-through time and observation window are visible; no simulated live alarm.
- No unapproved numeric thresholds or unsupported causal, health, compliance, occupancy or savings claims.
- Priority, workflow status, coverage and mapping confidence remain distinguishable.
- The issue-detail chart and Explore view share location, dates, metric and units; return preserves filters.
- Empty/uncertain states explain what is unavailable and what can be checked next.
- Editable frames, shared tokens/components and interaction annotations are present; text and status are readable without relying on color alone.
- Review notes include realistic-width screenshots, overflow/label findings, actual prototype checks, and limitations. Keyboard and accessibility expectations must later be verified in implementation.

## Handoff and optional guidance

This repository governs content, behavior and evidence. Figma governs reviewed visual design. No automatic sync is assumed. Implementation architecture is undecided; do not choose React solely to produce mockups.

Recommended implementation resources, **not installed by this task**: [shadcn/ui skills](https://ui.shadcn.com/docs/skills) if React is selected, and [Vercel agent resources](https://vercel.com/docs/agent-resources/skills), including web-design-guidelines and building-components. Verify applicability and availability later.

References: [Carbon data-table guidance](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) for readable tables and progressive disclosure; [Agent Skills specification](https://agentskills.io/specification) for a future reusable skill package (a directory containing SKILL.md with YAML name/description and optional references/scripts). Create a custom installable skill only if later reuse warrants it.
