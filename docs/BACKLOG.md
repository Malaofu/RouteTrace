# Product backlog

This is a planning document. Implementation agents should use the identifier in
`CURRENT_PBI.md` to read exactly one matching section, not this entire file.

Status values: `Not started`, `In progress`, `Blocked`, `Done`.

## PBI-000 — Repository and static application baseline

**Status:** Done

**Goal:** Establish a minimal .NET 10 solution that builds, tests, and publishes
the Web project as static assets.

**Tasks:**

- Create the solution and `Core`, `Web`, and `Core.Tests` projects.
- Enable nullable references, warnings, central package management, formatting,
  and deterministic builds.
- Add a minimal application shell and error boundary.
- Add build/test/publish commands to the README.
- Add CI that builds and tests; deployment can remain manual.
- Verify the published WebAssembly output can be served by a plain static file
  server.

**Acceptance criteria:**

- A clean clone can build and test with documented commands.
- Published output works from a static server.
- No production server/API, map package, authentication, or database has been
  added.

## PBI-010 — Interactive map shell

**Status:** Done

**Goal:** Display a world map suitable for later route and image overlays.

**Tasks:**

- Spike OpenLayers and MapLibre only as far as needed to choose one.
- Add a narrow TypeScript map adapter.
- Support pan, zoom, resize, and fit-to-bounds.
- Show required data-provider attribution.
- Select an initial development tile/style source.

**Acceptance criteria:**

- The map fills its intended application area and responds correctly to resize.
- Pan and zoom work on desktop.
- Attribution is visible.
- Razor components do not make low-level map-library calls.
- The selection and provider constraints are recorded in `DECISIONS.md`.

## PBI-020 — Canonical route model

**Status:** Done

**Goal:** Define the provider- and UI-independent representation used by later
GPX and editing features.

**Tasks:**

- Add coordinates, bounds, route documents, tracks, segments, points, routes,
  and waypoints.
- Represent optional elevation and time.
- Represent segment discontinuities explicitly.
- Add basic model validation and bounds calculation.

**Acceptance criteria:**

- `Core` contains no browser or map-library dependencies.
- Tests cover empty documents, multiple tracks, multiple segments, bounds, and
  invalid coordinates.
- The model does not prematurely include every GPX schema field.

## PBI-030 — GPX import and validation

**Status:** Done

**Goal:** Import GPX 1.1 into the canonical model and report useful errors.

**Tasks:**

- Add browser file selection and drag-and-drop.
- Parse metadata, tracks, segments, route points, waypoints, elevation, and
  timestamps.
- Preserve unsupported extension XML where practical.
- Reject malformed XML and invalid coordinates with user-readable errors.
- Add representative fixtures.

**Acceptance criteria:**

- Valid GPX files create the expected canonical document.
- Multiple tracks and segments remain distinct.
- Invalid input does not crash the application.
- Imported files are processed locally.
- Parser tests do not require a browser.

## PBI-040 — GPX map visualisation

**Status:** Done

**Goal:** Display imported tracks, routes, segment breaks, and waypoints.

**Tasks:**

- Convert WGS 84 domain geometry at the map-adapter boundary.
- Render all supported geometry types distinctly.
- Fit the map to imported content.
- Provide selection/highlighting for a track or segment.

**Acceptance criteria:**

- A multi-track fixture renders correctly.
- Disconnected track segments are not joined visually.
- Waypoints appear at the correct locations.
- Importing an empty document produces an intentional empty state.

## PBI-050 — GPX inspector and statistics

**Status:** Done

**Goal:** Explain what is inside an imported GPX file.

**Tasks:**

- Display metadata and counts for tracks, routes, segments, points, and
  waypoints.
- Calculate distance per segment and total distance.
- Display elevation range and ascent/descent only when meaningful.
- Display time range/duration when timestamps exist.
- Identify extension namespaces without attempting to understand all of them.

**Acceptance criteria:**

- Calculations are covered by fixed tests.
- Missing elevation/time is represented as missing, not zero.
- Segment gaps do not contribute a straight-line distance.
- The user can correlate an inspector item with map highlighting.

## PBI-051 — Loading performance

**Status:** Done

**Goal:** Load large GPX files in a reasonable time

**Tasks:**

- Figure out why files with many points loads very slowly
- Improve the performance of loading large gpx files

**Acceptance criteria:**

- Import of large gpx files run in reasonable time

## PBI-060 — GPX export and round trip

**Status:** Done

**Goal:** Export the canonical document as valid GPX 1.1.

**Tasks:**

- Write ordered GPX 1.1 XML with a required creator.
- Export through a browser download.
- Preserve tracks, segments, routes, waypoints, elevation, and time.
- Preserve supported opaque extensions.
- Validate output against the GPX schema in tests.

**Acceptance criteria:**

- Import → export → import retains the supported semantic model.
- Separate segments remain separate.
- Output opens in at least one independent GPX viewer.
- Unknown extensions are either retained or explicitly reported as omitted.

## PBI-061 — Restore Release AOT CI

**Status:** Complete

**Goal:** Make the clean CI runner build and publish the existing AOT-compiled
Blazor WebAssembly application.

**Tasks:**

- Install the .NET `wasm-tools` workload after selecting the SDK and before the
  Release build.
- Preserve the repository's existing action-version pinning convention.
- Run the existing format, build, test, publish, and browser-performance checks.
- Document the corresponding local prerequisite without weakening AOT.

**Acceptance criteria:**

- A clean CI run completes the Release build and publish.
- The published application remains WebAssembly AOT compiled.
- Existing .NET and Playwright checks still pass.
- No fixture is required and no product behaviour changes.

## PBI-062 — Establish the engineering quality baseline

**Status:** Complete

### Goal

Establish a maintainable quality baseline before further feature development.
Identify and correct architectural drift, unnecessary complexity, regressions,
and violations of documented project decisions.

This PBI must not become an unrestricted rewrite of the application.

### Scope

- Verify that completed PBI behaviour remains functional unless explicitly
  superseded by a later PBI or decision.
- Compare the implementation with the current architecture and decisions.
- Review separation between:
  - Razor markup
  - component styling
  - C# application and domain logic
  - TypeScript browser interoperability
  - configuration
  - static media and icons
- Identify unnecessary abstractions, dependencies, duplication, dead code,
  premature extensibility, and other YAGNI violations.
- Review nullable handling and unjustified use of the null-forgiving operator.
- Review styling for `!important`, global leakage, embedded media, and
  component-style violations.
- Review files and types for unclear or excessive responsibility.
- Review whether language usage is modern, readable, and appropriate.
- Add or refine deterministic quality checks where they provide immediate value.
- Record material problems as focused follow-up PBIs rather than expanding this
  PBI indefinitely.

### Implementation principles

- Prefer small, safe corrections over broad refactoring.
- Do not change user-visible behaviour except to repair a regression.
- Do not add abstractions merely to make the architecture appear cleaner.
- Do not add a package when built-in tooling is sufficient.
- Keep TypeScript limited to browser APIs, map-library adaptation, and JavaScript
  interop that cannot reasonably be implemented in Blazor/C#.
- Keep domain rules, validation, workspace state, GPX processing, and other
  application behaviour in C#.
- A later PBI may supersede an earlier decision, but must update the applicable
  decision or architecture documentation explicitly.

### Acceptance criteria

- The solution builds without warnings.
- The complete automated test suite passes.
- Existing formatting and analyzer checks pass.
- Completed PBI acceptance criteria have been checked for regression, with
  automated coverage used where available.
- Unprotected behaviour considered important enough to preserve has either:
  - received regression coverage, or
  - been recorded as a focused follow-up task.
- Architectural decisions are classified as:
  - compliant,
  - drifted,
  - superseded, or
  - not yet applicable.
- Confirmed low-risk drift has been corrected.
- Larger refactorings have been captured as separate PBIs.
- No unjustified business logic remains in TypeScript.
- No unjustified null-forgiving operators or `!important` declarations remain.
- Documentation describes the current state rather than accumulating an
  implementation diary.
- No new test fixtures are required; existing fixtures are reused.

### Out of scope

- Large-scale redesign.
- Replacing working libraries without a demonstrated problem.
- Performance optimisation without evidence of a relevant bottleneck.
- Cosmetic refactoring across otherwise unaffected features.
- Automatically modifying code based only on textual pattern matching.

### Review result

- The second audit confirmed that PBI-063 through PBI-066 made explorer,
  component, GPX-codec, and OpenLayers responsibilities independently
  reviewable without regressing their protected behaviour.
- D-001, D-002, D-004, D-005, D-007, D-009, and D-011 through D-021 are
  compliant. D-003 and D-008 are not yet applicable, no decision is superseded,
  and D-010 has application-chrome token drift recorded as PBI-069.
- The unimplemented PBI-030 drag-and-drop path is recorded as PBI-067. Menu and
  explorer export duplication plus excessive `ApplicationMenu` responsibility
  are recorded as PBI-068.
- Theme selection now has browser coverage; valid ARIA state and the
  pre-initialisation click race were repaired. Substantial theme interop moved
  from Razor to code-behind, and unused HTTP registration/imports were removed.
- TypeScript now rejects unused declarations, unchecked indexed access,
  implicit fallthrough, and incomplete returns. OpenLayers geometry access was
  guarded so no TypeScript non-null assertion remains.
- Remaining C# null-forgiving operators are framework-populated Blazor
  injection properties. Remaining `!important` declarations are limited to
  screen-reader-only and reduced-motion accessibility overrides.
- TypeScript contains browser storage, browser event, projection, and
  rendering-adapter logic only; domain validation, workspace state, GPX, and
  statistics remain in C#.
- Final verification passed formatting, strict TypeScript, a warning-free
  Release build, AOT publish, 72 .NET tests, and 16 published browser tests.
  Full-density medians were 496.1 ms total and 0.7 ms busy feedback; export was
  73.7 ms. The published import ceiling is 1,000 ms: a hard regression limit
  with CI-runner headroom rather than the earlier uncalibrated 500 ms value.

## PBI-063 — Decompose document explorer responsibilities

**Status:** Complete

**Goal:** Reduce the responsibility of the document explorer without changing
its user-visible behaviour or workspace model.

**Tasks:**

- Separate semantic tree rendering from context-action and dialog state.
- Keep selection, visibility, appearance, metadata, focus, close, and export
  behaviour on the existing shared workspace command paths.
- Preserve keyboard and pointer accessibility and avoid per-point UI nodes.
- Add component-level coverage where extraction creates independently testable
  interaction logic; retain the existing browser regression suite.

**Acceptance criteria:**

- No component combines tree rendering, multi-selection, context-menu
  positioning, appearance editing, metadata editing, and GPX export orchestration.
- Existing document-explorer and context-action browser tests pass unchanged.
- Workspace persistence and exported canonical GPX remain unchanged.
- The solution builds without warnings and all automated checks pass.

## PBI-064 — Extract substantial Razor component logic

**Status:** Complete

**Goal:** Keep substantial Blazor component behaviour in code-behind files so
Razor files remain readable descriptions of rendered structure.

**Tasks:**

- Move the non-trivial `@code` sections from `Home`, `ApplicationMenu`,
  `DocumentExplorer`, `MapViewport`, and `WorkspacePanel` into matching
  `.razor.cs` partial classes.
- Keep small presentation-only components inline where separation would add
  navigation cost without improving comprehension.
- Preserve feature namespaces, dependency injection, disposal, and component
  parameter contracts.

**Acceptance criteria:**

- The listed Razor files primarily contain markup and directives.
- Extracted code-behind classes remain feature-scoped and do not introduce a
  generic base-component abstraction.
- Existing .NET and Playwright tests pass without user-visible changes.

## PBI-065 — Decompose GPX codec internals

**Status:** Complete

**Goal:** Make the GPX importer and exporter easier to reason about without
changing their canonical model, streaming, preservation, or output semantics.

**Tasks:**

- Separate parser state and element handling from public import orchestration.
- Separate schema writing, preserved-content restoration, and XML helper
  concerns where each extracted unit has a clear invariant.
- Prefer guard clauses and pattern switches where they flatten state handling;
  retain conditional logic where ordering or ownership is the central concern.

**Acceptance criteria:**

- No GPX codec source file requires understanding import/export orchestration,
  XML traversal, and preserved-content bookkeeping at once.
- Existing fixtures round-trip identically and malformed input remains readable.
- Performance budgets and all automated checks pass.

## PBI-066 — Decompose the OpenLayers adapter

**Status:** Complete

**Goal:** Separate map lifecycle, feature synchronisation, and feature styling
without leaking OpenLayers details outside the TypeScript adapter boundary.

**Tasks:**

- Extract marker/style construction from map lifecycle and document updates.
- Keep boundary DTOs small, serialisable, and aligned with the existing C# map
  geometry contracts.
- Avoid a framework or generic plug-in layer; preserve the current single map
  adapter entry point used by Blazor.

**Acceptance criteria:**

- Map lifecycle, geometry synchronisation, and feature styling can be reviewed
  independently.
- Projection and OpenLayers types remain confined to TypeScript.
- Existing endpoint, POI, selection, and multi-document tests pass unchanged.

## PBI-067 — Restore drag-and-drop GPX import

**Status:** Complete

**Goal:** Deliver the drag-and-drop import path promised by PBI-030 without
creating a second GPX-processing workflow.

**Tasks:**

- Add a clear drop target while retaining the existing File menu picker.
- Route dropped GPX files through the same size limit, parser, feedback, and
  workspace-addition path as picker imports.
- Keep drag-and-drop browser handling behind a narrow interop boundary.
- Cover successful and invalid dropped files in the browser suite.

**Acceptance criteria:**

- A GPX file can be imported by dropping it onto the application.
- Picker and drop imports produce the same document and user feedback.
- An invalid or oversized dropped file does not replace the valid workspace or
  crash the application.
- Imported content remains browser-local.

## PBI-068 — Consolidate document import and export orchestration

**Status:** Complete

**Goal:** Keep the application menu focused on interaction state and use one
document-export path from menu, keyboard, and explorer actions.

**Tasks:**

- Extract GPX import and export/download orchestration from the application-menu
  component into focused feature collaborators.
- Reuse the same export operation and filename rules from the File menu and
  document-explorer context action.
- Preserve performance marks, omission feedback, command availability, and
  component-owned notice presentation.
- Avoid a generic command bus or framework while only these operations need it.

**Acceptance criteria:**

- `ApplicationMenu` no longer owns GPX parsing, serialisation, and browser
  download implementation details alongside menu interaction state.
- Menu, shortcut, and explorer exports share execution and filename behaviour.
- Existing import, export, accessibility, and performance tests pass.
- Focused non-visual tests cover the extracted branching logic.

## PBI-069 — Complete semantic theme coverage

**Status:** Complete

**Goal:** Make light, dark, and automatic themes consistently apply to
application chrome rather than leaving major components permanently dark.

**Tasks:**

- Replace hard-coded chrome colours in menus, the document explorer, context
  actions, and dialogs with the existing semantic theme properties.
- Keep map symbols and map-overlay contrast colours explicit where their
  rendering context justifies it.
- Check focus, disabled, hover, border, and text contrast in both themes.
- Extend browser coverage to verify representative computed styles change with
  the selected theme.

**Acceptance criteria:**

- Major application panels and dialogs visibly follow light and dark themes.
- Auto follows live operating-system preference changes and explicit choices
  survive reloads.
- No component duplicates the global light/dark palette.
- Theme controls and affected interactions remain keyboard accessible.

## PBI-070 — Browser-local workspace persistence

**Status:** Complete

**Goal:** Save and reopen a multi-document workspace without login or cloud
storage.

**Tasks:**

- Define a workspace containing stable document IDs, multiple canonical route
  documents, and an active-document ID.
- Define a versioned workspace-storage DTO and store it in IndexedDB.
- Persist workspace updates automatically and restore the most recently active
  workspace on startup.
- List, name, reopen, and delete saved workspaces.
- Handle incompatible/corrupt saved data without breaking the application.
- Keep derived map features and component state out of the persisted format.

**Acceptance criteria:**

- A workspace containing more than one route document survives browser refresh
  and application restart without an explicit save or reopen action.
- Workspace deletion requires deliberate user action.
- Storage schema version is explicit.
- Images are not yet persisted unless required by this PBI's implementation.

## PBI-071 — Application menu and command surface

**Status:** Complete

**Goal:** Give file, edit, and view actions a central, extensible home without
covering the map with permanent controls.

**Tasks:**

- Add a compact application menu suitable for desktop and narrow layouts.
- Move existing import and export actions into the File menu.
- Share command availability between menus, keyboard shortcuts, and any
  contextual buttons.
- Implement keyboard navigation, focus management, and dismissal behaviour.

**Acceptance criteria:**

- Existing GPX import and export remain available from one predictable place.
- Disabled or unavailable commands cannot execute.
- The menu is usable by keyboard and does not interfere with map interaction.
- New commands can be added without adding permanent map controls.

## PBI-072 — Multi-document workspace

**Status:** Complete

**Goal:** Open and compare several GPX documents on the same map.

**Tasks:**

- Import one or more GPX files into the current workspace without replacing
  existing documents.
- Track active, selected, and visible state independently.
- Render every visible document with a distinguishable default style.
- Activate, close, and export individual documents.
- Preserve the last valid workspace when one import fails.

**Acceptance criteria:**

- At least three imported GPX documents can be displayed simultaneously.
- Changing the active document does not hide the other visible documents.
- Closing one document does not alter another document's canonical data.
- Export targets the intended document.

## PBI-073 — GPX document explorer

**Status:** Complete

**Goal:** Show the structure of every open GPX document in a coherent workspace
panel.

**Tasks:**

- Add a collapsible right-side explorer, using a drawer on narrow layouts.
- Keep the desktop explorer beside the map so collapsing it returns its width
  to the map; preserve expansion independently from active selection.
- Show document, waypoint, route, track, and segment hierarchy with useful
  names and counts.
- Synchronise explorer selection with map highlighting and focus.
- Keep individual track points out of the normal tree and avoid eager creation
  of thousands of UI nodes.

**Acceptance criteria:**

- The complete GPX fixture can be understood from the explorer hierarchy.
- Selecting a route, track, segment, or waypoint identifies it on the map.
- The full-density fixture does not create a tree item per track point.
- The explorer can be hidden without losing workspace state.
- Clicking a semantic row makes it active without changing expanded nodes;
  visibility is represented consistently at each semantic level.
- Selecting a document, track, or waypoint group represents its complete
  semantic subtree for highlighting and later context actions.

## PBI-074 — Context actions and presentation settings

**Status:** Done

**Goal:** Provide node-specific actions and project-local display settings from
the document explorer.

**Tasks:**

- Expose the same actions through a pointer-positioned right-click menu and
  keyboard context-menu invocation.
- Support activate, focus, show/hide, colour, export, and close where applicable.
- Model document and child visibility and colour overrides with clear
  inheritance.
- Show effective inherited colours in the explorer and allow child overrides
  to reset to their parent.
- Edit supported GPX text through Info dialogs and persist edits across reloads.
- Persist presentation settings in the workspace rather than vendor GPX
  extensions.

**Acceptance criteria:**

- Available actions match the selected node type.
- Colour and visibility changes affect display without changing exported GPX.
- Context actions are usable without a mouse.
- Future editing commands can use the same command surface.

## PBI-075 — Route endpoints and POI symbols

**Status:** Done

**Goal:** Make route direction and imported points of interest immediately
recognisable on the map.

**Tasks:**

- Add derived start and finish markers for displayed tracks and routes.
- Handle overlapping endpoints for loops without obscuring both meanings.
- Map common GPX waypoint `sym` values through an application-owned icon
  catalogue.
- Use a generic fallback for missing or unknown symbols.
- Keep start/finish markers as presentation data and preserve waypoint symbols
  as GPX data.

**Acceptance criteria:**

- Direction endpoints are legible at ordinary map zoom levels.
- Known, unknown, and missing waypoint symbols render safely.
- Multi-segment tracks receive one track start and finish, not markers on every
  segment boundary.
- Export does not add device-specific icon extensions.

## PBI-076 — Existing-elevation profile

**Status:** Complete

**Goal:** Visualise elevation already present in an imported GPX document
without calling an elevation provider.

**Tasks:**

- Plot elevation against cumulative distance for the active selection.
- Represent missing elevation as gaps rather than zero.
- Synchronise chart hover/focus with a map position where practical.
- Make the profile collapsible and responsive.

**Acceptance criteria:**

- Complete, partial, and absent-elevation fixtures are represented honestly.
- Track segment boundaries do not create implied distance or elevation changes.
- The feature performs no network request.
- PBI-076 may be deferred without blocking manual route editing.

## PBI-077 — Phone-friendly side panels

**Status:** Complete

**Goal:** Keep the map accessible when switching between Workspace, Inspector
and Explorer on a phone.

**Reported on:** iPhone 16 Pro. Side panels take up the screen and do not
follow expected phone interaction conventions.

**Acceptance criteria:**

- Opening a document leaves a usable map. On narrow screens, open panels on
  demand, one at a time, with an obvious way to return to the map.
- Let phone users tap or swipe up to open Explorer and access its context
  actions without a right-click.
- Support a familiar swipe to dismiss the panel and a visible close control.
  Scrolling content must not dismiss the panel or move the map behind it.
- Respect safe areas in portrait and landscape. Preserve selection, map position
  and unsaved edits when closing a panel or rotating the phone.
- Verify on an iPhone 16 Pro and record device results separately from browser
  emulation. Check that desktop panel controls remain usable.

This focused fix can precede the broader PBI-175 redesign.

## PBI-080 — Manual route editing

**Status:** Complete

**Goal:** Allow a user to create and adjust an unrouted line on the map.

**Tasks:**

- Add, move, insert, and delete ordered editing points.
- Edit a selected existing track segment or GPX route without replacing the
  surrounding document.
- Insert by clicking or dragging the existing line, redraw during the gesture,
  and offer point deletion from a point context menu.
- Choose or reverse direction and select a starting point for a loop.
- Establish reusable undo/redo history for the editing workflows that follow.
- Clear recent edits without bypassing that history.
- Convert the edited line into canonical track geometry.

**Acceptance criteria:**

- The complete edit workflow works without a routing provider.
- Direction is visible.
- Undo and redo cover the operations introduced by this PBI.
- The result exports as GPX.
- Existing routes and segments support direct insertion, live drag preview,
  arbitrary point deletion, and preservation of unaffected GPX content.

**Implemented:** Explorer context menus create documents, routes, and segments,
then edit or delete routes and segments in place. OpenLayers line editing
provides click/drag insertion and live redraw; points support drag movement and
right-click deletion, including after clearing a segment. Editing displays
start/finish markers, supports keyboard undo/redo, and uses an Escape
keep/discard flow. Unaffected document content and point metadata are retained,
and normal workspace persistence and GPX export remain authoritative. Follow-up
verification covers theme-aware exit confirmation, pointer-relative background
menus, and insertion as the first gesture after entering edit mode.

## PBI-090 — Bicycle routing between anchors

**Status:** Complete

**Goal:** Replace straight lines between selected anchors with bicycle-routed
geometry.

**Tasks:**

- Define the minimum provider-neutral routing contract.
- Integrate one bicycle-routing provider.
- Retain anchors separately from calculated geometry.
- Display progress, failure, and no-route states.
- Recalculate only affected legs after an anchor edit where practical.

**Acceptance criteria:**

- Ordered anchors produce a continuous bicycle route.
- Moving one anchor updates the result.
- Provider failure does not destroy the last valid route.
- Provider choice and client-side credential implications are documented.

**Delivered:** Route and segment geometry now retains explicit anchor indices;
GPX imports heuristically elevate endpoints and significant direction changes,
while workspace schema 4 preserves subsequent anchor edits outside GPX. The
configurable BRouter adapter offers Cycling, Gravel, and MTB modes, remembers
the latest selection, recalculates only changed legs (or all legs after a mode
change), and commits geometry only after every affected leg succeeds. Direction
arrows are spaced by rendered distance and capped rather than repeated for
every calculated point.

## PBI-100 — Local image import and overlay

**Status:** Complete

**Goal:** Display a user-supplied route image above the map without uploading it.

**Tasks:**

- Accept common browser-supported raster formats.
- Validate file type, image dimensions, and a reasonable size limit.
- Display the image as an overlay with an opacity control.
- Remove and replace the image.

**Acceptance criteria:**

- The imported image remains local.
- The map is usable through or around the overlay.
- Large/invalid files produce useful feedback.
- Removing the image releases browser resources.

## PBI-110 — Image placement and calibration

**Status:** Complete

**Goal:** Align the imported image with the geographic map.

**Tasks:**

- Support translation, scale, rotation, and opacity.
- Add a simple control-point calibration workflow.
- Persist the image transformation as project data.
- Show enough controls to refine alignment without obscuring the map.

**Acceptance criteria:**

- Alignment survives reopening a saved project.
- At least two known points can establish a useful transform.
- Coordinates and projection conversions are isolated from UI components.
- Perspective/warping beyond the selected transform is explicitly deferred.

## PBI-111 — Multi-point and perspective image calibration

**Status:** Complete

**Goal:** Align imperfect screenshots and flat photographed/scanned maps using
multiple landmark pairs, including correction of perspective distortion.

**Prerequisite:** PBI-110. Scheduled before PBI-120.

**Tasks:**

- Support adding, editing, removing and temporarily excluding any number of
  image/map control-point pairs, with numbered markers on both views.
- Retain rotation/uniform-scale calibration (two distinct pairs minimum), add
  affine calibration (three non-collinear pairs minimum), and add projective
  calibration/homography (four pairs in general position minimum). Explain
  these as simple alignment, stretch/skew, and perspective correction in the UI.
- Fit overdetermined sets rather than using only the minimum points. Show
  per-point residuals and overall fit error, and flag poorly distributed,
  degenerate or conflicting point sets without silently discarding user input.
- Preview the transformed image; allow applying, cancelling and undoing a
  calibration. Reject singular or unstable transforms and transformations with
  invalid mappings across the image extent.
- Persist the transform model and control points with backward-compatible
  loading of PBI-110 workspaces. Keep rendering and pixel/geographic conversion
  consistent so PBI-150 can use the same saved transform.
- Keep point-picking instructions short and contextual, with visible current
  step, selected pair, apply/cancel and map access. Do not extend the current
  nested scrolling panel as the interaction design.

**Acceptance criteria:**

- Four well-distributed pairs align the perspective-distorted fixture within
  documented fixture tolerances; additional pairs contribute to the fit.
- Accuracy is checked at independent landmarks, not solely at the fitted
  points. Residuals are described as fit error, not guaranteed map accuracy.
- Users can identify and repair a misplaced pair. Degenerate/unstable input
  leaves the last valid alignment intact with actionable feedback.
- Alignment and editable pairs survive reopening; existing two-point
  workspaces retain their placement.
- Coordinate/projection logic remains outside UI components and route-domain
  models; images remain browser-local and GPX remains unaffected.
- Non-planar paper deformation, lens correction and arbitrary local rubber-sheet
  warping remain explicitly out of scope.

## PBI-112 — Automatic alignment within a reference map area

**Status:** Complete — verified against generated FX-ALIGN-001 references

**Goal:** Propose an image alignment by matching shared map detail within a
user-selected geographic map area, reducing manual landmark picking.

**Prerequisite:** PBI-111. Scheduled after PBI-111 and before PBI-120; automatic
alignment is an optional workflow, not a dependency of manual tracing.

**Tasks:**

- Let the user choose a bounded reference map area containing the image's
  footprint. Start with compatible map styles and enough shared visual detail;
  do not attempt worldwide location search or promise cross-style recognition.
- Establish a browser-readable, geographically referenced map-pixel source
  behind a narrow adapter. Verify source permissions, attribution, CORS/canvas
  access, and permitted request limits before choosing an implementation.
  No production proxy or image-upload service is introduced.
- Match map landmarks/features locally, reject outliers, and estimate a
  supported PBI-111 transform. Treat route strokes, labels, markers, repeated
  patterns and partial overlap as sources of possible false matches.
- Require enough spatially distributed supporting matches and check geometric
  plausibility. Show the proposed overlay, supporting matches and fit quality;
  provide explicit apply/reject and manual refinement using the shared editor.
- Bound processing time and memory; provide progress and cancellation without
  freezing map interaction. Keep the previous alignment until the user applies
  a proposal, and make application undoable.
- Record supported map/style/scale conditions and fixture-based acceptance
  thresholds, including conditions under which the feature declines to align.

**Acceptance criteria:**

- Known positive reference-crop fixtures align within documented tolerances at
  independent landmarks, including crop/scale/rotation and perspective cases.
- Unrelated, feature-poor, repetitive and insufficient-overlap examples produce
  an understandable no-reliable-match result rather than a misleading success.
- Insufficient pixel access or unsupported styles have actionable feedback and
  a manual-calibration fallback; normal tile requests never upload the image.
- A candidate never silently replaces existing alignment. Apply, undo, cancel,
  save and reopen preserve the expected image placement.
- Evaluation is reproducible against fixed reference crops, independent of
  changes to live map tiles. A live-source smoke check is recorded separately.

## PBI-120 — Manual routed tracing over an image

**Status:** In progress — paired export verified with replayed routing

**Goal:** Recreate an image route by placing a relatively small number of
anchors and routing between them.

**Tasks:**

- Combine image overlay, route anchors, and bicycle routing in one workflow.
- Make overlay visibility/opacity quick to toggle.
- Allow forcing additional anchors where the router chooses the wrong road.
- Allow reversing the complete route.

**Acceptance criteria:**

- A representative route image can be recreated and exported.
- The user can correct an incorrect routed leg.
- The workflow requires significantly fewer points than tracing the complete
  geometry manually.
- This PBI does not attempt automatic pixel extraction.

## PBI-130 — Route-colour segmentation

**Status:** Not started

**Goal:** Produce an editable pixel mask for a visually distinct route line.

**Tasks:**

- Evaluate a client-side image-processing implementation.
- Let the user sample the route colour.
- Provide tolerance and cleanup controls.
- Preview the resulting binary mask.
- Keep processing off the UI thread where necessary.

**Acceptance criteria:**

- A defined fixture set produces usable masks.
- Processing occurs locally.
- The user can correct imperfect colour selection.
- This PBI outputs a mask, not geographic route geometry.

## PBI-140 — Centreline and ordered pixel trace

**Status:** Not started

**Goal:** Convert a route mask into a simplified, directed pixel-space line.

**Tasks:**

- Close small gaps and remove small isolated regions.
- Skeletonise the mask.
- Build a graph from the skeleton.
- Let the user choose start and direction.
- Detect branches, crossings, and ambiguous ordering.
- Simplify the selected pixel path.

**Acceptance criteria:**

- Simple open and loop fixtures produce ordered paths.
- Crossings/branches are reported rather than silently resolved.
- Start and direction can be corrected.
- The result remains in image-pixel coordinates.

## PBI-150 — Geographic extracted trace

**Status:** Not started

**Goal:** Transform an ordered pixel trace into approximate WGS 84 geometry.

**Tasks:**

- Apply the saved image calibration transform.
- Convert through the map projection to WGS 84.
- Simplify/resample geometry for later matching.
- Display the approximate line independently from routed geometry.

**Acceptance criteria:**

- Known fixture pixels map to expected coordinates within defined tolerances.
- The approximate line follows the calibrated image.
- Calibration errors can be distinguished from map-matching errors.

## PBI-160 — Bicycle-network map matching

**Status:** Not started

**Goal:** Match an approximate directed trace to a legal bicycle network.

**Tasks:**

- Define a provider-neutral map-matching request/result.
- Integrate one map-matching implementation.
- Request cycling-aware costing.
- Retain confidence or diagnostic information when the provider supplies it.
- Preserve the original approximate line for comparison.

**Acceptance criteria:**

- Representative traces snap to connected rideable geometry.
- Direction and access restrictions are respected as far as the provider
  supports them.
- Unmatched portions are visible.
- Provider behaviour and limitations are documented.

## PBI-170 — Ambiguity and correction workflow

**Status:** Not started

**Goal:** Allow the user to inspect and repair uncertain or incorrect matches.

**Tasks:**

- Highlight low-confidence, unmatched, or unusually divergent sections.
- Allow adding a forced via point.
- Allow selecting an alternative or manually replacing a section.
- Re-run only the affected match where practical.
- Keep an undoable edit history.

**Acceptance criteria:**

- The user can repair each failure represented in the fixture set.
- Automatic reruns do not discard manual corrections without warning.
- Export uses the reviewed geometry.

## PBI-175 — Image-to-route workflow and interaction redesign

**Status:** Not started

**Goal:** Make the complete import, alignment, tracing, correction and export
workflow understandable and efficient without nested corner panels, buried
actions or competing map overlays.

**Prerequisites:** PBI-120 and PBIs 130–170; incorporate PBI-111/112 calibration
capabilities. Scheduled after PBI-170 so the complete workflow informs the design.
Basic usability fixes in earlier PBIs must not wait for this redesign.

**Tasks:**

- Review the complete manual and assisted image-to-route journeys using the
  supplied fixtures. Identify confusing modes, unnecessary clicks, hidden
  actions and interference between image tools, inspector, workspace and map.
- Design and implement a coherent task-oriented tool surface with a clear
  current mode and next action. Keep import/alignment/tracing/correction/export
  discoverable without imposing a rigid wizard on experienced users.
- Replace nested dropdown/disclosure panels and nested scrolling regions.
  Separate optional explanatory help from the working controls; keep the
  active task's primary actions visible without scrolling through prose.
- Provide direct map interaction where appropriate and persistent access to
  apply/cancel, undo/redo and image visibility/opacity while working.
- Make panels responsive and deliberately coordinated so tools and instructions
  do not cover the points being edited. Support desktop and narrow/touch layouts,
  keyboard operation, clear focus states and accessible control labels.
- Run and record task-based usability checks and regressions across the full
  journey, including errors, cancellation, saved-workspace resume and switching
  between manual and automatic steps.

**Acceptance criteria:**

- A user can import an image, align it, trace or extract a route, correct an
  incorrect section and export through discoverable, consistently placed actions.
- Primary actions and current mode/selection are visible during each task;
  completing a task never requires finding a trigger buried between help text.
- The main tool surface has no nested scrolling regions or nested disclosures
  required for common actions. Secondary details can be collapsed without
  hiding essential controls or status.
- Point picking, dragging, zooming and route editing remain usable with the
  active tools open at documented desktop and narrow viewport sizes.
- Keyboard and touch users can complete the core tasks; errors explain a
  recovery action and cancellation does not discard valid work unexpectedly.
- Record usability observations and resolved issues, alongside passing functional
  regression tests. This is an interaction redesign, not just cosmetic restyling.

## PBI-180 — Elevation enrichment

**Status:** Not started

**Goal:** Add optional elevation and an elevation profile to planned routes.

**Tasks:**

- Define an elevation-provider boundary.
- Sample elevation at an appropriate interval.
- Avoid excessive API requests.
- Show source and missing-data state.
- Recalculate ascent/descent using documented smoothing rules.

**Acceptance criteria:**

- Enrichment is optional and does not block GPX export.
- Existing elevation is not silently overwritten.
- Unit and smoothing rules are tested and documented.

## PBI-190 — POIs, custom waypoints, and cue model

**Status:** Not started

**Goal:** Add portable points of interest and establish a provider-neutral cue
model.

**Tasks:**

- Create/edit named waypoints with description and type.
- Associate waypoints with the route without confusing them with geometry
  points.
- Model manoeuvres/cues independently from GPX extensions.
- Determine what can be represented portably in standard GPX.

**Acceptance criteria:**

- Waypoints round-trip through GPX.
- Unsupported device-specific semantics are identified.
- Route geometry remains valid without cues.

## PBI-200 — Course formats and device compatibility

**Status:** Not started

**Goal:** Evaluate richer navigation exports and maintain real-device
compatibility evidence.

**Tasks:**

- Evaluate TCX Course and FIT Course output.
- Map the internal cue/POI model to supported fields.
- Create representative GPX/TCX/FIT fixtures.
- Test imports through Wahoo and at least one Garmin workflow.
- Document which device generates turns and which cues are embedded.

**Acceptance criteria:**

- Standard GPX remains available.
- Any added format has automated structural validation.
- Manual compatibility results include device/service, firmware/app version,
  date, and observed behaviour.
- Do not claim universal compatibility from a single successful import.

## PBI-210 — Development orchestration and telemetry

**Status:** Not started

**Goal:** Add optional Aspire-based local orchestration and browser telemetry
without changing the statically hosted production application.

**Tasks:**

- Add an Aspire AppHost for local development.
- Evaluate the Aspire Blazor hosting integration and development Blazor Gateway
  for the pinned .NET SDK.
- Pin and document a compatible Aspire version and record whether the required
  integration remains preview.
- Forward browser OpenTelemetry through a development-only, same-origin
  endpoint to the local Aspire dashboard.
- Document local startup and a browser-telemetry smoke check.

**Acceptance criteria:**

- The AppHost runs the Web project and exposes the Aspire dashboard.
- A documented smoke check demonstrates browser telemetry in the dashboard.
- A normal Web project publish still produces static assets that run without
  AppHost, the gateway, or a telemetry backend.
- No dashboard credentials or telemetry ingestion secrets are exposed to the
  browser.
- No production server or production telemetry dependency is introduced.

## PBI-220 — Azure Static Web Apps infrastructure

**Status:** Not started

**Goal:** Define the optional Azure hosting resources as repeatable
infrastructure without changing the static application architecture.

**Tasks:**

- Define Azure Static Web Apps and required configuration using Bicep.
- Parameterise resource names, location, and environment-specific values.
- Configure client-side routing, static asset behaviour, and safe application
  settings.
- Document provisioning and removal.

**Acceptance criteria:**

- A clean Azure environment can be provisioned from source-controlled IaC.
- The infrastructure introduces no production application server.
- No secret is committed or embedded in the browser application.
- Provisioning remains independent of optional Aspire development tooling.

## PBI-230 — Automated static deployment

**Status:** Not started

**Goal:** Deploy a verified static release through CI after the core product is
useful.

**Tasks:**

- Build, test, and publish the AOT WebAssembly application before deployment.
- Deploy the published `wwwroot` output to the provisioned Static Web App.
- Prefer short-lived or platform-managed CI credentials where supported.
- Add a production smoke check and document recovery from a failed deployment.

**Acceptance criteria:**

- Deployment occurs only after all required checks pass.
- The hosted application loads directly and through a client-side route.
- GPX import and export pass a production smoke check without a backend.
- Deployment configuration and operational secrets remain outside client
  assets.
