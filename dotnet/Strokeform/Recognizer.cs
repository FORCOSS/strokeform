using System.Text.Json;
using System.Text.RegularExpressions;

namespace Strokeform;

public readonly record struct Decision(string? Label, string Reason, int Count);
public readonly record struct Candidate(string Label, double Score);
public sealed record Match(string? Label, string Reason, Candidate[] Ranking);

public sealed class Recognizer
{
    private sealed record Model(string Format, int Samples, double Sigma, double Threshold,
        double Margin, Dictionary<string, double[][][]> Classes);

    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
    private readonly Model model;
    private readonly Dictionary<string, List<Point[]>> centers = new();

    public Recognizer(string json)
    {
        model = JsonSerializer.Deserialize<Model>(json, Json) ?? throw new ArgumentException("Missing model");
        if (model.Format != "strokeform/1" || model.Samples != Stroke.Samples ||
            model.Sigma is < 0.001 or > 1 || model.Threshold is <= 0 or > 1 ||
            model.Margin is <= 0 or > 1 || model.Classes is not { Count: >= 2 })
            throw new ArgumentException("Invalid model");
        foreach (var entry in model.Classes)
        {
            var label = entry.Key;
            var paths = entry.Value;
            if (!IsValidLabel(label) || paths is not { Length: > 0 })
                throw new ArgumentException("Invalid class");
            centers[label] = [];
            foreach (var path in paths)
            {
                if (path == null || path.Any(p => p is not { Length: 2 }))
                    throw new ArgumentException("Invalid point");
                AddUnit(label, path.Select(p => new Point(p[0], p[1])).ToArray());
            }
        }
    }

    public void AddClass(string label, IReadOnlyList<Point> path)
    {
        if (string.IsNullOrEmpty(label) || !IsValidLabel(label))
            throw new ArgumentException("Invalid class");
        if (centers.ContainsKey(label))
            throw new ArgumentException("Class already exists");
        if (path is null) throw new ArgumentNullException(nameof(path));
        var copy = path.ToArray();
        var points = Stroke.Normalize(copy);
        if (points.Length == 0) throw new ArgumentException("Invalid stroke");
        centers[label] = [points];
        model.Classes[label] = [ToRaw(copy)];
    }

    public void AddExample(string label, IReadOnlyList<Point> path)
    {
        if (label is null) throw new ArgumentException("Unknown class");
        if (path is null) throw new ArgumentNullException(nameof(path));
        var copy = path.ToArray();
        AddUnit(label, copy);
        model.Classes[label] = [.. model.Classes[label], ToRaw(copy)];
    }

    private void AddUnit(string label, Point[] path)
    {
        if (!centers.TryGetValue(label, out var units)) throw new ArgumentException("Unknown class");
        var points = Stroke.Normalize(path);
        if (points.Length == 0) throw new ArgumentException("Invalid stroke");
        units.Add(points);
    }

    private static bool IsValidLabel(string label) =>
        Regex.IsMatch(label, @"\A[a-z][a-z0-9-]{0,31}\z");

    private static double[][] ToRaw(Point[] path)
    {
        var raw = new double[path.Length][];
        for (int i = 0; i < path.Length; i++)
            raw[i] = [path[i].X, path[i].Y];
        return raw;
    }

    public string Export() => JsonSerializer.Serialize(model, Json);

    public int ClassCount => centers.Count;

    public Match Predict(IReadOnlyList<Point> path)
    {
        var ranking = new Candidate[ClassCount];
        var decision = PredictInto(path, ranking);
        return new(decision.Label, decision.Reason, decision.Count == 0 ? [] : ranking);
    }

    /// <summary>Reuse a ClassCount-sized buffer. Only the first Count entries are valid.</summary>
    public Decision PredictInto(IReadOnlyList<Point> path, Span<Candidate> ranking)
    {
        if (ranking.Length < ClassCount) throw new ArgumentException("Ranking buffer too small");
        Span<Point> input = stackalloc Point[Stroke.Samples];
        if (!Stroke.TryNormalize(path, input)) return new(null, "invalid", 0);

        int count = 0;
        double divisor = 2 * Stroke.Samples * model.Sigma * model.Sigma;
        foreach (var entry in centers)
        {
            double best = double.PositiveInfinity;
            foreach (var unit in entry.Value)
                best = Math.Min(best, SquaredDistance(input, unit));
            ranking[count++] = new(entry.Key, Math.Exp(-best / divisor));
        }
#if NETSTANDARD2_1
        SortRanking(ranking.Slice(0, count));
#else
        ranking.Slice(0, count).Sort(static (a, b) => CompareCandidates(a, b));
#endif
        if (ranking[0].Score < model.Threshold) return new(null, "distant", count);
        if (ranking[0].Score - ranking[1].Score < model.Margin) return new(null, "ambiguous", count);
        return new(ranking[0].Label, "matched", count);
    }

    private static int CompareCandidates(Candidate a, Candidate b) =>
        a.Score != b.Score ? b.Score.CompareTo(a.Score) : string.CompareOrdinal(a.Label, b.Label);

#if NETSTANDARD2_1
    private static void SortRanking(Span<Candidate> items)
    {
        for (int i = 1; i < items.Length; i++)
        {
            var current = items[i];
            int j = i - 1;
            while (j >= 0 && CompareCandidates(items[j], current) > 0)
            {
                items[j + 1] = items[j];
                j--;
            }
            items[j + 1] = current;
        }
    }
#endif

    private static double SquaredDistance(ReadOnlySpan<Point> input, Point[] center)
    {
        double sum = 0;
        for (int i = 0; i < input.Length; i++)
        {
            double dx = input[i].X - center[i].X, dy = input[i].Y - center[i].Y;
            sum += dx * dx + dy * dy;
        }
        return sum;
    }
}
