# Route Trace

Working project notes for a browser-based tool that converts route images into
portable cycling-route files.

`Route Trace` is a working name only. Renaming the solution does not require an
architecture decision.

## Working with Codex

Codex should begin with:

1. [`AGENTS.md`](AGENTS.md)
2. [`docs/CURRENT_PBI.md`](docs/CURRENT_PBI.md)
3. [`docs/WORKFLOW.md`](docs/WORKFLOW.md)
4. [`docs/STATUS.md`](docs/STATUS.md)

Those files define the current scope. Codex should only open the broader
project documents when the current PBI requires them.

## Project documents

- [`docs/PROJECT.md`](docs/PROJECT.md): product scope and principles.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): intended solution structure
  and technical boundaries.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): delivery phases and ordering.
- [`docs/BACKLOG.md`](docs/BACKLOG.md): candidate PBIs and acceptance criteria.
- [`docs/CURRENT_PBI.md`](docs/CURRENT_PBI.md): the implementation-scope
  identifier for the current work session.
- [`docs/FIXTURES.md`](docs/FIXTURES.md): test-data inventory and the mandatory
  fixture check before implementation.
- [`docs/STATUS.md`](docs/STATUS.md): concise record of current progress.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): durable technical and product
  decisions.
- [`docs/WORKFLOW.md`](docs/WORKFLOW.md): rules for task scope and maintaining
  the project notes.

## Weekend workflow

1. Select one PBI from `docs/BACKLOG.md`.
2. Put only its identifier, for example `PBI-030`, in
   `docs/CURRENT_PBI.md`.
3. Ask Codex to plan and implement only that PBI.
4. Codex reports any required fixtures before beginning fixture-dependent
   work.
5. Provide the requested fixtures, approve a synthetic substitute, or defer
   the affected work.
6. Verify the acceptance criteria.
7. Update `docs/STATUS.md` and mark the PBI complete in `docs/BACKLOG.md`.
8. Select another PBI only in a later, explicit step.

## Build and test

Install the .NET SDK version selected by [`global.json`](global.json) and a
current Node.js LTS release. Release builds use WebAssembly AOT and therefore
also require the `wasm-tools` workload:

```powershell
dotnet workload install wasm-tools
```

Restore the frontend dependencies first:

```powershell
cd src/RouteTrace.Web
npm ci
cd ../..
```

Then run these commands from the repository root:

```powershell
dotnet restore RouteTrace.slnx
dotnet format RouteTrace.slnx --verify-no-changes --no-restore
dotnet build RouteTrace.slnx -c Release --no-restore
dotnet test RouteTrace.slnx -c Release --no-build
dotnet publish src/RouteTrace.Web/RouteTrace.Web.csproj -c Release --no-restore
```

The .NET test stack is xUnit.net v3, Shouldly, FakeItEasy, and Coverlet. Collect
Cobertura coverage reports with:

```powershell
dotnet test RouteTrace.slnx -c Release --collect:"XPlat Code Coverage"
```

CI publishes the TRX results as a `.NET tests` check and job summary. It also
adds a combined coverage table to the job summary and retains the detailed
HTML, Cobertura, and TRX reports as the `test-and-coverage-reports` workflow
artifact for 14 days. GitHub does not provide Azure DevOps-style test and
coverage tabs, so these checks, summaries, and artifacts form the CI view.

The static site is published to
`src/RouteTrace.Web/bin/Release/net11.0/publish/wwwroot`. Serve that directory
from a static file server rather than opening `index.html` directly. For
example:

```powershell
dotnet tool install --global dotnet-serve
dotnet serve --directory src/RouteTrace.Web/bin/Release/net11.0/publish/wwwroot
```

The GitHub Actions workflow runs formatting, build, test, and publish checks on
pushes to `main` and on pull requests. It does not deploy the application.

### Frontend styling

Global styles are authored under `src/RouteTrace.Web/Styles`, with `app.scss`
as the entry point and partials grouped by purpose. Component styles live beside
their components as `.razor.scss` files.

`npm run styles` discovers all `.razor.scss` files automatically. It creates
the ignored browser stylesheet at `wwwroot/generated/app.css` and component
CSS intermediates under `.generated/scopedcss-input`, preserving their
project-relative paths. A single wildcard maps those intermediates back to
their Razor components before Blazor's CSS-isolation processing. The staging
tree sits outside `wwwroot`, so only Blazor's processed style bundle is
published. A clean build therefore requires only `npm ci`; generated CSS
should not be edited or committed.

`npm run icons` uses `wwwroot/images/route-trace-icon.svg` as the authored icon
and generates the ignored 192px and 512px PNG variants required for Apple touch
icons and broad PWA compatibility.

## Manual map verification

Run the Web project and open the displayed local URL in a desktop browser:

```powershell
dotnet run --project src/RouteTrace.Web/RouteTrace.Web.csproj
```

Verify the following after map-shell changes:

1. The map fills the area below the application header.
2. Dragging pans the map, and the mouse wheel and `+`/`−` controls zoom it.
3. Resizing the browser does not leave gaps or misalign map controls.
4. The initial view fits Denmark and surrounding countries.
5. The OpenStreetMap attribution remains visible in the bottom-right corner.
6. Light and Dark immediately change the application chrome, and the selected
   preference survives a reload.
7. Auto follows the operating-system colour preference, including changes made
   while the application is open.

## Automatic image alignment

Import a route image under **Route image** and choose **Auto-align image**.
Pan and zoom the map to cover the same area at a similar scale, wait for
tiles to load, then select **Match this area**. Matching runs locally on
the visible map. You need to know the approximate location.

Review the overlay and numbered matches. Exclude or correct poor pairs,
then choose **Apply calibration** to save or **Cancel** to keep your old
placement. **Undo calibration** restores the previous placement.
Different map styles, little overlap and repeated streets can prevent a
reliable match. Try a closer view or choose **Calibrate manually**.

## Review the route colour

After importing an image, open **Route image → Detect route colour**.
The app suggests a saturated colour locally. White shows the selected pixels.
Tap the original line to resample or use the colour picker. Increase tolerance
to include more shades. Raise the speck threshold to remove small islands.
Use **Mask only** to inspect gaps, then **Accept mask**. Reopen with
**Review route mask** and cancel an edit to keep the previous selection.

The mask lasts until the image is replaced, removed or the session ends.
Large images are reduced to 2048 pixels on their longest side for processing.
This step leaves the image, its calibration and GPX documents unchanged.

## Review the centreline

**Accept mask** opens a centreline preview. A green dot marks the start
and a white arrow indicates direction. Tap near either end of an open line
or anywhere along a loop to change the start. Choose **Reverse** to switch
direction. A loop keeps its chosen start when reversed.

Adjust the gap and simplification controls in mask pixels. At the defaults,
the app can bridge two missing pixels between unambiguous facing ends
and simplify within one pixel. Set the gap to zero to disable bridging.
Orange markers indicate areas to check. When a branch, crossing or separate
path prevents ordering, return to **Review mask** and adjust the selection
or use manual tracing. **Accept path** keeps the result in original image
pixels for this session. Accepting a replacement mask resets the path.

To verify, use FX-IMG-001, accept the default mask, reverse the path and
accept it. Reopen the path, change the start and cancel. Check that the
previous direction remains. Repeat on FX-IMG-002 and confirm the junction
warning prevents acceptance.

## Compare an extracted trace with a GPX track

1. Import the original reference track from FX-GPX-004 and the small image
   FX-IMG-001. Calibrate using the control pairs below or auto-align against
   a compatible map. Apply the calibration.
2. Detect the route colour, accept the mask, choose the direction and accept
   the path. **Approximate trace** shows the WGS 84 result as purple dashes.
   If you accepted the path first, apply a calibration to see it on the map.
3. Reduce image opacity and toggle the trace to compare it with the original
   track. Pan and zoom, then adjust the image placement. Only the extracted
   trace should follow the image. Its reported fit is the RMS error at enabled
   calibration pairs in source pixels. Check independent landmarks as well.
4. Replace the image or accept a different mask to clear the session trace.
   This preview leaves GPX documents untouched and does not snap to roads.

## Manual image-overlay verification

1. Open **Route image** at the bottom-left of the map and choose a supplied
   PNG/JPEG/WebP fixture. Confirm it appears without an upload request.
2. Change **Image opacity**, then drag and zoom over the image. Map gestures
   should continue working; collapse the controls when more space is needed.
3. Replace it with the distorted fixture. Try an invalid or oversized file:
   feedback should explain the problem and preserve the previous image.
4. Remove the image, then import the same file again. Check the panel at a
   narrow browser width as well as desktop size; hide **View → Explorer**
   when it covers the map on a narrow screen.
5. Use the movement arrows, Smaller/Larger, and **Image rotation (degrees)**
   to refine placement. Pan and zoom: the image should follow its geographic
   position. **Show image on map** brings an offscreen image back into view.
6. Choose **Calibrate image** to open a separate calibration workspace. Other
   panels temporarily hide to keep the map accessible. Choose **Simple alignment**
   (two pairs), **Stretch/skew** (three non-collinear pairs) or **Perspective
   correction** (four pairs in general position). Additional pairs all contribute.
   Pick a landmark in the source image or overlay, then its matching map location;
   the overlay hides during map picking. **Cancel picking** allows map navigation.
   Numbered markers identify each pair. Re-pick to repair, uncheck to exclude
   temporarily, or remove a pair. **Preview** reports per-pair and overall fit
   error in source pixels; this is not guaranteed map accuracy. **Apply calibration**
   saves the alignment and editable pairs. **Cancel** discards unapplied changes;
   **Undo calibration** restores the previous applied alignment and pairs.
   Degenerate input must leave the previous alignment intact with feedback.
7. Wait for **Image saved locally**, then reload or open another workspace and
   return. Image, alignment and opacity should restore. Remove the image and
   reload to confirm removal persists. Storage failures expose a retry button.

For a reproducible calibration check, import FX-GPX-004 and
FX-IMG-001-small-route.png, hide **View → Inspector**, and match image pixel
positions approximately `(614, 163)` and `(266, 868)` to track locations
`55.638018, 12.574553` and `55.630265, 12.567753` (latitude, longitude).
The red image route should align with the original 39-point track; the
supplemental five-point route is not the reference geometry.
For perspective verification, use FX-IMG-003-distorted-route.png and the four
control pairs in `tests/RouteTrace.TestData/PBI-111-landmarks.json`. Check the
five independent landmarks against its documented 12-pixel / 15-metre limits;
do not use only the fitted points to judge accuracy. Add another pair and preview
to confirm it contributes; deliberately misplace it, inspect its error, and
repair or exclude it. Try three collinear pairs in stretch/skew mode to check
rejection. Reload after applying and verify that the model and pairs are editable.
On a narrow viewport, verify that the map remains available above the editor and
apply/cancel remain visible. Existing two-point workspaces retain their placement.
Non-planar paper deformation, lens correction and local warping remain out of scope.

Run the browser-independent transform tests with `npm run test:logic` from
`src/RouteTrace.Web` (Node.js 24). Browser tests exercise calibration and storage
alongside the existing map workflows.

## Trace a bicycle route from an image

1. Open **Route image**, import a map screenshot and align it with the roads.
   Choose **Trace route** to start a separate document in this workspace.
2. Tap the start and the next bend or destination. The image stays local.
   Routing sends the anchor coordinates to brouter.de. Wait for the route
   to update before placing another anchor.
3. Use **Hide image** or **Show image** to compare roads without changing
   opacity. If a leg takes the wrong road, tap the line to insert an anchor
   and drag it to the desired road. **Reverse** flips the whole trace.
4. Choose **Done** and then **File → Download GPX**. To abandon the draft,
   choose **Cancel** and discard the changes.

## License

Route Trace is available under the [MIT License](LICENSE).

### Check the elevation profile

Import `tests/RouteTrace.TestData/FX-ELE-001-elevation-coverage.gpx` and
expand **Elevation** under the map. Select **Complete elevation** in Documents.
Focus the chart and press End to inspect 20 m at 333.6 m. Move the pointer or
use the arrow keys to follow the selected sample on the map. Close the Inspector
from View if it covers the track.

Select **Partial elevation**. The two readings are separate dots. The middle
sample reports no elevation, while its distance still counts. **Absent elevation**
shows a message instead of a chart. Collapse the panel and repeat at phone width,
using View → Explorer to show or hide Documents.
