# Test fixtures

These files support parser, editing, and image-overlay tests. Provenance and
expected content are recorded below.

## Image fixtures and paired route

- **FX-IMG-001-small-route.png:** User-supplied digital map with a distinct red
  route, labels, POI markers and path crossings. Expected size: 816 × 995.
- **FX-IMG-003-distorted-route.png:** User-supplied distorted version of the
  FX-IMG-001 small map. Expected size: 900 × 800. For PBI-112, use it as
  the perspective-distorted input against the original geography. Reserve the
  five PBI-111 check landmarks for evaluation. Both images contain the same
  route stroke, so a same-image comparison alone cannot establish that the
  matcher will work against a base map without a route.
- **FX-PAIR-001:** Reuse FX-IMG-001-small-route.png with the original 39-point
  track in FX-GPX-004-gpx-studio-supplemented.gpx. The supplemental route is
  parser coverage, not the reference geometry for tracing.
- **Provenance and sanitisation:** Supplied by the user for project tests on
  2026-09-26. The small map depicts the existing purpose-created test route;
  no private start/end marker or account identifier is shown. Images are copied
  unchanged; retain source imagery attribution when distributing fixtures.
- **FX-IMG-002-amager.png / Amager_rundt.gpx:** User-supplied route-map image
  and matching 778-point GPX track; an additional FX-PAIR-001 example.
- Browser tests derive JPEG/WebP variants and generate invalid/oversize
  boundary probes at runtime; these supplement the supplied visual fixtures.

### PBI-111 calibration annotations

`PBI-111-landmarks.json` annotates the unchanged, user-supplied distorted image
in source pixels (origin at the top left). Four control landmarks span the
route's north/south and east/west extent. Coordinates come directly from the
original track; track indices are zero-based. Five independent checks use the
other route endpoint and the four supplied waypoint marker tips. Check points
are never part of the four-point acceptance fit. The extra-pair test adds only
the endpoint; the four waypoint checks remain independent.

Annotations were read visually on 2026-09-27, with magnified inspection of the
southern marker tips. They are approximate raster correspondences, not surveyed
ground truth. No source pixels, GPX coordinates or personal data were changed.
Maximum per-check tolerances are 12 source-image pixels and 15 ground metres,
allowing for stroke width, marker-tip reading and extrapolation beyond the
narrow route footprint. These are fixture-specific limits, not promised map
accuracy. Ground error is local Web Mercator distance corrected by the cosine
of landmark latitude. Fit residuals are inverse-mapped source-pixel distances;
the overall value is RMS over enabled pairs. An 8-pixel residual triggers an
inspection warning, not rejection or automatic exclusion.

The logic tests also exercise exact mathematical correspondences without
inventing or substituting raster/device fixtures. Curved paper deformation,
lens correction and arbitrary local warping are outside this fixture's scope.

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

## FX-ALIGN-001 — automatic alignment

Run `npx playwright test automatic-alignment map-reference` from
`src/RouteTrace.Web` after building the web app. The JSON describes the
native pixel frames, geographic controls and test transforms. The test
generates reference crops in memory from the existing images, replacing
strong red pixels from the left to approximate a map without route ink.
No new tile imagery is required. The matcher receives only pixels.

- Small (0.82×, +0.13 radians) and Amager (1.14×, −0.12 radians) require
  less than 4 reference pixels of error at each of five check positions.
- FX-IMG-003 against the small reference requires perspective correction.
  Two FX-PAIR-001 controls locate the reference in EPSG:3857. All five
  held-out PBI-111 landmarks must fall within 15 ground metres.
- Unrelated images, a blank map, repeated squares and 15% overlap must
  all return no reliable match.

These checks cover compatible cartography at comparable scales. The GPX
controls establish geography, not a second map source. TODO: measure
accuracy against independent map captures and compare different map styles.

## FX-MASK-001–003 — route-colour references

These one-bit PNGs correspond to FX-IMG-001–003 in order at native size.
White denotes visible red route ink. To regenerate, convert each original
to RGB with signed integer channels. Keep pixels where R − max(G, B) > 85
and |G − B| < 42. Retain eight-connected components larger than 100 pixels.
The masks were visually checked against the originals. Arrows, gaps and
occluded sections are not reconstructed.

Run `npx playwright test route-mask` in src/RouteTrace.Web after building.
On each image, at least 95% of white reference pixels must be selected and
fewer than 5% of selected pixels may be outside the reference. The worker
receives only the source image and the same default settings in every case.

The browser test keeps the original red case and generates green, blue,
cyan, magenta and yellow variants in memory. It selects red tones including
edge pixels (R − max(G, B) ≥ 30 and |G − B| ≤ 55), permutes channels and
reflects complementary colours around the channel midpoint. This may also
recolour similar red map symbols. It verifies every labelled route pixel
was swapped and scores the resulting mask against the unchanged labels.
These 18 cases cover saturated colour swaps on three maps. Low contrast,
muted ink and real exports from other palettes still need independent tests.

## Centreline ordering

The script tests in `centreline.test.ts` construct binary open strokes, a
closed loop, short and long gaps, a fork, a crossing and disconnected loops.
No geographic or routing service is involved. The phone test uses the small
image from FX-PAIR-001 and Amager. The small route should be an open line.
Amager contains junctions and obscured strokes, so the preview must flag
ambiguity and disable path acceptance. Paired GPX is reserved for geographic
comparison. Pixel ordering cannot establish geographic accuracy.

## PBI-150 — geographic trace comparison

Run `npx playwright test geographic-trace` in src/RouteTrace.Web after building.
The test automatically aligns FX-IMG-001 and FX-IMG-003 to a fixed FX-ALIGN-001
reference with red strokes suppressed. The two geographic controls establish
the reference frame. Neither worker receives GPX geometry. The mask and
centreline workers use default settings. The projection preserves simplified
vertices and samples intermediate positions at roughly 10 m intervals,
with a cap on additional points for large views.

The five independent FX-IMG-003 checkpoints and the FX-IMG-001 northern
path tip (535,158) must each be within 15 m. The latter was read from
FX-MASK-001 and corresponds to track index 38, outside the two controls.
Separately, report median and maximum nearest-segment distances in metres
from extracted samples to the original 39-point track and from those 39
vertices to the extracted polyline. The calculation uses a local tangent
plane near the fixture. The distances do not check travel direction or
constitute a pass threshold. The supplemental GPX route is excluded.
These are same-cartography comparisons using controlled reference imagery.
FX-IMG-002 currently stops for junction review before projection.
