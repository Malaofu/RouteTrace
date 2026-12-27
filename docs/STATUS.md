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
- Seven focused Chromium tests passed across runs, including phone-sized
  touch editing, cancellation, replacement and map gestures.
- All three generated reference masks passed both targets. Coverage was
  at least 95.34% and at most 4.06% of selected pixels fell outside the mask.

## Follow-up

- TODO: verify on physical iOS Safari and other route colours. Current
  references cover visible red ink and are derived from supplied images.
- Independent map-style alignment and the live PBI-120 routing comparison
  remain open.
