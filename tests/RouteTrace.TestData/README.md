# Test fixtures

These files support parser, editing, and image-overlay tests. They contain no account identifiers,
tokens, or private start/end locations.

## Image fixtures and paired route

- **FX-IMG-001-small-route.png:** User-supplied digital map with a distinct red
  route, labels, POI markers and path crossings. Expected size: 816 × 995.
- **FX-IMG-003-distorted-route.png:** User-supplied distorted version of the
  small map. Expected size: 900 × 800. Tests import of distorted raster content;
  perspective correction is outside PBI-110's transform scope.
- **FX-PAIR-001:** Reuse FX-IMG-001-small-route.png with the original 39-point
  track in FX-GPX-004-gpx-studio-supplemented.gpx. The supplemental route is
  parser coverage, not the reference geometry for tracing.
- **Provenance and sanitisation:** Supplied by the user for project tests on
  2026-09-26. The small map depicts the existing purpose-created test route;
  no private start/end marker or account identifier is shown. Images are copied
  unchanged; retain source imagery attribution when distributing fixtures.
- **FX-IMG-002 (local only):** `tmp/local-fixtures/FX-IMG-002-amager.png` and
  `tmp/local-fixtures/Amager_rundt.gpx` are an additional realistic pair.
  They contain personal route/start-location information and must remain in
  Git-ignored storage. The optional local browser test skips when absent.
  The small map also supplies repeatable labels, markers, crossing paths and
  anti-aliased edge coverage without requiring personal files in CI.
- Browser tests derive JPEG/WebP variants and generate invalid/oversize
  boundary probes at runtime; these supplement the supplied visual fixtures.

`gpx-1.1.xsd` is the official Topografix GPX 1.1 schema downloaded from
`https://www.topografix.com/GPX/1/1/gpx.xsd` for offline export validation.

## FX-GPX-001-minimal-track.gpx

- **Fixture ID:** FX-GPX-001
- **Provenance:** Synthetic, created for Route Trace.
- **Expected content:** GPX 1.1 metadata and one track segment containing three
  points with elevation and UTC timestamps.

## FX-GPX-002-strava-wahoo-sanitised.gpx

- **Fixture ID:** FX-GPX-002
- **Provenance:** A user-supplied activity recorded by a Wahoo ELEMNT Bolt v2
  and exported from Strava as GPX.
- **Sanitisation:** The first and last 2 km were removed, the remaining activity
  was evenly sampled to 196 points, the track name was replaced, and all
  timestamps were shifted so the first retained point is
  `2020-01-01T09:00:00Z`.
- **Retained intentionally:** Coordinates outside the stated private areas,
  elevation, relative timestamp intervals, and Garmin TrackPointExtension
  heart-rate and temperature values.
- **Not committed:** The original full GPX and Wahoo FIT files.
- **Expected content:** One GPX 1.1 track and segment with real exporter
  structure and unsupported Garmin extension XML.

## FX-GPX-002-a-strava-wahoo-full-density-sanitised.gpx

- **Fixture ID:** FX-GPX-002-a
- **Provenance:** Derived from the same user-supplied Wahoo ELEMNT Bolt v2
  activity and Strava GPX export as FX-GPX-002.
- **Sanitisation:** The same private start and end portions were removed by
  retaining source points 299 through 7285 inclusive. The track name was
  replaced, and all timestamps were shifted so the first retained point is
  `2020-01-01T09:00:00Z`.
- **Retained intentionally:** All 6,987 interior points without sampling,
  coordinates outside the private endpoint areas, elevation, relative timestamp
  intervals, and Garmin TrackPointExtension values.
- **Not committed:** The original full GPX and Wahoo FIT files.
- **Expected content:** One full-density GPX 1.1 track and segment for import
  performance validation.

## FX-GPX-003-multiple-tracks-segments.gpx

- **Fixture ID:** FX-GPX-003
- **Provenance:** Synthetic, created for Route Trace.
- **Expected content:** Two tracks and three segments. The two segments in the
  first track are geographically separated to represent a deliberate gap.

## FX-GPX-004-gpx-studio-supplemented.gpx

- **Fixture ID:** FX-GPX-004
- **Provenance:** A user-supplied purpose-created GPX exported from gpx.studio.
- **Unmodified exporter content:** GPX creator and metadata, 39-point track,
  elevations, and four user-created waypoints with names and optional details.
- **Synthetic supplement:** A five-point route derived from the supplied track
  and two Route Trace fixture-extension elements provide parser coverage that
  gpx.studio does not export.
- **Sanitisation:** No personal identifiers, timestamps, or private movement
  history were present. The source describes a purpose-created test route.
- **Expected content:** Metadata, track and route points, four waypoints,
  elevation, common POI symbols, and unsupported extension XML in a non-GPX
  namespace.

## FX-GPX-006-endpoints-and-symbols.gpx

- **Fixture ID:** FX-GPX-006
- **Provenance:** Synthetic, created for Route Trace with user approval.
- **Expected content:** An open multi-segment track, a loop track, an open
  route, a loop route, and waypoints with known, unknown, and missing `sym`
  values. Segment boundaries are deliberately distinct from track endpoints.
- **Sanitisation:** All coordinates and labels are synthetic and contain no
  movement history or personal information.

## FX-ELE-001-elevation-coverage.gpx

- **Fixture ID:** FX-ELE-001
- **Provenance:** Synthetic, created for Route Trace with user approval.
- **Expected content:** Three equivalent short track samples with respectively
  complete, partial, and absent elevation. The complete sample has elevations
  `10, 15, 12, 20` metres for deterministic range and ascent/descent checks.
- **Sanitisation:** Coordinates are synthetic points near latitude/longitude
  zero and contain no movement history or identifiers.

## FX-GPX-005-full-schema-surface.gpx

- **Fixture ID:** FX-GPX-005
- **Provenance:** Synthetic, created from the official Topografix GPX 1.1 XSD
  with explicit user approval.
- **Expected content:** Every GPX 1.1 standard element and attribute is populated
  at least once, repeated links are represented, and opaque extensions occur at
  every schema-supported scope.
- **Sanitisation:** All coordinates, names, URLs, and identifiers are synthetic;
  the fixture contains no movement history or personal information.
