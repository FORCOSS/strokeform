namespace Strokeform;

public readonly record struct Point(double X, double Y);

public static class Stroke
{
    public const int Samples = 48;

    // Reject invalid or stationary paths before interpolating. Duplicate events are legal.
    public static Point[] Normalize(IReadOnlyList<Point> path)
    {
        var points = new Point[Samples];
        return TryNormalize(path, points) ? points : [];
    }

    internal static bool TryNormalize(IReadOnlyList<Point> path, Span<Point> points)
    {
        if (path.Count < 2) return false;
        Span<double> lengths = path.Count <= 512 ? stackalloc double[path.Count] : new double[path.Count];
        lengths[0] = 0;
        for (int i = 1; i < path.Count; i++)
        {
            double dx = path[i].X - path[i - 1].X, dy = path[i].Y - path[i - 1].Y;
            lengths[i] = lengths[i - 1] + Math.Sqrt(dx * dx + dy * dy);
        }
        double total = lengths[lengths.Length - 1];
        if (!IsFinite(total) || total < 1e-8) return false;

        int right = 1;
        for (int i = 0; i < Samples; i++)
        {
            double target = total * (i / (Samples - 1.0));
            while (right < path.Count - 1 && lengths[right] <= target) right++;
            double span = lengths[right] - lengths[right - 1];
            double t = span > 0 ? (target - lengths[right - 1]) / span : 1;
            var a = path[right - 1];
            var b = path[right];
            points[i] = new(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t);
        }

        double left = points[0].X, top = points[0].Y, maxX = left, maxY = top;
        foreach (var p in points)
        {
            left = Math.Min(left, p.X);
            top = Math.Min(top, p.Y);
            maxX = Math.Max(maxX, p.X);
            maxY = Math.Max(maxY, p.Y);
        }
        double width = maxX - left, height = maxY - top;
        double scale = Math.Max(width, height);
        if (scale < 1e-8) return false;
        for (int i = 0; i < Samples; i++)
            points[i] = new Point((points[i].X - left - width / 2) / scale,
                                  (points[i].Y - top - height / 2) / scale);
        return true;
    }

    private static bool IsFinite(double value) => !double.IsNaN(value) && !double.IsInfinity(value);
}
