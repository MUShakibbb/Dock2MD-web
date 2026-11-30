---
title: Benchmarks, Archives & Citation
description: Verified v0.5.0 validation benchmarks, permanent Zenodo DOIs, and how to cite Dock2MD.
---

## Verified Validation Corpus (`v0.5.0`)

Every benchmark below was executed through the real `dock2md` CLI on the archived `v0.5.0` release (`7,883` passing non-slow unit/contract tests, `0` failed, `27` skipped):

| Validation Study | Dataset / Scale | Headline Measured Result | Honest Caveat / Scope |
|---|---|---|---|
| **Deposited wwPDB Cohorts** | `1,210` structures (`Pop B` 600, Registry 138, 2026 holdout `Pop C` 472) | `0` unhandled tracebacks; Registry `12/12` genuine conflicts refused; Pop C `6/6` conflicts + `1` ambiguous twisted bond refused | Genuine deposited conflicts are low base-rate (`2/600` Pop B, `6/472` Pop C) |
| **Synthetic Stereochemical Inversions** | `5,371` CLI runs (`3,026` inversions + `2,339` clean negatives; crystal + docked PDBQTs) | **`3,026 / 3,026`** inversions refused; **`0 / 2,339`** stereo FPs (`36` non-stereo typed refusals) | Hardened RDKit `M2'` + template also catches `3,008/3,026`; Dock2MD adds native `.pdbqt` + explicit-H + end-to-end integration |
| **Explicit Wrong-Face H Audit** | `8,795` DEKOIS Vina builds + `460` Pop B + `100` H-flip stress test | Pre-fix `39.61%` (DEKOIS) / `66.1%` (Pop B) → **`0.00%`** (`0/4,183` & `0/447`); `98/100` flips caught vs `0/96` default PoseBusters | `4/100` strained inputs refused |
| **External Redocking** | `85` Astex Diverse × 3 seeds (`255` runs) | `68/85` completed, `17/85` deterministic Meeko cofactor/glycan refusals, `0` unhandled tracebacks | No docking accuracy superiority claimed |
| **Controlled MD-Prep Fault Matrix** | `26` Astex × `10` single-fault classes × 5 routes | **`190 / 190`** named stops on completed controls vs `5/10` silent on unguarded tutorials / StreaMD | `8/10` fault classes pre-dated `v0.5.0`; `X1`/`NEG-007` added in-sample |
| **Load-Time Config Contracts** | `14` injected YAML/CSV faults + `4` supplemental | **`14 / 14`** + `4 / 4` refused in **`0.46–0.63 s`** | Valid controls `3/3` passed |
| **ML Dataset Export & Ranking** | `21` DEKOIS 2.0 targets (`8,420` poses) + 3 ChEMBL targets | `105/105` bundles, **`23,284,872 / 23,284,872`** exact matrix cells, `332/333` macrocycle recovery | Null BEDROC & Murcko-CV uplift over standalone docking / ECFP4 (candidly reported) |
| **MD Provenance & Protocol v1** | `12/12` 5 ns GPU replicas + `4 × 100 ns` UOX (`4N3M`) | All runs clean; UOX demonstrates structural impact of imposed protonation state | Single-system provenance audit; Protocol v2 & OpenMM remain experimental |

---

## Permanent Open Archives

- **Source Repository (latest `v0.5.1`):** [github.com/MUShakibbb/Dock2MD](https://github.com/MUShakibbb/Dock2MD)
- **Zenodo Code Archive (`v0.5.0` manuscript baseline):** [doi.org/10.5281/zenodo.24650808](https://doi.org/10.5281/zenodo.24650808) *(Concept DOI: `10.5281/zenodo.24650807`)*
- **Zenodo Benchmark Archive:** [doi.org/10.5281/zenodo.24582762](https://doi.org/10.5281/zenodo.24582762)
- **Zenodo UOX Raw Trajectories (`4 × 100 ns`):** [doi.org/10.5281/zenodo.24614485](https://doi.org/10.5281/zenodo.24614485)

## How to Cite Dock2MD

```bibtex
@software{shakib_dock2md_2026,
  author       = {Shakib, Md Misbah Uddin},
  title        = {Dock2MD: A Modular, Auditable Workflow for Structure-Based Drug Design},
  version      = {0.5.0},
  year         = {2026},
  publisher    = {Zenodo},
  doi          = {10.5281/zenodo.24650808},
  url          = {https://github.com/MUShakibbb/Dock2MD}
}
```
