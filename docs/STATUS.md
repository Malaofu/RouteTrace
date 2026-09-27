# Project status

**Phase:** Image-assisted route editing

**Current PBI:** PBI-110 — Image placement and calibration (complete)

**Last updated:** 2026-09-27

## Current state

- Images support geographic translation, uniform scale, rotation and opacity.
  Two image/map landmark pairs establish alignment; degenerate pairs are rejected.
- The overlay follows map pan/zoom. Collapsible controls support fine adjustments,
  point picking, cancellation, and bringing the image back into view.
- Image bytes and placement persist only in the browser with their workspace.
  Ordinary route saves preserve them; switching workspaces restores the correct
  image, and removal/deletion persists. Save failures provide feedback and retry.
- Projection conversions and image-transform math stay outside Razor components
  and the route domain. GPX remains independent of image data.
- Perspective correction and warping are explicitly deferred.

## Verification

- Warning-free .NET build, strict TypeScript, formatting and WebAssembly AOT
  publish: passed.
- Automated tests: 94 .NET, 5 transform-logic and 38 AOT-published browser tests
  passed; zero failed. CI includes the new transform tests.
- Browser checks cover calibration, refinement, reload/switch/delete, storage
  failure/retry, navigation cleanup, and existing routing/GPX performance.
- Supplied small image calibrated against two known FX-GPX-004 track locations;
  alignment and desktop/narrow screenshots inspected. README records the exact
  landmarks and repeatable manual verification steps.

**Blockers:** None.

## Next action

- Await explicit selection of PBI-111 for multi-point/perspective calibration,
  followed by optional PBI-112 automatic alignment and PBI-120 manual tracing.
  PBI-175 redesigns the complete workflow after PBI-170. CURRENT_PBI.md is unchanged.
