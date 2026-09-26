# Project status

**Phase:** Image-assisted route editing

**Current PBI:** PBI-100 — Local image import and overlay (complete)

**Last updated:** 2026-09-26

## Current state

- Route image controls import, replace, fade, and remove a browser-local raster
  overlay. Pointer gestures pass through the image to the map.
- PNG, JPEG, WebP, GIF, BMP and AVIF are accepted when browser decoding succeeds.
  Validation checks type/signature, non-empty content, a 20 MiB file limit,
  8,192 pixels per side, and 24 megapixels. Invalid replacements preserve the
  existing image; removal, replacement and disposal release blob URLs.
- The overlay is a viewport preview for this session. Calibration and saved
  image placement remain PBI-110 work; routed tracing remains PBI-120 work.
- Small and distorted image fixtures are in TestData. The personal Amager
  image/GPX pair is in Git-ignored `tmp/local-fixtures/`. Fixture provenance
  and the small map/FX-GPX-004 pairing are documented in the TestData README.
- Frontend generation precedes static-asset fingerprinting so new or changed
  scripts have matching browser integrity metadata on the first build.

## Verification

- Formatting, strict TypeScript, warning-free .NET build and WebAssembly AOT
  publish: passed.
- Automated tests: 94 .NET and 33 AOT-published Playwright passed; zero failed.
- Browser coverage includes invalid/oversized dimensions, JPEG/WebP variants,
  replacement, removal, disposal during loading, map dragging, and local Amager.
- Desktop and narrow screenshots inspected; narrow controls exercised with
  View → Explorer hidden. Repeatable manual steps are recorded in README.md.

**Blockers:** None.

## Next action

- Await explicit selection of PBI-110. Its image fixtures and PBI-120's
  image/GPX pair are available; neither PBI has been started.
