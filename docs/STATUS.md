# Project status

**Current PBI:** PBI-140 — Centreline and ordered pixel trace

## Current state

- Accepting a mask starts local centreline extraction. Users can review
  gaps, change the start and direction, simplify and accept a pixel path.
  Ambiguous results require mask review or manual tracing.
- Accepted paths last for the session and use original image coordinates.
  No geographic conversion or GPX export is performed by this step.
- README includes manual verification. The test data README describes
  generated topology cases and the supplied route images.

## Verification

- Release build, TypeScript, 19 script tests and seven Chromium tests passed.
- Small and distorted images yielded open lines. Phone-sized Chromium
  verified reversal and acceptance on the small route and blocked acceptance
  on Amager where junctions prevent unambiguous ordering.

## Follow-up

- Verify on physical iOS Safari and independent low-contrast exports.
- Independent map-style alignment and live routing comparison remain open.
