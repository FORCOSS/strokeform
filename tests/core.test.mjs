import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Recognizer, normalize } from "../dist/index.js";

const load = (path) => JSON.parse(readFileSync(path, "utf8"));
const model = load("models/default.json");
for (const { name, points, teach, label, reason } of load("tests/cases.json")) {
  test(name, () => {
    const r = new Recognizer(model);
    if (teach) r.addExample(teach.label, teach.points);
    const result = new Recognizer(r.export()).predict(points);
    assert.equal(result.label, label ?? null);
    assert.equal(result.reason, reason ?? "matched");
  });
}

test("reversing a loop unwinds it", () => {
  const r = new Recognizer(model);
  assert.equal(r.predict([...model.classes.loop[0]].reverse()).label, "unwind");
});

test("normalization preserves aspect ratio and samples by distance", () => {
  const points = normalize([
    [0, 0],
    [0, 0],
    [0, 1],
    [0, 2],
    [4, 2],
  ]);
  assert.equal(points.length, 48);
  assert.deepEqual(points[0], [-0.5, -0.25]);
  assert.deepEqual(points[47], [0.5, 0.25]);
  assert.ok(Math.abs(points[1][1] + 0.25 - 1.5 / 47) < 1e-12);
  assert.deepEqual(
    normalize([
      [0, 0],
      [Infinity, 0],
    ]),
    [],
  );
});

test("validation and isolated personalization", () => {
  for (const patch of [
    { samples: 49 },
    { sigma: 0 },
    { classes: {} },
    { format: "future" },
    { margin: NaN },
  ]) {
    assert.throws(() => new Recognizer({ ...model, ...patch }));
  }
  const r = new Recognizer(model);
  assert.throws(() =>
    r.addExample("unknown", [
      [1, 2],
      [2, 1],
    ]),
  );
  assert.throws(() => r.addExample("rise", []));
  r.addExample("rise", [
    [0, 0],
    [0, 5],
  ]);
  assert.equal(r.export().classes.rise.length, model.classes.rise.length + 1);
});

test("addClass validates identifiers, duplicates, and strokes", () => {
  const r = new Recognizer(model);
  const spiral = [
    [0, 0],
    [100, 0],
    [100, 100],
    [20, 100],
    [20, 35],
    [70, 35],
  ];
  for (const badName of ["", "Spiral", "1bad", "bad_name", "-dash", "a".repeat(33), null, 42]) {
    assert.throws(() => r.addClass(badName, spiral));
  }
  assert.throws(() => r.addClass("rise", spiral));
  for (const badPath of [[], [[0, 0]], [[0, 0], [0, 0]], [[0, 0], [Infinity, 0]], [[0, 0], [NaN, 1]]]) {
    assert.throws(() => r.addClass("spiral", badPath));
  }
  assert.equal("spiral" in r.export().classes, false);

  const mutable = spiral.map(([x, y]) => [x, y]);
  r.addClass("spiral", mutable);
  mutable[0][0] = 9999;

  assert.throws(() => r.addClass("spiral", spiral));
  assert.equal(r.predict(spiral).label, "spiral");

  const reloaded = new Recognizer(r.export());
  assert.equal(reloaded.predict(spiral).label, "spiral");
  assert.equal(reloaded.export().classes.spiral.length, 1);
  assert.deepEqual(reloaded.export().classes.spiral[0][0], [0, 0]);

  reloaded.addExample("spiral", [
    [0, 0],
    [95, 0],
    [95, 95],
    [25, 95],
    [25, 40],
    [65, 40],
  ]);
  assert.equal(reloaded.export().classes.spiral.length, 2);

  reloaded.addClass("a", [
    [0, 0],
    [10, 50],
  ]);
  reloaded.addClass("a".repeat(32), [
    [0, 0],
    [50, 10],
  ]);
  assert.equal(Object.keys(reloaded.export().classes).length, 11);
});
