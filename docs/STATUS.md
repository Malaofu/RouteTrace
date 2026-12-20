# Project status

**Current PBI:** PBI-077 — Phone-friendly side panels (complete)

## Current state

- On phones, View opens Workspace, Explorer or Inspector one at a time.
  Importing a GPX or starting a route edit returns to the map. A downward
  swipe on the sheet header or the Close button dismisses it.
- Tap or swipe up on Explorer to open it directly. Row menus expose the
  available actions, and New document is in the Explorer heading.
- Desktop visibility preferences are independent of the phone sheet.
- The .NET 11 upgrade and PBI-076 are merged.

## Verification

- Release build and frontend type checking passed.
- Chromium touch emulation covered 402 × 874 and 874 × 402, switching sheets,
  scrolling content, dismissal and retaining the selected elevation track.
  Desktop View controls, route editing and desktop and phone elevation tests passed.
- All eight focused browser tests passed. The desktop rename and reload
  test timed out once and passed on an isolated rerun.
- The user accepted the updated iPhone 16 Pro preview after the Explorer
  shortcut and touch actions were added.

## Manual regression check

Pull up Explorer and use a row menu to hide, show or center a track.
Scroll its contents and dismiss with Close or a downward swipe on the handle.
Rotate with a selection and unsaved edits. Check map position, safe areas
and that the edits survive.
