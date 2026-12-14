namespace Strokeform;

public readonly record struct Point(double X, double Y);

public static class Stroke
{
    public const int Samples = 48;

    // Reject invalid or stationary paths before interpolating. Duplicate events are legal.
    public static Point[] Normalize(IReadOnlyList<Point> path)
    {
        if (path.Count < 2) return [];
        var lengths = new double[path.Count];
        for (int i = 1; i < path.Count; i++)
        {
            double dx = path[i].X - path[i - 1].X, dy = path[i].Y - path[i - 1].Y;
            lengths[i] = lengths[i - 1] + Math.Sqrt(dx * dx + dy * dy);
        }
        double total = lengths[^1];
        if (!double.IsFinite(total) || total < 1e-8) return [];

        var points = new Point[Samples];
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

        double left = points.Min(p => p.X), top = points.Min(p => p.Y);
        double width = points.Max(p => p.X) - left, height = points.Max(p => p.Y) - top;
        double scale = Math.Max(width, height);
        if (scale < 1e-8) return [];
        return points.Select(p => new Point(
            (p.X - left - width / 2) / scale,
            (p.Y - top - height / 2) / scale)).ToArray();
    }
}
