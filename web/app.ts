import {
  Recognizer,
  normalize,
  resample,
  type Point,
  type Stroke,
} from "../src/index";
import initial from "../models/default.json";

const byId = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const button = (id: string) => byId<HTMLButtonElement>(id);
const canvas = byId<HTMLCanvasElement>("canvas");
const ctx = canvas.getContext("2d")!;
const dots = byId<HTMLInputElement>("dots");
const dialog = byId<HTMLDialogElement>("dialog");
const select = byId<HTMLSelectElement>("class");
const file = byId<HTMLInputElement>("file");
const title = (name: string) => name[0].toUpperCase() + name.slice(1);
let engine = new Recognizer(initial);
let path: Point[] = [];
let frame: Point | null = null;
let selected = "";
let drawing: number | null = null;
let animation = 0;
let changed = false;

function displayPoints(): Point[] {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (frame) {
    const [fw, fh] = frame;
    const scale = Math.min(w / fw, h / fh);
    return path.map(([x, y]) => [
      (x - fw / 2) * scale + w / 2,
      (y - fh / 2) * scale + h / 2,
    ]);
  }
  const size = Math.min(w * 0.72, h * 0.87);
  const xs = path.map((p) => p[0]),
    ys = path.map((p) => p[1]);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const width = Math.max(...xs) - left,
    height = Math.max(...ys) - top;
  const scale = size / Math.max(width, height);
  return path.map(([x, y]) => [
    (x - left - width / 2) * scale + w / 2,
    (y - top - height / 2) * scale + h / 2,
  ]);
}

function paint(progress = 1) {
  ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  if (!path.length) return;
  const full = displayPoints();
  const points =
    progress === 1 ? full : resample(full).slice(0, Math.ceil(48 * progress));
  if (!points.length) return;
  const blue = "#384df2";
  function circle(
    [x, y]: Point,
    r: number,
    fill: string,
    border: string,
    width: number,
  ) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = width;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.lineWidth = canvas.clientWidth > 500 ? 7 : 5;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = blue;
  ctx.stroke();
  if (dots.checked && progress === 1)
    for (const p of resample(points)) circle(p, 3, "white", blue, 1.5);
  circle(points[0], 7, "white", blue, 4);
  circle(points.at(-1)!, 8, blue, "white", 2);
}

function update() {
  cancelAnimationFrame(animation);
  const { label, reason, ranking } = engine.predict(path);
  byId("winner").textContent = label
    ? title(label)
    : path.length
      ? "Unknown"
      : "Ready";
  byId("reason").textContent = {
    matched: "Matched",
    ambiguous: "Close tie",
    invalid: path.length ? "Too short" : "Waiting",
    distant: "Low similarity",
  }[reason];
  byId("reason").classList.toggle("unknown", !label);
  byId("scores").replaceChildren();
  for (let i = 0; i < 3; i++) {
    const c = ranking[i];
    const score = c ? c.score * 100 : 0;
    const block = document.createElement("div");
    block.innerHTML =
      '<div class="row"><span></span><span></span></div><div class="score"><div></div></div>';
    block.querySelector("span")!.textContent = c ? title(c.label) : "—";
    block.querySelector("span+span")!.textContent = c
      ? (score > 0 && score < 0.1 ? "<0.1" : score.toFixed(1)) + "%"
      : "—";
    block.querySelector<HTMLElement>(".score div")!.style.width = score + "%";
    byId("scores").append(block);
  }
  button("teach").disabled = button("replay").disabled = !ranking.length;
  button("clear").disabled = !path.length;
  byId("prompt").hidden = !!path.length;
  byId("source").textContent = selected
    ? "Sample"
    : path.length
      ? "Your stroke"
      : "Canvas";
  for (const el of byId("library").querySelectorAll("button"))
    el.setAttribute("aria-pressed", String(el.value === selected));
  byId("message").textContent = "";
  paint();
}

function show(name: string, stroke: Stroke) {
  drawing = null;
  path = stroke.map(([x, y]) => [x, y]);
  selected = name;
  frame = null;
  update();
}

function library() {
  const { classes } = engine.export();
  const names = Object.keys(classes);
  byId("summary").textContent =
    names.length +
    " classes · " +
    Object.values(classes).flat().length +
    " examples · 48 points";
  button("reset").disabled = !changed;
  byId("library").replaceChildren();
  select.replaceChildren();
  for (const name of names) {
    const stroke = classes[name][0];
    const coords = normalize(stroke).map(([x, y]) => [
      32 + x * 43,
      26 + y * 43,
    ]);
    const [x, y] = coords[0];
    const [u, v] = coords.at(-1)!;
    const el = document.createElement("button");
    el.value = name;
    el.innerHTML = `<svg viewBox="0 0 64 52" aria-hidden="true"><polyline points="${coords.join(" ")}" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="3.1" fill="white" stroke="currentColor" stroke-width="2"/><circle cx="${u}" cy="${v}" r="3.7" fill="currentColor"/></svg>`;
    el.append(title(name));
    el.onclick = () => show(name, stroke);
    byId("library").append(el);
    select.add(new Option(title(name), name));
  }
}

function position(event: PointerEvent): Point {
  const box = canvas.getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
}
canvas.onpointerdown = (e) => {
  if (drawing !== null || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drawing = e.pointerId;
  frame = [canvas.clientWidth, canvas.clientHeight];
  selected = "";
  path = [position(e)];
  update();
  byId("winner").textContent = "Drawing";
  byId("reason").textContent = "In progress";
};
canvas.onpointermove = (e) => {
  if (drawing !== e.pointerId) return;
  path.push(position(e));
  paint();
};
canvas.onpointerup = (e) => {
  if (drawing !== e.pointerId) return;
  drawing = null;
  path.push(position(e));
  if (path.every(([x, y]) => Math.hypot(x - path[0][0], y - path[0][1]) < 6))
    path = [];
  update();
};
canvas.onlostpointercapture = (e) => {
  if (drawing === e.pointerId) {
    drawing = null;
    show("", []);
  }
};
new ResizeObserver(() => {
  const scale = window.devicePixelRatio;
  canvas.width = canvas.clientWidth * scale;
  canvas.height = canvas.clientHeight * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  paint();
}).observe(canvas);
button("clear").onclick = () => show("", []);
dots.onchange = () => paint();
button("replay").onclick = () => {
  cancelAnimationFrame(animation);
  const start = performance.now();
  const play = (time: number) => {
    const t = Math.max(0, Math.min(1, (time - start) / 1000));
    paint(t);
    if (t < 1) animation = requestAnimationFrame(play);
  };
  animation = requestAnimationFrame(play);
};
button("teach").onclick = () => {
  select.value = engine.predict(path).ranking[0].label;
  dialog.returnValue = "cancel";
  dialog.showModal();
};
dialog.onclose = () => {
  if (dialog.returnValue !== "add") return;
  const candidate = new Recognizer(engine.export());
  candidate.addExample(select.value, path);
  if (new Blob([JSON.stringify(candidate.export())]).size > 2_000_000) {
    byId("message").textContent =
      "This example would exceed the 2 MB model limit.";
    return;
  }
  engine = candidate;
  const name = title(select.value);
  changed = true;
  library();
  update();
  byId("message").textContent =
    "Example added to " + name + ". Export to save it on this device.";
};
button("export").onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(engine.export())], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "strokeform.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
button("import").onclick = () => file.click();
file.onchange = async () => {
  const data = file.files?.[0];
  if (!data) return;
  file.value = "";
  try {
    if (data.size > 2_000_000) throw new Error("Large model");
    const next = new Recognizer(JSON.parse(await data.text()));
    const classes = next.export().classes;
    if (
      Object.keys(classes).length > 32 ||
      Object.values(classes).some((paths) => paths[0].length > 10000)
    )
      throw new Error("Large library");
    if (
      changed &&
      !confirm("Replace your current model? Unsaved examples will be lost.")
    )
      return;
    engine = next;
    changed = true;
    library();
    show(Object.keys(classes)[0], Object.values(classes)[0][0]);
  } catch {
    byId("message").textContent =
      "Cannot load model. Use strokeform/1 JSON up to 2 MB and 32 classes.";
  }
};
button("reset").onclick = () => {
  if (!confirm("Restore the original model and discard unsaved changes?"))
    return;
  engine = new Recognizer(initial);
  changed = false;
  library();
  show("loop", engine.export().classes.loop[0]);
};
library();
show(
  "loop",
  initial.classes.loop[0].map(([x, y]) => [x + 0.17 * y, y * 1.08]),
);
