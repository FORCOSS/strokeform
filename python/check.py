"""Check frozen measurements and compare three independent inference implementations."""

import json
import subprocess
import tempfile
from pathlib import Path

from evaluate import corpus, evaluate
from personalize import measure
from seeds import ROOT, baseline
from strokeform import Recognizer, normalize


def load(path):
    return json.loads((ROOT / path).read_text())


def reference(engine, case):
    if "teach" in case:
        engine = Recognizer(engine.model)
        engine.add_example(case["teach"]["label"], case["teach"]["points"])
        engine = Recognizer(engine.model)
    match = engine.predict(case["points"])
    if "name" in case:
        assert match["label"] == case.get("label"), case["name"]
        assert match["reason"] == case.get("reason", "matched"), case["name"]
    return {"normalized": normalize(case["points"]), "match": match}


def compare(command, expected):
    result = subprocess.run(
        command, check=False, cwd=ROOT, text=True, capture_output=True
    )
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    lines = result.stdout.splitlines()
    assert len(lines) == len(expected), lines[:1]
    worst = 0.0
    for i, (line, ref) in enumerate(zip(lines, expected)):
        actual = json.loads(line)
        for key in ("label", "reason"):
            assert actual["match"][key] == ref["match"][key], (i, key)
        a, b = actual["normalized"], ref["normalized"]
        assert len(a) == len(b), i
        for p, q in zip(a, b):
            worst = max(worst, abs(p[0] - q[0]), abs(p[1] - q[1]))
        for x, y in zip(
            actual["match"]["ranking"], ref["match"]["ranking"], strict=True
        ):
            assert x["label"] == y["label"], i
            worst = max(worst, abs(x["score"] - y["score"]))
        assert worst < 1e-10, (i, worst)
    print(
        f"{command[0]} vs Python: {len(lines)} cases, maximum absolute difference {worst:.3g}"
    )


def check():
    if not __debug__:
        raise RuntimeError("Run without -O to enable checks")
    model = load("models/default.json")
    assert load("models/baseline.json") == baseline()
    for data, name in [(baseline(), "baseline"), (model, "candidate")]:
        assert evaluate(data, corpus()) == load(f"docs/{name}.json"), name
    assert measure() == load("docs/personalization.json")
    engine = Recognizer(model)
    cases = load("tests/cases.json")
    cases.extend(
        {"name": k, "points": v[0], "label": k}
        for k, v in baseline()["classes"].items()
    )
    cases.extend({"points": path} for _, _, path in corpus())
    expected = [reference(engine, c) for c in cases]
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "cases.json"
        path.write_text(json.dumps(cases))
        args = ["models/default.json", str(path)]
        compare(["node", "tests/parity.mjs", *args], expected)
        subprocess.run(
            ["dotnet", "build", "dotnet/Demo", "-c", "Release"], check=True, cwd=ROOT
        )
        compare(["dotnet", "dotnet/Demo/bin/Release/net10.0/Demo.dll", *args], expected)


if __name__ == "__main__":
    check()
