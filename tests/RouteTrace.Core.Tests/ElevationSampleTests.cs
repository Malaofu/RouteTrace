using RouteTrace.Core.Routes.Analysis;
using RouteTrace.Core.Routes.Geometry;

namespace RouteTrace.Core.Tests;

public class ElevationSampleTests
{
    [Fact]
    public void MissingHeightsKeepTheirDistanceAndSeparateSegmentsShareOnlyDistance()
    {
        var samples = ElevationSample.Measure([
            [new(new(0, 0), 0), new(new(0, .001)), new(new(0, .002), -3)],
            [], [new(new(50, 50), 90)]
        ]);

        samples.Select(s => s.Height).ShouldBe(new double?[] { 0, null, -3, 90 });
        samples.Select(s => s.Start).ShouldBe(new[] { true, false, false, true });
        samples[2].Distance.ShouldBe(222.39, .01);
        samples[3].Distance.ShouldBe(samples[2].Distance);
    }
}
