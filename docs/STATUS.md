# Project status

**Phase:** Image-assisted route editing

**Current PBI:** PBI-111 — Multi-point and perspective image calibration (complete)

**Last updated:** 2026-09-27

## Current state

- Image calibration supports simple alignment, stretch/skew and perspective,
  fitting all enabled pairs. Pairs can be added, re-picked, removed or excluded.
- Numbered image/map markers, per-pair errors and overall fit error support
  repair. Distribution/conflict warnings retain every pair; invalid transforms
  leave the last applied alignment intact. Preview, apply, cancel and undo work.
- A separate calibration workspace keeps the map and primary actions accessible
  on desktop and narrow screens; other panels return when calibration closes.
- Transform model and editable pairs persist locally. Existing two-point image
  attachments retain their placement. Rendering and pixel conversion share the
  same transform; route-domain models and GPX remain independent of image data.
- Curved paper deformation, lens correction and local warping remain out of scope.

## Verification

- Warning-free .NET build, strict TypeScript, formatting and WebAssembly AOT
  publish passed. Automated tests: 94 .NET, 14 transform/calibration logic and
  41 AOT-published browser checks passed; zero unresolved failures.
- Four supplied-fixture control points align five independent checks within
  documented 12-pixel / 15-metre limits; maximum error is 11.90 pixels / 13.93 m.
- Browser coverage includes repair/exclusion, preview/cancel/undo, legacy loading,
  persistence, pan/zoom rendering, storage retry and existing routing/GPX checks.
- Corrected fixture overlay and desktop/narrow screenshots inspected. README
  records repeatable manual checks; fixture annotations document tolerances.

**Blockers:** None.

## Next action

- Await explicit selection of another PBI. CURRENT_PBI.md remains PBI-111.
