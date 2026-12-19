using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using RouteTrace.Core.Routes.Analysis;
using RouteTrace.Core.Routes.Documents;
using RouteTrace.Core.Routes.Geometry;

namespace RouteTrace.Web.Features.Map;

public partial class ElevationProfile : IAsyncDisposable
{
    [Inject] private IJSRuntime JS { get; set; } = null!;
    [Parameter, EditorRequired] public RouteDocument Document { get; set; } = null!;
    [Parameter] public MapSelection Selection { get; set; }
    [Parameter, EditorRequired] public string MapId { get; set; } = "";
    private ElementReference plot, readout;
    private IJSObjectReference? module;
    private RouteDocument? previous;
    private MapSelection lastSelection;
    private bool expanded, dirty;
    private ElevationSample[] samples = [];
    private string coverage = "";

    private IEnumerable<IReadOnlyList<RoutePoint>> Sections()
    {
        if (Selection.RouteIndex is int r)
        {
            if (Document.Routes.ElementAtOrDefault(r) is { } route) yield return route.Points;
            yield break;
        }

        for (int i = 0; i < Document.Tracks.Count; i++)
        {
            if (Selection.TrackIndex is int t && i != t) continue;
            var segments = Document.Tracks[i].Segments;
            for (int j = 0; j < segments.Count; j++)
            {
                if (Selection.SegmentIndex is null || Selection.SegmentIndex == j) yield return segments[j].Points;
            }
        }

        if (Selection.TrackIndex is null)
        {
            foreach (var route in Document.Routes) yield return route.Points;
        }
    }

    private void Toggle()
    {
        expanded = !expanded;
        Refresh();
    }

    protected override void OnParametersSet()
    {
        if (!ReferenceEquals(previous, Document) || lastSelection != Selection) Refresh();
    }

    private void Refresh()
    {
        previous = Document;
        lastSelection = Selection;
        dirty = true;
        samples = expanded ? ElevationSample.Measure(Sections()) : [];
        int count = samples.Count(s => s.Height.HasValue);
        coverage = count == samples.Length ? "All points recorded" : $"{count} of {samples.Length} heights recorded";
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!dirty) return;
        dirty = false;
        if (module is not null) await module.InvokeVoidAsync("clearProfile", MapId);
        if (!samples.Any(s => s.Height.HasValue)) return;
        module ??= await JS.InvokeAsync<IJSObjectReference>("import", "./generated/mapAdapter.js");
        await module.InvokeVoidAsync("drawProfile", MapId, plot, readout, coverage, samples);
    }

    public async ValueTask DisposeAsync()
    {
        if (module is null) return;
        await module.InvokeVoidAsync("clearProfile", MapId);
        await module.DisposeAsync();
    }
}
