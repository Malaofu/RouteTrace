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
- The user traced with the overlay on their phone and reported that aligning
  the map and image was the main usability problem.
- With both approved pairs, a local browser check used two manual landmarks,
  inserted and moved a correction anchor on a deliberately straightened leg,
  downloaded the trace and parsed the resulting GPX. The small example used
  7 anchors and exported 38 points (39 reference). Amager used 15 anchors
  and exported a closed 777-point loop (778 reference). Amager calibration
  warned that the two landmarks were poorly distributed.
- The router replayed reference track sections between nearby anchor indices.
  This verifies editing and export only. The counts do not measure how many
  anchors a live bicycle router needs to reproduce either route.

## Next action

Review the alignment feedback before choosing the next PBI. A comparison
with independent routing remains outstanding.
