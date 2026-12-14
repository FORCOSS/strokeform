"""Reproducible, synthetic stress tests. No human recordings."""
from collections import Counter
import json
from math import sin, cos, radians
from random import Random
import sys

from seeds import ROOT, baseline
from strokeform import Recognizer, normalize

NEGATIVES = {
    'diagonal': [[0, 0], [100, 100]],
    'bowtie': [[0, 0], [100, 90], [100, 0], [0, 90], [0, 0]],
    'triangle': [[0, 90], [50, 0], [100, 90], [0, 90]],
    'valley': [[0, 0], [50, 80], [100, 0]],
    'tent': [[0, 80], [50, 0], [100, 80]],
    'orbit': [[cos(i*.1), sin(i*.1)] for i in range(64)],
    'backwards-rise': baseline()['classes']['rise'][0][::-1],
    'zigzag': [[0, 0], [20, 70], [50, 10], [80, 90], [100, 0]],
}


def perturb(path, rng):
    angle = radians(rng.uniform(-18, 18))
    aspect, shear = rng.uniform(.68, 1.32), rng.uniform(-.24, .24)
    scale = rng.uniform(55, 330)
    points = []
    for x, y in normalize(path):
        x, y = x + shear*y, aspect*y
        u = cos(angle)*x - sin(angle)*y
        v = sin(angle)*x + cos(angle)*y
        points.append([round(230 + scale*(u + rng.uniform(-.012, .012)), 3),
                       round(125 + scale*(v + rng.uniform(-.012, .012)), 3)])
    return points


def corpus(seed=7103, count=100):
    rng = Random(seed)
    for name, paths in baseline()['classes'].items():
        for _ in range(count):
            yield name, name, perturb(paths[0], rng)
    for name, path in NEGATIVES.items():
        for _ in range(count):
            yield name, None, perturb(path, rng)


def evaluate(model, cases):
    engine = Recognizer(model)
    totals, errors = Counter(), Counter()
    for source, expected, path in cases:
        match = engine.predict(path)
        label = match['label']
        if expected is None:
            totals['unknown'] += 1
            totals['false_accepts'] += int(label is not None)
        else:
            totals['known'] += 1
            totals['correct'] += int(label == expected)
            totals['wrong_class'] += int(label is not None and label != expected)
            totals['rejected'] += int(label is None)
        if label != expected:
            errors[f"{source} -> {label or match['reason']}"] += 1
    return dict(totals=dict(totals), errors=dict(errors.most_common()))


if __name__ == '__main__':
    name = sys.argv[1] if len(sys.argv) > 1 else 'default'
    model = json.loads((ROOT / 'models' / f'{name}.json').read_text())
    print(json.dumps(evaluate(model, corpus()), indent=2))
