# Project status

**Current PBI:** PBI-077 — Phone-friendly side panels (in progress)

## Current state

- On phones, View opens Workspace, Explorer or Inspector one at a time.
  Importing a GPX or starting a route edit returns to the map. A downward
  swipe on the sheet header or the Close button dismisses it.
- Desktop visibility preferences are independent of the phone sheet.
- The .NET 11 upgrade and PBI-076 are merged.

## Verification

- Release build and frontend type checking passed.
- Chromium touch emulation covered 402 × 874 and 874 × 402, switching sheets,
  scrolling content, dismissal and retaining the selected elevation track.
  Desktop View controls, route editing and desktop and phone elevation tests passed.
- Physical iPhone 16 Pro verification is pending.

## Next action

On the phone, import a GPX, pan and zoom, then open each panel from View.
Scroll its contents and dismiss with Close or a downward swipe on the handle.
Check that the map stays in place. Rotate with a selection and unsaved edits,
check the camera and home indicator clearances, then confirm the edits survive.
