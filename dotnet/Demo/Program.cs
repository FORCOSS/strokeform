using System.Text.Json;
using Strokeform;

if (args is ["--benchmark"])
{
    Benchmark.Run(File.ReadAllText("models/default.json"));
    return;
}

var recognizer = new Recognizer(File.ReadAllText(args.Length > 0 ? args[0] : "models/default.json"));
if (args.Length < 2)
{
    Point[] stroke = [new(0, 100), new(50, 100), new(50, 0), new(100, 0)];
    var match = recognizer.Predict(stroke);
    Console.WriteLine($"{match.Label ?? "unknown"} ({match.Reason})");
    return;
}

var options = new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
using var fixtures = JsonDocument.Parse(File.ReadAllText(args[1]));
foreach (var item in fixtures.RootElement.EnumerateArray())
{
    var engine = recognizer;
    if (item.TryGetProperty("teach", out var teach))
    {
        engine = new Recognizer(recognizer.Export());
        engine.AddExample(teach.GetProperty("label").GetString()!, ReadPoints(teach));
        engine = new Recognizer(engine.Export());
    }
    var path = ReadPoints(item);
    var normalized = Stroke.Normalize(path).Select(p => new[] { p.X, p.Y });
    Console.WriteLine(JsonSerializer.Serialize(new { normalized, match = engine.Predict(path) }, options));
}

static Point[] ReadPoints(JsonElement item) => item.GetProperty("points").EnumerateArray()
    .Select(p => new Point(p[0].GetDouble(), p[1].GetDouble())).ToArray();
