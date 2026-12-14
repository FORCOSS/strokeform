"""Fit Gaussian centers by class. Use separate seeds for fitting and calibration."""

from random import Random

from evaluate import corpus, perturb
from seeds import baseline, save
from strokeform import Recognizer, distance2, normalize


def medoids(paths, count):
    vectors = [normalize(path) for path in paths]
    centers = vectors[:count]
    for _ in range(10):
        groups = [[] for _ in centers]
        for x in vectors:
            i = min(range(count), key=lambda j: distance2(x, centers[j]))
            groups[i].append(x)
        for i, group in enumerate(groups):
            if group:
                centers[i] = [
                    [sum(axis) / len(group) for axis in zip(*points)]
                    for points in zip(*group)
                ]
    # Store real paths closest to the learned centroids for portable, repeatable loading.
    return [
        paths[min(range(len(paths)), key=lambda j: distance2(c, vectors[j]))]
        for c in centers
    ]


def calibrate(model):
    engine = Recognizer(model)
    rows = []
    for _, label, path in corpus(seed=503, count=45):
        a, b = engine.predict(path)["ranking"][:2]
        rows.append((label, a["label"], a["score"], a["score"] - b["score"]))

    def cost(threshold, margin):
        loss = 0
        for expected, nearest, score, gap in rows:
            if score < threshold or gap < margin:
                loss += int(expected is not None)
            elif nearest != expected:
                loss += 3
        return loss

    _, model["threshold"], model["margin"] = min(
        (cost(t / 100, m / 100), t / 100, m / 100)
        for t in range(40, 91, 2)
        for m in range(2, 16, 2)
    )


def fit():
    rng = Random(107)
    model = baseline()
    for paths in model["classes"].values():
        paths.extend(medoids([perturb(paths[0], rng) for _ in range(200)], 8))
    calibrate(model)
    return model


if __name__ == "__main__":
    save(fit(), "default.json")
