# Project status

**Current PBI:** PBI-120 — Manual routed tracing over an image (in progress)

## Current state

- Route image opens a new trace in a separate GPX document. The existing
  bicycle editor handles anchors, corrections, reversal and undo.
- Visibility toggles independently of the image opacity and alignment.
  Cancelling and discarding removes the draft and restores the prior selection.
- See README for the manual tracing and export steps.

## Verification

- Release build, frontend type checking and formatting of changed C# passed.
- Five focused Playwright tests passed with simulated routing. They cover
  phone image controls, discard, insertion and reversal, existing route
  editing, GPX download and phone panel interactions.
- The private preview opened at 402 × 874 in Chromium. Physical phone
  testing and live routing have not been verified for this change.

## Next action

Confirm FX-PAIR-001 for acceptance per FIXTURES.md. Compare a corrected
trace and exported GPX to the original 39-point track and record anchor count.
