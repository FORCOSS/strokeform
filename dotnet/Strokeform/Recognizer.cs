using System.Text.Json;
using System.Text.RegularExpressions;

namespace Strokeform;

public sealed record Candidate(string Label, double Score);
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
        foreach (var (label, paths) in model.Classes)
        {
            if (!Regex.IsMatch(label, @"\A[a-z][a-z0-9-]{0,31}\z") || paths is not { Length: > 0 })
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

    public void AddExample(string label, IReadOnlyList<Point> path)
    {
        var copy = path.ToArray();
        AddUnit(label, copy);
        model.Classes[label] = [.. model.Classes[label], copy.Select(p => new[] { p.X, p.Y }).ToArray()];
    }

    private void AddUnit(string label, Point[] path)
    {
        if (!centers.TryGetValue(label, out var units)) throw new ArgumentException("Unknown class");
        var points = Stroke.Normalize(path);
        if (points.Length == 0) throw new ArgumentException("Invalid stroke");
        units.Add(points);
    }

    public string Export() => JsonSerializer.Serialize(model, Json);

    public Match Predict(IReadOnlyList<Point> path)
    {
        var input = Stroke.Normalize(path);
        if (input.Length == 0) return new(null, "invalid", []);
        var ranking = centers.Select(pair => new Candidate(pair.Key, pair.Value.Max(unit => Score(input, unit))))
            .OrderByDescending(c => c.Score).ThenBy(c => c.Label, StringComparer.Ordinal).ToArray();
        if (ranking[0].Score < model.Threshold) return new(null, "distant", ranking);
        if (ranking[0].Score - ranking[1].Score < model.Margin) return new(null, "ambiguous", ranking);
        return new(ranking[0].Label, "matched", ranking);
    }

    private double Score(Point[] input, Point[] center)
    {
        double sum = 0;
        for (int i = 0; i < input.Length; i++)
        {
            double dx = input[i].X - center[i].X, dy = input[i].Y - center[i].Y;
            sum += dx * dx + dy * dy;
        }
        return Math.Exp(-sum / (2 * Stroke.Samples * model.Sigma * model.Sigma));
    }
}
