using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.Options;
using Microsoft.JSInterop;

namespace RouteTrace.Web.Features.Map;

public partial class MapViewport
{
    [Inject] private IJSRuntime JavaScript { get; set; } = null!;
    [Inject] private IOptions<MapMarkerOptions> MarkerOptions { get; set; } = null!;
    [Parameter] public Guid WorkspaceId { get; set; }
    [Parameter] public RouteTrace.Core.Routes.Documents.RouteDocument? ProfileDocument { get; set; }
    [Parameter] public EventCallback<Guid> ImageSaving { get; set; }
    [Parameter] public EventCallback TraceRequested { get; set; }
    [Parameter] public bool Tracing { get; set; }
    private LocalImageOverlay? imageOverlay;
    private bool mapInitialized;

    [Parameter]
    public IReadOnlyList<MapDocumentGeometry> Documents { get; set; } = [];

    [Parameter]
    public MapSelection Selection { get; set; }
    [Parameter] public int FocusVersion { get; set; }
    [Parameter] public bool EditingEnabled { get; set; }
    [Parameter] public bool EditingPointAddEnabled { get; set; }
    [Parameter] public IReadOnlyList<double[]> EditingGeometry { get; set; } = [];
    [Parameter] public IReadOnlyList<double[]> EditingAnchors { get; set; } = [];
    [Parameter] public int? SelectedEditingPoint { get; set; }
    [Parameter] public EventCallback<double[]> EditingPointAdded { get; set; }
    [Parameter] public EventCallback<int> EditingPointSelected { get; set; }
    [Parameter] public EventCallback<EditingPointMove> EditingPointMoved { get; set; }
    [Parameter] public EventCallback<EditingAnchorInsert> EditingAnchorInserted { get; set; }
    [Parameter] public EventCallback<int> EditingPointDeleteRequested { get; set; }

    private readonly string elementId = $"route-map-{Guid.NewGuid():N}";
    private readonly Dictionary<Guid, MapDocumentGeometry> renderedDocuments = [];
    private IJSObjectReference? module;
    private DotNetObjectReference<MapViewport>? selfReference;
    private HoveredWaypoint? hoveredWaypoint;
    private EditingPointMenu? editingPointMenu;
    private int renderedFocusVersion;
    private int parameterRenderVersion;

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
        {
            // Fit only after the editor toolbar and the new map size are in the DOM.
            if (mapInitialized && module is not null && FocusVersion != renderedFocusVersion)
            {
                renderedFocusVersion = FocusVersion;
                await module.CallVoidAsync("focusSelection", elementId, Selection.DocumentId, Selection.TrackIndex,
                    Selection.SegmentIndex, Selection.RouteIndex, Selection.WaypointIndex, Selection.WholeDocument,
                    Selection.WaypointGroup, !EditingEnabled);
            }
            if (mapInitialized && imageOverlay is not null) await imageOverlay.InitializeAsync(elementId);
            return;
        }

        module = await JavaScript.CallAsync<IJSObjectReference>(
            "import",
            "./generated/mapAdapter.js");
        selfReference = DotNetObjectReference.Create(this);
        await module.CallVoidAsync("initialize", elementId, MarkerOptions.Value, selfReference);
        mapInitialized = true;
        await RenderDocumentAsync(module);
        await RenderEditingAsync(module);
        if (imageOverlay is not null) await imageOverlay.InitializeAsync(elementId);
    }

    [JSInvokable]
    public Task ShowWaypointTooltip(Guid documentId, int waypointIndex, double left, double top)
    {
        MapDocumentGeometry? document = Documents.FirstOrDefault(document => document.Id == documentId);
        hoveredWaypoint = document is not null && waypointIndex >= 0 && waypointIndex < document.Geometry.Waypoints.Count
            ? new(documentId, waypointIndex, document.Geometry.Waypoints[waypointIndex], left, top)
            : null;
        return InvokeAsync(StateHasChanged);
    }

    [JSInvokable]
    public Task HideWaypointTooltip()
    {
        if (hoveredWaypoint is null) return Task.CompletedTask;
        hoveredWaypoint = null;
        return InvokeAsync(StateHasChanged);
    }

    [JSInvokable]
    public Task AddEditingPoint(double longitude, double latitude) =>
        EditingPointAdded.InvokeAsync(new[] { longitude, latitude });

    [JSInvokable]
    public Task SelectEditingPoint(int index) => EditingPointSelected.InvokeAsync(index);

    [JSInvokable]
    public Task MoveEditingPoint(int index, double longitude, double latitude) =>
        EditingPointMoved.InvokeAsync(new EditingPointMove(index, [longitude, latitude]));

    [JSInvokable]
    public Task InsertEditingAnchor(int afterAnchorIndex, double longitude, double latitude) =>
        EditingAnchorInserted.InvokeAsync(new EditingAnchorInsert(afterAnchorIndex, [longitude, latitude]));

    [JSInvokable]
    public Task ShowEditingPointMenu(int index, double left, double top)
    {
        editingPointMenu = new(index, left, top);
        return InvokeAsync(StateHasChanged);
    }

    [JSInvokable]
    public Task HideEditingPointMenu()
    {
        if (editingPointMenu is null) return Task.CompletedTask;
        editingPointMenu = null;
        return InvokeAsync(StateHasChanged);
    }

    private async Task DeleteEditingPointFromMenuAsync()
    {
        if (editingPointMenu is not { } menu) return;
        editingPointMenu = null;
        await EditingPointDeleteRequested.InvokeAsync(menu.Index);
    }

    private static string WaypointMetadata(MapWaypoint waypoint)
    {
        string coordinates = FormattableString.Invariant($"{waypoint.Coordinate[1]:F6}° {waypoint.Coordinate[0]:F6}°");
        string metadata = $"{waypoint.Symbol ?? "Waypoint"} · {coordinates}";
        return waypoint.ElevationMetres is { } elevation ? $"{metadata} · {Math.Round(elevation)} m" : metadata;
    }

    private double HoveredPinHeight()
    {
        if (hoveredWaypoint is null) return 0;
        bool selected = Selection.DocumentId == hoveredWaypoint.DocumentId &&
            (Selection.WholeDocument || Selection.WaypointGroup || Selection.WaypointIndex == hoveredWaypoint.WaypointIndex);
        double scale = selected ? MarkerOptions.Value.SelectedPinScale : MarkerOptions.Value.PinScale;
        return MapMarkerOptions.PinIntrinsicHeightPixels * scale;
    }

    protected override async Task OnParametersSetAsync()
    {
        int renderVersion = ++parameterRenderVersion;
        if (mapInitialized && module is { } currentModule)
        {
            await RenderDocumentAsync(currentModule);
            if (renderVersion != parameterRenderVersion) return;

            bool editingEnabled = EditingEnabled;
            bool pointAddEnabled = EditingPointAddEnabled;
            double[][] editingGeometry = EditingGeometry.Select(point => point.ToArray()).ToArray();
            double[][] editingAnchors = EditingAnchors.Select(point => point.ToArray()).ToArray();
            int? selectedEditingPoint = SelectedEditingPoint;
            await RenderEditingAsync(
                currentModule,
                editingEnabled,
                pointAddEnabled,
                editingGeometry,
                editingAnchors,
                selectedEditingPoint);
        }
    }

    private async Task RenderDocumentAsync(IJSObjectReference currentModule)
    {
        var current = Documents.ToDictionary(document => document.Id);

        foreach (Guid removedId in renderedDocuments.Keys.Except(current.Keys).ToArray())
        {
            await currentModule.CallVoidAsync("removeDocument", elementId, removedId);
        }

        foreach (MapDocumentGeometry document in Documents)
        {
            bool selectionTargetsDocument = Selection.DocumentId is null
                ? document.IsActive
                : document.Id == Selection.DocumentId;
            if (!renderedDocuments.TryGetValue(document.Id, out MapDocumentGeometry? previous)
                || !ReferenceEquals(previous.Geometry, document.Geometry))
            {
                await currentModule.CallVoidAsync(
                    "upsertDocument", elementId, document.Id, document.Geometry, document.Colour);
            }

            if (previous is null
                || previous.IsActive != document.IsActive
                || previous.IsSelected != document.IsSelected
                || previous.Colour != document.Colour
                || !previous.Presentation.SequenceEqual(document.Presentation)
                || (document.IsActive && renderedDocuments.Count > 0))
            {
                await currentModule.CallVoidAsync(
                    "setDocumentPresentation",
                    elementId,
                    document.Id,
                    document.Colour,
                    document.IsActive,
                    document.IsSelected,
                    document.Presentation,
                    selectionTargetsDocument ? Selection.TrackIndex : null,
                    selectionTargetsDocument ? Selection.SegmentIndex : null,
                    selectionTargetsDocument ? Selection.RouteIndex : null,
                    selectionTargetsDocument ? Selection.WaypointIndex : null,
                    selectionTargetsDocument && Selection.WholeDocument,
                    selectionTargetsDocument && Selection.WaypointGroup);
            }
        }

        bool geometryChanged = renderedDocuments.Keys.ToHashSet().SetEquals(current.Keys) is false
            || Documents.Any(document => !renderedDocuments.TryGetValue(document.Id, out MapDocumentGeometry? previous)
                || !ReferenceEquals(previous.Geometry, document.Geometry));
        renderedDocuments.Clear();
        foreach ((Guid id, MapDocumentGeometry document) in current) renderedDocuments[id] = document;
        await currentModule.CallVoidAsync("endDocumentUpdate", elementId, geometryChanged && !EditingEnabled);
    }

    private Task RenderEditingAsync(IJSObjectReference currentModule) =>
        RenderEditingAsync(
            currentModule,
            EditingEnabled,
            EditingPointAddEnabled,
            EditingGeometry,
            EditingAnchors,
            SelectedEditingPoint);

    private Task RenderEditingAsync(
        IJSObjectReference currentModule,
        bool editingEnabled,
        bool editingPointAddEnabled,
        IReadOnlyList<double[]> editingGeometry,
        IReadOnlyList<double[]> editingAnchors,
        int? selectedEditingPoint) =>
        currentModule.CallVoidAsync(
            "setManualRouteEditing",
            elementId,
            editingEnabled,
            editingPointAddEnabled,
            editingGeometry,
            editingAnchors,
            selectedEditingPoint).AsTask();

    public async ValueTask DisposeAsync()
    {
        if (module is null)
        {
            return;
        }

        try
        {
            await module.CallVoidAsync("dispose", elementId);
            await module.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // The browser has already disconnected, so there is nothing to clean up.
        }
        finally
        {
            selfReference?.Dispose();
        }
    }

    private sealed record HoveredWaypoint(Guid DocumentId, int WaypointIndex, MapWaypoint Waypoint, double Left, double Top);
    private sealed record EditingPointMenu(int Index, double Left, double Top);
}

public sealed record EditingPointMove(int Index, double[] Coordinate);
public sealed record EditingAnchorInsert(int AfterAnchorIndex, double[] Coordinate);
