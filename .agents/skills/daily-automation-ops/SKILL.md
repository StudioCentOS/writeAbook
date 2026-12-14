---
name: daily-automation-ops
description: Run the daily operational review and automation loop for content production, scheduled jobs, editorial calendars, and Rust flow-runner pipelines.
---

# Daily Automation Ops

Audit all active content schedules, editorial sheets, asset folders, and automation pipelines to keep daily publishing on track and catch bottlenecks early.

## When to Use

- The user asks to analyze current schedules, automations, or daily workflows.
- The user wants a daily status check on YouTube Shorts, Onde Granata episodes, or `flow-runner` pipelines.
- The user wants to sync deadlines to Google Calendar or prioritize the next production batch.

## Steps

1. Inspect live Workspace sources (Google Calendar, Drive editorial sheets, asset folders, and configured automation schedules).
2. Run a structured diagnostic covering active recurring pipelines, editorial readiness (Script Pronto vs Idea), asset quality risks, and workload balance.
3. Deliver concrete next actions highlighting the top 2-3 immediate priorities for the next 72 hours.

## Guardrails

- Never claim to inspect live server logs or internal cron execution output unless provided by the operator.
- Never leak internal Drive or Calendar IDs in user-facing reports.
