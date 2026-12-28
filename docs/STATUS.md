# Project status

**Current PBI:** PBI-150 — Geographic extracted trace

## Current state

- A calibrated, accepted centreline yields session-only WGS 84 samples.
  The independent purple overlay follows the current calibration and can
  be hidden for comparison with imported GPX. No road matching is applied.
- README includes manual verification. The fixture README documents
  controlled reference imagery and the two directions of GPX comparison.

## Verification

- Release build, TypeScript, 19 script tests and five focused Chromium tests
  passed across runs, including overlay visibility and calibration reload.
- All six held-out landmarks passed the 15 m limit across FX-IMG-001
  and FX-IMG-003. The maximum error was 9.82 m.
- Median extracted-sample distance to the 39-point FX-PAIR-001 track
  was below 2 m on both controlled examples. GPX distances are diagnostic.

## Follow-up

- Amager stops for junction review and has no automatic path comparison.
- Verify independent map styles, muted route colours, physical iOS Safari
  and the live routing comparison. Fixed imagery reuses two GPX controls.
