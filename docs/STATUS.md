# Project status

**Current PBI:** PBI-112 — Automatic alignment within a reference map area

## Current state

- Auto-align matches an imported image against the visible base map in a
  local worker. Review and edit the proposal before applying it. See README
  for verification steps and the test data README for fixture recipes.
- Capture reads the rendered OpenStreetMap canvas in memory, capped at 1280
  pixels on the long side. It makes no tile requests and saves no map imagery.
  Keep normal attribution and caching per the [tile policy](https://operations.osmfoundation.org/policies/tiles/).
- This branch builds on PBI-120. Its live routing comparison remains open.

## Verification

- Release build, TypeScript and 14 script tests passed.
- Four Chromium tests passed, including map capture, automatic and manual
  calibration, cancellation, undo and reload. The fixed-reference demo also
  restored the applied transform at 402 × 874 CSS pixels and 3× density.
- FX-ALIGN-001 maximum errors at five checks per case were 0.89 px or less
  for the small map, 0.77 px or less for Amager and 9.83 m or less for the
  distorted image. Unrelated, blank, repetitive and low-overlap maps declined.
- Live capture at 402 × 874 CSS pixels and 2× density read eight visible
  tiles with full coverage and a matching viewport centre. Cloud Chromium
  needed a test-only certificate exception. Production TLS was unchanged.

## Follow-up

- TODO: measure alignment on independently captured maps. Generated references
  suppress red strokes on the same cartography. Live tile access alone cannot
  establish accuracy on another style. Verify touch interaction on iOS Safari.
