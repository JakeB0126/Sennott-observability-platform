# Product brief

## Audience and purpose

Help nontechnical Sennott building managers/operators answer: What deserves review? What happened, where and when? What evidence supports it? What should I verify next?

## Main views and flow

**Priorities** is a ranked issue-review table. Columns: priority, issue, room/zone, evidence, observed time/duration, and review status. Proposed priority bands are **Review soon**, **Review**, and **Monitor**; these are design proposals, not approved operational rules.

**Issue detail** explains the observation, exact rule or comparison, annotated chart, coverage/mapping limitations, and a suggested verification step. An **Open in Explore** action carries the room/zone, date window, and metric context.

**Explore** brings together daily, weekly, seasonal, room, thermal-zone, and indoor/outdoor visualizations, subject to source-version verification. Returning to Priorities preserves filters and investigation context.

A small **Data status** view separates missing coverage and ambiguous sensor mappings from building conditions. Do not silently rank data uncertainty as a severe building issue.

The later review workflow is **New → Investigating → Action taken → Verified resolved**. Acknowledgment or an action alone does not establish resolution; verification evidence and responsibility remain to be defined.

## What good looks like

An operator can choose an observation, explain why it appeared, inspect the matching chart without losing context, recognize uncertainty, and identify a sensible next check. Historical evidence must never look like a live alarm.

## Open decisions

Operator-approved target ranges, duration/recurrence rules, schedules, issue ranking, responsible owners, and resolution criteria are pending. Also decide default time windows, display units/timezone, and the narrow-screen priority. Record decisions with rationale and approver when made; do not turn these questions into implied requirements.

The first milestone is a review of three connected editable Figma screens and shared components, before application implementation. See [the Figma playbook](../design/Figma.md).

Reference: [DOE operations support for energy management information systems](https://www.energy.gov/cmei/femp/operations-support-energy-management-information-systems) informs the separation of prioritization, diagnosis, action, and verification; it does not establish this project's thresholds or prove causes.
