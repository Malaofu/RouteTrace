using RouteTrace.Core.Routes.Geometry;

namespace RouteTrace.Core.Routes.Analysis;

public readonly record struct ElevationSample(double Distance, double? Height, double Longitude, double Latitude, bool Start)
{
    public static ElevationSample[] Measure(IEnumerable<IReadOnlyList<RoutePoint>> sections)
    {
        List<ElevationSample> samples = [];
        double distance = 0;
        foreach (var points in sections)
        {
            for (int i = 0; i < points.Count; i++)
            {
                var point = points[i];
                var coordinate = point.Coordinate;
                if (i > 0)
                {
                    distance += RouteStatisticsCalculator.Haversine(points[i - 1].Coordinate, coordinate);
                }

                samples.Add(new(distance, point.ElevationMetres, coordinate.Longitude, coordinate.Latitude, i == 0));
            }
        }

        return samples.ToArray();
    }
}
