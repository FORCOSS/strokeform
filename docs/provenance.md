# Provenance and reproducibility

This repository began with an empty Git history. Prior recognition code and test behavior were consulted read-only for requirements. No external source files, domain labels, training weights, artwork, personal traces or repository history were imported. The three implementations, sample paths, test cases, notebook graphics and procedural texture were created for Strokeform. The UI uses system fonts. The code, generated example models and artwork are covered by the root [MIT license](../LICENSE).

The eight base paths come from line segments and cubic curves defined in [seeds.py](../python/seeds.py). The baseline report was recorded before implementing fitting. The public model stores paths as its radial centers. There is no separate weight file.

| Stage | Seed | Procedure |
| --- | ---: | --- |
| Fit | 107 | 200 synthetic strokes per class, 10 rounds of eight-center k-means per class, choose the generated stroke closest to each centroid and retain the original |
| Calibration | 503 | 45 strokes per positive and negative family. Search thresholds 0.40–0.90 and margins 0.02–0.14 in increments of 0.02. Charge one for a rejected known and three for an incorrect acceptance |
| Evaluation | 7103 | 100 strokes per family, eight positive and eight negative families. Use the same cases for both models |
| Personal style | 933 | 100 short steps with displaced vertical segments. Add a single separate example, then repeat both evaluations |

The generator rotates paths by up to 18 degrees, applies vertical scaling and shear, adds independent coordinate noise, then scales and translates. Negatives include a diagonal, bowtie, triangle, valley, tent, orbit, reversed step and zigzag. These tests exercise the implementation within one synthetic distribution. They cannot establish accuracy on unseen shape families or real drawing styles.

## Build tooling

The npm lockfile pins TypeScript 5.9.3 (Apache-2.0), esbuild 0.28.2 and its platform binary (MIT), and playwright-core 1.66.0 (Apache-2.0). Their package metadata and licenses were checked locally. They are development tools. Neither packages nor browser binaries are vendored. The C# project uses the .NET runtime libraries and the Python tools use the standard library. Chrome is only needed for the UI test.
