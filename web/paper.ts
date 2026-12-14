import type { Point } from "../src/index";

export function paper() {
  const grain = document.createElement("canvas");
  grain.width = grain.height = 144;
  const context = grain.getContext("2d")!;
  const pixels = context.createImageData(144, 144);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = Math.floor(Math.random() * 256);
    pixels.data.set([value, value, value, 255], i);
  }
  context.putImageData(pixels, 0, 0);
  document.documentElement.style.setProperty(
    "--grain",
    "url(" + grain.toDataURL() + ")",
  );
  const spine = document.querySelector(".spine")!;
  for (let i = 0; i < 17; i++) spine.append(document.createElement("i"));
}

// A broad nib deposits more ink on downstrokes. Input coordinates stay intact.
export function ink(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  width: number,
) {
  ctx.strokeStyle = color;
  ctx.lineJoin = ctx.lineCap = "round";
  let weight = 0.7;
  let previous = points[0];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [u, v] = points[i];
    const len = Math.hypot(u - x, v - y);
    if (len < 0.01) continue;
    const down = (v - y) / len;
    weight =
      0.48 * weight + 0.52 * (0.64 + 0.42 * down + 0.14 * Math.abs(down));
    ctx.lineWidth = width * weight;
    ctx.beginPath();
    ctx.moveTo(...previous);
    // Soften the joins on curves while retaining corners on sparse polylines.
    const next = points[i + 1];
    if (next && len < 46 && Math.hypot(next[0] - u, next[1] - v) < 46) {
      previous = [(u + next[0]) / 2, (v + next[1]) / 2];
      ctx.quadraticCurveTo(u, v, ...previous);
    } else {
      previous = points[i];
      ctx.lineTo(u, v);
    }
    ctx.stroke();
  }
}
