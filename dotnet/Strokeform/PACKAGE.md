# Strokeform

An offline, direction-sensitive gesture recognizer for .NET 8, .NET 10, and .NET Standard 2.1 (including Unity). Supply a strokeform/1 model as JSON. Copy the included models/default.json from the package root to your application if you want to use the eight bundled gestures.

```csharp
using Strokeform;

var reader = new Recognizer(File.ReadAllText("models/default.json"));
Point[] path = [new(0, 100), new(50, 100), new(50, 0), new(100, 0)];
var result = reader.Predict(path);
Console.WriteLine(result.Label ?? result.Reason);
```

Screen coordinates increase to the right and down. Point order matters. A null label indicates an invalid, distant or ambiguous stroke. Scores are similarities. Call AddExample for an existing class or AddClass for a new class, then Export to save the model including raw coordinates. In a loop, reuse a Candidate array of size ClassCount with PredictInto. Only the first Count entries are valid.
