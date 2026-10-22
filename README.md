# Sennott observability platform

A planned dashboard for nontechnical Sennott building managers: review current environmental issues, inspect historical patterns, and decide what to verify next.

**Direction:** live API data for Priorities; historical data for Explore. The pipeline owns cleaning and processing. This repository currently contains documentation only; a deployed live endpoint has not been verified.

- [Project context](docs/project-context.md): canonical app brief, data boundary, inspected visualizer, and open decisions.
- [Figma playbook](design/Figma.md): the future design workflow.
- [Agent instructions](AGENTS.md): scope and completion expectations.

[building-observability-data](https://github.com/JakeB0126/building-observability-data) remains the reference for historical data, reports, analyses and past decisions. This repo governs the new app's content and behavior; Figma will govern reviewed visual design, with no automatic sync implied.

Next: review draft issue rules with the mentor, confirm the API contract, reconcile the supplied visualizer with its generating source, then review three connected editable Figma screens before implementation. Architecture and license remain undecided.
