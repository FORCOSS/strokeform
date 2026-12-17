export type Point = readonly [number, number];
export type Stroke = readonly Point[];
export type Model = {
  format: "strokeform/1";
  samples: 48;
  sigma: number;
  threshold: number;
  margin: number;
  classes: Record<string, Stroke[]>;
};
export type Match = {
  label: string | null;
  reason: "matched" | "invalid" | "distant" | "ambiguous";
  ranking: { label: string; score: number }[];
};

const validPoint = (p: Point) =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export function resample(path: Stroke): Point[] {
  if (!Array.isArray(path) || path.length < 2 || !path.every(validPoint))
    return [];
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    const dx = path[i][0] - path[i - 1][0],
      dy = path[i][1] - path[i - 1][1];
    lengths.push(lengths[i - 1] + Math.sqrt(dx * dx + dy * dy));
  }
  const total = lengths[lengths.length - 1];
  if (!Number.isFinite(total) || total < 1e-8) return [];
  const points: Point[] = [];
  let right = 1;
  for (let i = 0; i < 48; i++) {
    const target = total * (i / 47);
    while (right < path.length - 1 && lengths[right] <= target) right++;
    const span = lengths[right] - lengths[right - 1];
    const t = span > 0 ? (target - lengths[right - 1]) / span : 1;
    const a = path[right - 1],
      b = path[right];
    points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return points;
}

export function normalize(path: Stroke): Point[] {
  const points = resample(path);
  if (!points.length) return [];
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const width = Math.max(...xs) - left,
    height = Math.max(...ys) - top;
  const scale = Math.max(width, height);
  if (scale < 1e-8) return [];
  return points.map(([x, y]) => [
    (x - left - width / 2) / scale,
    (y - top - height / 2) / scale,
  ]);
}

function unit(stroke: Stroke) {
  const points = normalize(stroke);
  if (!points.length) throw new Error("Invalid stroke");
  return points;
}

const CLASS_NAME = /^[a-z][a-z0-9-]{0,31}$/;

export class Recognizer {
  readonly #model: Model;
  readonly #centers = new Map<string, Stroke[]>();

  constructor(data: unknown) {
    const model = data as Model;
    if (
      model?.format !== "strokeform/1" ||
      model.samples !== 48 ||
      ![model.sigma, model.threshold, model.margin].every(
        (x) => Number.isFinite(x) && x > 0 && x <= 1,
      ) ||
      model.sigma < 0.001 ||
      !model.classes ||
      typeof model.classes !== "object" ||
      Object.keys(model.classes).length < 2
    )
      throw new Error("Invalid model");
    this.#model = structuredClone(model);
    for (const [label, paths] of Object.entries(this.#model.classes)) {
      if (!CLASS_NAME.test(label) || !Array.isArray(paths) || !paths.length)
        throw new Error("Invalid class");
      this.#centers.set(label, paths.map(unit));
    }
  }

  addClass(label: string, path: Stroke) {
    if (typeof label !== "string" || !CLASS_NAME.test(label))
      throw new Error("Invalid class");
    if (this.#centers.has(label)) throw new Error("Class already exists");
    this.#centers.set(label, [unit(path)]);
    this.#model.classes[label] = [structuredClone(path)];
  }

  addExample(label: string, path: Stroke) {
    const units = this.#centers.get(label);
    if (!units) throw new Error("Unknown class");
    units.push(unit(path));
    this.#model.classes[label].push(structuredClone(path));
  }

  export(): Model {
    return structuredClone(this.#model);
  }

  predict(path: Stroke): Match {
    const points = normalize(path);
    if (!points.length) return { label: null, reason: "invalid", ranking: [] };
    const { threshold, margin, sigma } = this.#model;
    const ranking = Array.from(this.#centers, ([label, units]) => {
      let best = Infinity;
      for (const center of units) {
        let sum = 0;
        for (let i = 0; i < 48; i++) {
          const dx = points[i][0] - center[i][0],
            dy = points[i][1] - center[i][1];
          sum += dx * dx + dy * dy;
        }
        best = Math.min(best, sum);
      }
      return { label, score: Math.exp(-best / (2 * 48 * sigma * sigma)) };
    }).sort((a, b) => b.score - a.score || (a.label < b.label ? -1 : 1));
    const [first, second] = ranking;
    const reason =
      first.score < threshold
        ? "distant"
        : first.score - second.score < margin
          ? "ambiguous"
          : "matched";
    return {
      label: reason === "matched" ? first.label : null,
      reason,
      ranking,
    };
  }
}
