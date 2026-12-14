"""A short, off-center step is the only simulated personal style here."""

import json
from random import Random

from evaluate import corpus, evaluate
from seeds import ROOT
from strokeform import Recognizer


def stylized_steps():
    rng = Random(933)
    for _ in range(100):
        x, y = rng.uniform(61, 79), rng.uniform(32, 54)
        yield "rise", "rise", [[0, y], [x, y], [x, 0], [100, 0]]


def measure():
    engine = Recognizer(json.loads((ROOT / "models/default.json").read_text()))
    result = {}
    for stage in ["before", "after"]:
        if stage == "after":
            engine.add_example("rise", [[0, 41], [68, 41], [68, 0], [100, 0]])
        result[stage] = {
            "style": evaluate(engine.model, stylized_steps())["totals"],
            "regression": evaluate(engine.model, corpus())["totals"],
        }
    return result


if __name__ == "__main__":
    print(json.dumps(measure(), indent=2))
