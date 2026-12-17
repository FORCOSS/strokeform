"""Reference evaluator for the strokeform/1 model."""

import itertools
import re
from copy import deepcopy
from math import exp, isfinite, sqrt


def normalize(path):
    if len(path) < 2:
        return []
    lengths = [0.0]
    for (x, y), (a, b) in itertools.pairwise(path):
        dx, dy = a - x, b - y
        lengths.append(lengths[-1] + sqrt(dx * dx + dy * dy))
    total = lengths[-1]
    if not isfinite(total) or total < 1e-8:
        return []
    points = []
    right = 1
    for i in range(48):
        target = total * (i / 47)
        while right < len(path) - 1 and lengths[right] <= target:
            right += 1
        span = lengths[right] - lengths[right - 1]
        t = (target - lengths[right - 1]) / span if span > 0 else 1
        points.append([a + (b - a) * t for a, b in zip(path[right - 1], path[right])])
    xs, ys = zip(*points)
    left, top = min(xs), min(ys)
    width, height = max(xs) - left, max(ys) - top
    scale = max(width, height)
    if scale < 1e-8:
        return []
    return [
        [(x - left - width / 2) / scale, (y - top - height / 2) / scale]
        for x, y in points
    ]


def distance2(a, b):
    return (
        sum((x - u) * (x - u) + (y - v) * (y - v) for (x, y), (u, v) in zip(a, b)) / 48
    )


class Recognizer:
    def __init__(self, model):
        if (
            model.get("format") != "strokeform/1"
            or model.get("samples") != 48
            or not isinstance(model.get("classes"), dict)
            or len(model["classes"]) < 2
            or not all(
                type(model.get(k)) in (int, float) and 0 < model[k] <= 1
                for k in ("sigma", "threshold", "margin")
            )
            or model["sigma"] < 0.001
        ):
            raise ValueError("Invalid model")
        self.model = deepcopy(model)
        self.centers = {}
        for name, paths in self.model["classes"].items():
            if (
                not re.fullmatch("[a-z][a-z0-9-]{0,31}", name)
                or not isinstance(paths, list)
                or not paths
            ):
                raise ValueError("Invalid class")
            self.centers[name] = [self._unit(path) for path in paths]

    @staticmethod
    def _unit(path):
        if not isinstance(path, list) or any(
            not isinstance(p, list)
            or len(p) != 2
            or any(type(x) not in (int, float) or not isfinite(x) for x in p)
            for p in path
        ):
            raise ValueError("Invalid points")
        unit = normalize(path)
        if not unit:
            raise ValueError("Invalid stroke")
        return unit

    def add_class(self, label, path):
        if not isinstance(label, str) or not re.fullmatch(
            "[a-z][a-z0-9-]{0,31}", label
        ):
            raise ValueError("Invalid class")
        if label in self.centers:
            raise ValueError("Class already exists")
        self.centers[label] = [self._unit(path)]
        self.model["classes"][label] = [deepcopy(path)]

    def add_example(self, label, path):
        if label not in self.centers:
            raise ValueError("Unknown class")
        self.centers[label].append(self._unit(path))
        self.model["classes"][label].append(deepcopy(path))

    def export(self):
        return deepcopy(self.model)

    def predict(self, path):
        points = normalize(path)
        if not points:
            return {"label": None, "reason": "invalid", "ranking": []}
        ranking = []
        for label, units in self.centers.items():
            d = min(distance2(points, unit) for unit in units)
            ranking.append(
                {"label": label, "score": exp(-d / (2 * self.model["sigma"] ** 2))}
            )
        ranking.sort(key=lambda c: (-c["score"], c["label"]))
        first, second = ranking[:2]
        reason = "matched"
        if first["score"] < self.model["threshold"]:
            reason = "distant"
        elif first["score"] - second["score"] < self.model["margin"]:
            reason = "ambiguous"
        return {
            "label": first["label"] if reason == "matched" else None,
            "reason": reason,
            "ranking": ranking,
        }
