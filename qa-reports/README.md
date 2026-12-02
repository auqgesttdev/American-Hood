# American Hood QA reports

## Automatic delivery

When the free Playwright QA run finishes, the Live Tester uploads:
- one timestamped JSON report to `qa-reports/inbox/`
- its matching JPEG screenshot to the same folder

The report records the game build, checks, coverage gaps, and screenshot path. Reports are never overwritten.

## One-time Render setup

Create a **fine-grained GitHub personal access token** restricted to this repository only, with **Contents: Read and write** permission. Do not send the token in chat.

In the Render service for `american-hood-live-test`, open **Environment** and add:

- `GITHUB_REPORT_TOKEN` = the fine-grained token
- `GITHUB_REPORT_REPO` = `auqgesttdev/American-Hood` (optional; this is the default)
- `GITHUB_REPORT_BRANCH` = `main` (optional; this is the default)

Save changes and redeploy/restart the service. The viewer reports whether delivery is configured and whether the upload succeeded.

## Review and archive

After a report has been read and its findings have been handled, move its JSON and matching screenshot from `inbox` to `processed`. Keep the archive for traceability. The assistant can perform this archival step while reviewing a report in chat.

## Honest coverage labels

A discovered mission is not considered completed merely because its metadata was inspected. Reports separate automated checks, snapshot-only checks, and scenarios that still require real gameplay/manual execution.
