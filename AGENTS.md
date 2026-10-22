# Agent instructions

## Read first

Read [README.md](README.md), [project context](docs/project-context.md), then [design/Figma.md](design/Figma.md). Keep product/data context in the canonical context document and this file a concise instruction index.

## Boundaries

- Follow the confirmed direction: live API for Priorities, historical data for Explore. This is intended architecture, not proof of a deployed endpoint.
- The pipeline owns cleaning/processing; the UI presents its outputs and handles API state correctly. Do not duplicate cleaning, change mappings, resample raw data, or rewrite validated calculations as a presentation task.
- Use the data repository for historical reports and decisions. Do not copy sensor exports or the visualizer's embedded sensor payload into this repo.
- The supplied eight-view HTML is an inspected reference. Reconcile its generator/source version before integration. Do not assume React or select it merely for mockups.
- Keep API-reported online/offline state, freshness, coverage, mapping confidence, priority and review status distinct. Missing readings are not normal and do not alone prove a sensor offline.
- The linked issue-rule document is a draft for mentor review, not an approved operational or compliance specification. Keep numeric proposals in that document. Do not invent endpoints, credentials, schema details, numeric trigger rules, or approval decisions.
- Do not infer HVAC faults, health/compliance, occupancy or energy savings from temperature/humidity alone. Cite actual evidence; label fictional fixtures prominently.
- Follow available Figma design/component skills when that work is requested; verify the target file and capabilities before writes. No Figma creation or application implementation is included in this documentation task.

## Verification and completion

No application build/test commands exist yet. For doc edits, check relative links, consistency, draft labels, source attribution, and absence of raw data/secrets. Iterate on accessibility, missing-data behavior and design validation as work develops; see design/Figma.md. Do not invent npm scripts or an upfront acceptance gate.

Report changed files, checks performed, unresolved decisions/blockers, and verified commit/design URLs. Distinguish intended, attempted and verified behavior.

## References

[AGENTS.md guidance](https://agents.md/) and [Codex instruction discovery](https://developers.openai.com/codex/guides/agents-md/) explain scoped agent guidance. design/Figma.md is project Markdown, not an installable skill; the [Agent Skills specification](https://agentskills.io/specification) defines that separate format.
