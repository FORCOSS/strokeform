import { readFileSync } from "node:fs";
import { Recognizer, normalize } from "../dist/index.js";

const load = (path) => JSON.parse(readFileSync(path, "utf8"));
const shared = new Recognizer(load(process.argv[2]));
for (const { teach, points } of load(process.argv[3])) {
  let engine = shared;
  if (teach) {
    engine = new Recognizer(shared.export());
    engine.addExample(teach.label, teach.points);
    engine = new Recognizer(engine.export());
  }
  console.log(
    JSON.stringify({
      normalized: normalize(points),
      match: engine.predict(points),
    }),
  );
}
