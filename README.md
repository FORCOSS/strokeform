# Strokeform

Recognize a gesture from one ordered list of 2D points. C#, TypeScript and Python read the same JSON model. The offline sketchbook lets you draw, inspect the 48 samples, replay a stroke and teach a personal variation.

**0.1.0** · Eight example gestures · MIT · No runtime packages or network calls

**[Draw a gesture ↗](https://forcoss.github.io/strokeform/)** · [Watch the demo](https://forcoss.github.io/strokeform/demo.mp4) · [Sketchbook](docs/sketchbook.png) · [48 samples](docs/rise.png)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/sketchbook.png">
  <img src="docs/preview.webp" width="800" alt="Drawing Rise with 48 resampled points, replaying Loop, and teaching a new Bolt gesture class in Strokeform.">
</picture>

## Try it

Run commands from the repository root. Each runtime works independently. Use Node.js 22.12+ with npm for the sketchbook, .NET 8, .NET 10, or .NET Standard 2.1 (Unity) for C# (with .NET SDK 10 to build all targets and run the demo), or Python 3.10+ for evaluation.

```sh
npm ci
npm run build
```

Open `dist/playground.html` directly in a modern browser. You can move this single file anywhere. Select **Loop**, press **Replay**, then draw from the solid dot back to the open circle to get **Unwind**. Draw a diagonal to see a rejection. Turn on **Show 48 points** to see how drawing speed is removed.

Use **Teach this stroke** to assign the current path to an existing class or choose **`+ New class…`** to add a new gesture card. Use **Undo teach** in the footer to revert recent edits. Reloading prompts before discarding unsaved edits and resets to the bundled model. **Export model** saves the whole model, including the coordinates you added. Use the upload icon to restore it. The sketchbook accepts up to 2 MB, 32 classes and 10,000 points in each class's first example. Keep personal files private unless you intend to share those strokes.

### C#

```sh
dotnet run --project dotnet/Demo
# rise (matched)
```

`Strokeform` targets `net10.0`, `net8.0`, and `netstandard2.1` (for Unity and older hosts). Reference `dotnet/Strokeform/Strokeform.csproj` and supply the model file at runtime. The NuGet archive also includes `models/default.json` at its root.

```csharp
using Strokeform;

var reader = new Recognizer(File.ReadAllText("models/default.json"));
Point[] path = [new(0, 100), new(50, 100), new(50, 0), new(100, 0)];
Match match = reader.Predict(path);
Console.WriteLine(match.Label ?? match.Reason);

var buffer = new Candidate[reader.ClassCount];
Decision result = reader.PredictInto(path, buffer);
if (result.Count > 0) Console.WriteLine(buffer[0].Score);
```

Reuse the buffer across predictions. Only the first `Count` entries are valid. Paths over 512 inputs allocate a temporary length array. Keep model edits separate from concurrent reads. Use `AddExample(label, path)`, `AddClass(label, path)`, and `Export()` to personalize, define new classes, and serialize.

### TypeScript

After building, use the local ESM entry point. The npm package exports the same API at `@forcoss/strokeform` and its model at `@forcoss/strokeform/model`.

```js
import { Recognizer } from "./dist/index.js";
import model from "./models/default.json" with { type: "json" };

const reader = new Recognizer(model);
const path = [[0, 40], [70, 40], [70, 0], [100, 0]];
console.log(reader.predict(path).reason); // distant
reader.addExample("rise", [[0, 41], [68, 41], [68, 0], [100, 0]]);
console.log(new Recognizer(reader.export()).predict(path).label); // rise
```

Use `addClass(label, path)` to register a new class at runtime.

### Python

```sh
python3 python/evaluate.py baseline
python3 python/evaluate.py
python3 python/personalize.py
python3 python/evaluate.py models/default.json --data tests/labeled.json
```

In Python, `Recognizer` exposes `add_example(label, path)`, `add_class(label, path)`, `predict(path)`, and `export()` (returning a deep copy of the model dictionary). Bring your own JSON array of records with `points` and `label`. Use `null` for gestures outside your vocabulary. Keep evaluation strokes separate from examples you teach. For a human study, split by participant and document input devices, prompts and consent.

## What counts as a match?

The open circle marks the start. Except for Unwind, examples start on the left. Rise and Fall are vertical steps, Arch and Cup have rounded bends, Bridge and Trough have square corners. The model preserves orientation, direction and aspect ratio. Changing speed, position or uniform scale should have little effect. The default vocabulary has no rotation-invariant or multi-stroke classes.

A Gaussian radial basis unit measures similarity to each stored path. The strongest unit per class wins. A low score or a close tie returns a null label and keeps the ranking. **Similarity is independent for each class.** The percentages can sum to more than 100%. See `docs/model.md` in the source tree.

## Synthetic results

These are generated variations of known paths. No human recordings were used. Calibration and evaluation use the same generator and shape families with different random seeds. Accuracy on a new person's handwriting is unknown.

| Model | Correct / 800 known | Wrong class | Rejected known | Accepted / 800 unknown |
| --- | ---: | ---: | ---: | ---: |
| One example per class | 576 (72.0%) | 8 | 216 | 68 (8.5%) |
| Nine examples per class | 793 (99.125%) | 1 | 6 | 4 (0.5%) |

The candidate confused one Trough with Cup. All four false accepts were V shapes read as Cup. The comparison includes both learned centers and recalibrated rejection thresholds. A separate style check adds one short off-center Rise example. The model then accepts all 100 nearby synthetic variations, up from zero, with unchanged counts on the original corpus. Adding arbitrary examples can also increase false accepts.

## Verify and rebuild

```sh
npm test                        # build, shared examples and validation
python3 python/check.py         # requires the JS build and .NET 10
npm run test:ui                 # requires installed Google Chrome
dotnet run -c Release --project dotnet/Demo -- --benchmark
```

The cross-runtime check recomputes the frozen metrics and compares 1,624 decisions, rankings, scores and normalized paths with an absolute tolerance of 1e-10. The benchmark repeats a 100-point input after warmup. Its 26-class case duplicates neutral units solely to measure scaling.

To regenerate the two committed models, run `python3 python/seeds.py` and `python3 python/train.py`. Rebuild the sketchbook after changing a model. See `docs/provenance.md` in the source tree for seeds and licensing.

To create local packages, run `npm pack --pack-destination dist` after building and `dotnet pack dotnet/Strokeform -c Release -o dist`. Neither command publishes a package.
