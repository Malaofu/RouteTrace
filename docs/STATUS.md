# Project status

**Current PBI:** PBI-130 — Route-colour segmentation

## Current state

- Detect route colour proposes a local binary mask. Users can resample,
  adjust tolerance, remove specks and accept or cancel changes. The accepted
  mask is session-only. No GPX geometry is generated in this step.
- README includes manual verification. The fixture README documents label
  generation, metrics and the agreed per-image thresholds.

## Verification

- Release build and 14 script tests passed.
- Focused Chromium checks cover phone-sized touch editing, cancellation,
  replacement and map gestures.
- All 18 cases across six colours and three maps met both targets. Minimum
  coverage was 95.32% and the highest false-positive share was 3.95%.

## Follow-up

- TODO: verify on physical iOS Safari and independent exports with muted
  or low-contrast lines. Colour variants use the original reference masks.
- Independent map-style alignment and the live PBI-120 routing comparison
  remain open.
