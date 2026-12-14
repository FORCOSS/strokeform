"""Original paths in a 100-unit, y-down canvas."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def curve(a, b, c, d):
    points = []
    for i in range(1, 21):
        t = i / 20
        u = 1 - t
        points.append(
            [
                round(u**3 * w + 3 * u * u * t * x + 3 * u * t * t * y + t**3 * z, 5)
                for w, x, y, z in zip(a, b, c, d)
            ]
        )
    return points


def baseline():
    loop = [[0, 69]]
    loop += curve(loop[-1], [29, 66], [75, -9], [48, 4])
    loop += curve(loop[-1], [22, 16], [27, 98], [100, 36])
    arch = [[0, 75]] + curve([0, 75], [0, -25], [100, -25], [100, 75])
    bridge = [[0, 75], [0, 0], [100, 0], [100, 75]]
    rise = [[0, 100], [50, 100], [50, 0], [100, 0]]

    def flip(path):
        return [[x, 100 - y] for x, y in path]

    paths = {
        "loop": loop,
        "unwind": loop[::-1],
        "rise": rise,
        "fall": flip(rise),
        "arch": arch,
        "bridge": bridge,
        "cup": flip(arch),
        "trough": flip(bridge),
    }
    return {
        "format": "strokeform/1",
        "samples": 48,
        "sigma": 0.11,
        "threshold": 0.44,
        "margin": 0.07,
        "classes": {name: [path] for name, path in paths.items()},
    }


def save(model, name):
    (ROOT / "models" / name).write_text(json.dumps(model, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    save(baseline(), "baseline.json")
