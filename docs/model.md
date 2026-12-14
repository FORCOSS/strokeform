# strokeform/1

Each class contains one or more paths. Each path is an ordered array of finite numeric pairs in screen coordinates, with x growing right and y growing down. Use distinct lowercase ASCII identifiers matching `[a-z][a-z0-9-]{0,31}` and at least two classes. The sketchbook uses the first example as the card illustration.

```json
{
  "format": "strokeform/1",
  "samples": 48,
  "sigma": 0.11,
  "threshold": 0.68,
  "margin": 0.02,
  "classes": {
    "east": [[[0, 0], [1, 0]]],
    "west": [[[1, 0], [0, 0]]]
  }
}
```

Use a width sigma in [0.001, 1], a threshold in (0, 1] and a margin in (0, 1]. Only valid, moving paths can be model units. All implementations calculate with double precision.

1. Accumulate Euclidean arc length. Interpolate at `i / 47` of total length for i from 0 to 47. Skip duplicate events.
2. Center the sampled bounding box at the origin and divide both axes by the longer side. Keep the original direction. Fewer than two events, non-finite length, or a length or sampled span below 1e-8 yield `invalid` with an empty ranking. Hosts should separately filter accidental taps in device units.
3. For each unit compute the mean squared Euclidean distance D over 48 corresponding pairs. Activation is `exp(-D / (2 * sigma²))`. The class score is its largest activation.
4. Sort by descending score and break exact ties by ordinal label. If the best score is below threshold, return `distant`. Otherwise if the gap to second place is below margin, return `ambiguous`. Both decisions retain the ranking and set label to null. Otherwise return `matched` and the winning label.

Teaching appends a raw path to an existing class. Reloading normalizes all raw paths once. Keep the original model to undo edits. Runtime scales linearly with the number of examples for scoring, plus sorting the classes.
