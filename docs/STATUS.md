# Project status

**Phase:** Image-assisted route editing
**Current PBI:** PBI-076 — Existing-elevation profile (complete)

## Current state

- Elevation expands beneath the map for the selected track, segment, route or
  document. It reads GPX heights locally and makes no elevation service calls.
- Cumulative distance includes points without height. Gaps interrupt the curve,
  and separate segments and routes never add connecting distance or lines.
- Hover, touch and keyboard inspection link the readout to a temporary map
  marker. Panels clear while inspecting a reading.
- Image calibration through PBI-111 remains available.

## Verification

- Release build, strict TypeScript and formatting checks passed.
- WebAssembly AOT publish passed with precompression disabled on retry. Both
  profile browser tests passed against the published app.
- 95 .NET tests, 14 script tests and two focused Playwright tests passed.
  No unresolved failures in these checks. Full browser regression suite unrun.
- Verified offline interaction at 1280 and 390 CSS pixels. See README for the
  repeatable FX-ELE-001 checks.
- Restore required a command-line exception to warning escalation for NU1903
  on Microsoft.Extensions.Validation 10.0.10 (GHSA-rqwp-67g9-2w53).
  The advisory remains open and can block default restore.

## Next action

- Await explicit selection of another PBI. CURRENT_PBI.md remains PBI-076.
