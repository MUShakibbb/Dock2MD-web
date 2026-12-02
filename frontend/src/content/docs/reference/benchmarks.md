---
title: Benchmarks, Archives & Citation
description: Authoritative index of verified v0.5.0 validation benchmarks, v0.5.1 cross-platform CI verification, permanent Zenodo archives, and citation metadata.
---

This page is the authoritative index of Dock2MD's measured validation evidence. Every scientific study below ran through the real `dock2md` CLI on the archived **`v0.5.0`** manuscript baseline (`7,883` passing non-slow tests, `0` failed, `27` skipped).

## Verified Validation Benchmarks (`v0.5.0`)

| Study | Dataset / Scale | Headline Measured Result | Honest Scope & Caveats |
|---|---|---|---|
| **Deposited wwPDB Cohorts** | `1,210` structures (`Pop B` 600, Registry 138, 2026 holdout `Pop C` 472) | `0` unhandled tracebacks; Registry `12/12` genuine conflicts refused; Pop C `6/6` conflicts + `1` ambiguous twisted bond refused | Genuine deposited conflicts are low base-rate (`2/600` Pop B, `6/472` Pop C) |
| **Synthetic Stereochemical Inversions** | `5,371` CLI runs (`3,026` inversions + `2,339` clean negatives; crystal + docked PDBQTs) | **`3,026 / 3,026`** inversions refused; **`0 / 2,339`** stereo FPs (`36` non-stereo typed refusals) | Hardened RDKit `M2'` + template also catches `3,008/3,026`; Dock2MD adds native `.pdbqt`, explicit-H checks, and pipeline integration |
| **Explicit Wrong-Face H Audit** | `8,795` DEKOIS Vina builds + `460` Pop B + `100` H-flip stress test | Pre-fix `39.61%` (DEKOIS) / `66.1%` (Pop B) → **`0.00%`** (`0/4,183` & `0/447`); `98/100` flips caught vs. `0/96` default PoseBusters | `4/100` strained inputs refused |
| **External Redocking** | `85` Astex Diverse × 3 seeds (`255` runs) | `68/85` completed, `17/85` deterministic Meeko cofactor/glycan refusals, `0` unhandled tracebacks | No docking accuracy superiority claimed |
| **Controlled MD-Prep Fault Matrix** | `26` Astex × `10` single-fault classes × 5 routes | **`190 / 190`** named stops on completed controls vs. `5/10` silent on unguarded tutorials / StreaMD | `8/10` fault classes pre-dated `v0.5.0`; `X1`/`NEG-007` added in-sample |
| **Load-Time Config Contracts** | `14` injected YAML/CSV faults + `4` supplemental | **`14 / 14`** + `4 / 4` refused in **`0.46–0.63 s`** | Valid controls `3/3` passed |
| **ML Dataset Export & Ranking** | `21` DEKOIS 2.0 targets (`8,420` poses) + 3 ChEMBL targets | `105/105` bundles, **`23,284,872 / 23,284,872`** exact matrix cells, `332/333` macrocycle recovery | Null BEDROC & Murcko-CV uplift over standalone docking / ECFP4 (candidly reported) |
| **MD Provenance & Protocol v1** | `12/12` 5 ns GPU replicas + `4 × 100 ns` UOX (`4N3M`) | All runs clean; UOX demonstrates structural impact of imposed protonation state | Single-system provenance audit; Protocol v2 & OpenMM remain experimental |
| **Cross-Model AI Agent Crossover** | `36` blocks, `6` traps (Claude Sonnet 5.5 + Gemini 4 Carbon) | Generic prompt + `dock2md` CLI matched oracle explicit-rules prompt: **`72/72`** trap refusals, **`8/8`** structured provenance | Raw-tool generic prompts accumulated silent coercions and unreviewed helper scripts |

---

## `v0.5.1` Cross-Platform Verification (`DD-509`, `EV-BENCH-319`)

Patch release **`v0.5.1`** introduces **zero scientific, algorithmic, MD Protocol v1, execution/resume, or benchmark changes relative to `v0.5.0`**. It adds experimental Apple Silicon macOS and native Windows CLI portability verified on GitHub-hosted 3-OS CI (`commit 785eb0c4`, PR `#1`):

| Platform (GitHub Actions Runner) | Environment & Tools | Verified CI Result (`0` failed) |
|---|---|---|
| **Linux** (`ubuntu-24.04`, run `46303630609`) | `environment.yml`, Python `3.12.15` | Fast suite: **`7,860 passed, 68 skipped`** |
| **macOS Apple Silicon** (`macos-15`, `arm64`, run `46303630646`) | `environment.yml`, separate `vina=1.2.5`, `smina=2020.12.10`, `gromacs=2026.3`, OpenMM `8.5.2` (`spawn`) | Fast suite: **`7,863 passed, 65 skipped`**; real Vina/Smina docking (`14 passed`); real ACPYPE/GROMACS-prep/OpenMM (`19 passed`); end-to-end CPU GROMACS apo + GAFF2 complex MD (`exit 0`) |
| **Native Windows** (`windows-latest`, `win-64`, run `46303630723`) | `environment-windows.yml`, `vina_1.2.5_win.exe`, `smina=2020.12.10`, OpenMM `8.5.2` (PowerShell + `cmd.exe`) | Fast suite: **`7,815 passed, 111 skipped`**; real Vina/Smina docking (`14 passed`); real OpenMM apo MD + resume (`3 passed`); `doctor --profile docking` green |

---

## Permanent Open Archives

| Resource | Persistent Link / DOI | Scope |
|---|---|---|
| **Preprint (Primary Citation)** | [`10.21203/rs.3.rs-11917977/v1`](https://doi.org/10.21203/rs.3.rs-11917977/v1) | Research Square preprint (`2026-12-01`) — primary manuscript reference |
| **Source Code (Latest `v0.5.1`)** | [github.com/MUShakibbb/Dock2MD](https://github.com/MUShakibbb/Dock2MD) | Active MIT repository + 3-OS GitHub-hosted CI |
| **Zenodo Software Concept DOI (All Versions)** | [`10.5281/zenodo.24650807`](https://doi.org/10.5281/zenodo.24650807) | Version-agnostic Zenodo DOI resolving to the latest archived Dock2MD release |
| **Zenodo Code Archive (`v0.5.0` Baseline)** | [`10.5281/zenodo.24650808`](https://doi.org/10.5281/zenodo.24650808) | Exact frozen source snapshot matching the `v0.5.0` benchmark table above |
| **Zenodo Benchmark Archive** | [`10.5281/zenodo.24582762`](https://doi.org/10.5281/zenodo.24582762) | Benchmark scripts, inputs, and result tables |
| **Zenodo UOX Raw Trajectories** | [`10.5281/zenodo.24614485`](https://doi.org/10.5281/zenodo.24614485) | `4 × 100 ns` urate oxidase (`4N3M`) trajectories |

---

## How to Cite Dock2MD

Please cite the **Research Square preprint** ([`10.21203/rs.3.rs-11917977/v1`](https://doi.org/10.21203/rs.3.rs-11917977/v1), published `2026-12-01`) as the primary reference for Dock2MD. Author: **Md Misbah Uddin Shakib** (ORCID [`0009-0007-6921-2211`](https://orcid.org/0009-0007-6921-2211), Department of Biochemistry and Molecular Biology, Mawlana Bhashani Science and Technology University). Machine-readable metadata is also maintained in [`CITATION.cff`](https://github.com/MUShakibbb/Dock2MD/blob/main/CITATION.cff). Every run also writes a `CITATION.txt` listing the external tools actually invoked — cite those tools as well.

### Primary Citation — Preprint (Research Square)

```bibtex
@article{shakib_dock2md_2026,
  author       = {Shakib, Md Misbah Uddin},
  title        = {Dock2MD: a declarative workflow enforcing chemical contracts across molecular docking, interaction triage, molecular dynamics, and dataset export},
  journal      = {Research Square},
  year         = {2026},
  month        = dec,
  note         = {Preprint},
  doi          = {10.21203/rs.3.rs-11917977/v1},
  url          = {https://doi.org/10.21203/rs.3.rs-11917977/v1}
}
```

<details>
<summary>Secondary Citation — Software Archive (Zenodo Concept DOI)</summary>

```bibtex
@software{shakib_dock2md_software_2026,
  author       = {Shakib, Md Misbah Uddin},
  title        = {Dock2MD: A Modular, Auditable Workflow for Structure-Based Drug Design},
  year         = {2026},
  publisher    = {Zenodo},
  doi          = {10.5281/zenodo.24650807},
  url          = {https://doi.org/10.5281/zenodo.24650807},
  note         = {Concept DOI (all versions). Frozen v0.5.0 manuscript code archive: 10.5281/zenodo.24650808}
}
```

</details>

## Next Steps

- Install Dock2MD via Conda in [Installation](/getting-started/installation/).
- Compare Dock2MD's boundary coverage against peer tools in [Tool Comparison & FAQ](/reference/comparison-and-faq/).
