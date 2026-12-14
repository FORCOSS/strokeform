using System.Diagnostics;
using System.Text.Json.Nodes;
using Strokeform;

internal static class Benchmark
{
    // Duplicate neutral units to measure scaling only. Scores have no semantic meaning here.
    public static void Run(string json)
    {
        var model = JsonNode.Parse(json)!;
        var classes = model["classes"]!.AsObject();
        int original = classes.Count;
        var path = Enumerable.Range(0, 100).Select(i => new Point(i, Math.Sin(.09 * i) * 40)).ToArray();
        foreach (var size in new[] { original, 26 }.Distinct().Where(n => n >= original))
        {
            while (classes.Count < size)
                classes.Add("copy-" + classes.Count, classes.ElementAt(classes.Count % original).Value!.DeepClone());
            var engine = new Recognizer(model.ToJsonString());
            var ranking = new Candidate[engine.ClassCount];
            for (int i = 0; i < 12000; i++) engine.PredictInto(path, ranking);
            const int count = 30000;
            var elapsed = new double[count];
            long before = GC.GetAllocatedBytesForCurrentThread();
            for (int i = 0; i < count; i++)
            {
                long start = Stopwatch.GetTimestamp();
                engine.PredictInto(path, ranking);
                elapsed[i] = Stopwatch.GetElapsedTime(start).TotalMicroseconds;
            }
            long allocated = GC.GetAllocatedBytesForCurrentThread() - before;
            Array.Sort(elapsed);
            Console.WriteLine($"{size} classes, p50 {elapsed[count / 2]} us, p95 {elapsed[95 * count / 100]} us, " +
                              $"{allocated} bytes across {count} predictions");
        }
    }
}
