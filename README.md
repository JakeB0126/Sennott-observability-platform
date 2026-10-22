# Sennott observability platform

A planned dashboard for nontechnical building managers and operators at Sennott: review environmental observations, understand the evidence, and decide what to verify next.

**Status:** documentation only. No application, live monitoring, or Figma mockups exist in this repository yet. Data is historical/batch; future screens must show the actual data-through timestamp.

## Start here

- [Product brief](docs/product-brief.md): audience, investigation flow, and open decisions.
- [Data and evidence](docs/data-and-evidence.md): canonical sources, version reconciliation, and interpretation limits.
- [Figma playbook](design/Figma.md): the future design milestone and validation checklist.
- [Agent instructions](AGENTS.md): scope, reading order, and completion expectations.

The [building-observability-data repository](https://github.com/JakeB0126/building-observability-data) remains canonical for sensor exports and analysis. This repository governs product content, behavior, evidence requirements, and future implementation. Figma will govern reviewed visual design; file links are pending and no automatic sync is implied.

## Next steps

1. Recover and verify the latest visualizer and its source/version before integration.
2. Agree on operator decisions and evidence rules identified in the briefs.
3. Create and review three connected editable Figma screens plus a small shared component set.
4. Select implementation architecture after that review; React is not assumed.

Keep additional documentation proportional to the work: add a decision log when decisions are made, a verified data contract after source reconciliation, issue-rule definitions after operator agreement, and a test/acceptance checklist before implementation. No license has been selected.
