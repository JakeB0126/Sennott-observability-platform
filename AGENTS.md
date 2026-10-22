# Agent instructions

## Scope and reading order

This is a documentation-first building-manager dashboard project. Read [README.md](README.md), [the product brief](docs/product-brief.md), [data and evidence](docs/data-and-evidence.md), then [the Figma playbook](design/Figma.md) before design or implementation work. Keep this file a short instruction index; put detailed guidance in those documents.

## Boundaries

- Preserve the canonical data repository. Do not copy raw sensor exports here, change mappings, resample data, or alter source analyses as a dashboard task.
- Recover and verify the newest visualizer before integration. The reported main baseline is Python-generated offline HTML/CSS/SVG/JavaScript, not React. Do not rewrite validated calculations or choose React merely to make mockups.
- Show historical/batch status and verified data-through times. Unknown coverage is not normal; a missing export does not prove a sensor is offline.
- Keep priority, review status, mapping confidence, and coverage distinct. Do not infer HVAC faults, health/compliance, occupancy, or energy savings from temperature/humidity alone.
- Treat proposed bands, target ranges, durations, recurrence, schedules, and ownership as unresolved until approved and recorded.
- Use verified historical examples or prominently labeled fictional fixtures. Never invent source evidence, Figma URLs, operational thresholds, installed capabilities, or review decisions.
- Follow the available Figma design/component skills when Figma work is requested. Verify the target file and actual connector capabilities before writes. Repository guidance does not automatically synchronize with Figma.
- Current setup is documentation only. Application implementation, Figma creation, deployment, software installation, credential/access changes, and license selection require their own task scope.

## Verification and completion

No application build or test commands exist yet; do not invent npm scripts. For documentation changes, check relative links, consistency across briefs, source attribution, unresolved-decision labels, and absence of raw data or secrets. For future designs, use the validation checklist in design/Figma.md.

Report changed files, verification performed, remaining decisions/blockers, and the commit or actual design URLs when available. Distinguish an attempted action from a verified result.

## Guidance references

[AGENTS.md](https://agents.md/) distinguishes agent instructions from a human README. [Codex instruction discovery](https://developers.openai.com/codex/guides/agents-md/) explains instruction scope. design/Figma.md is project guidance, not an installable skill; see the [Agent Skills specification](https://agentskills.io/specification) for the separate SKILL.md package format.
