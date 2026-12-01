---
title: Scope & Honest Limits
description: A 30-second decision table showing what Dock2MD guarantees, what is experimental, and what belongs in an upstream or specialist tool.
---

Dock2MD states its scientific and engineering boundaries upfront so you know in 30 seconds whether it fits your target — and which upstream tool to pair it with when a step is deliberately out of scope.

## 30-Second Decision Table

| Domain / Requirement | Status | What Dock2MD Does | Recommended Companion / Alternative |
|---|---|---|---|
| **Non-covalent small-molecule ligands** (Vina, Smina, GNINA, AD4, rDock, Glide/GOLD read-only) | **In Scope** | Full authority-separated reconstruction, PLIP 3.0.0 profiling, ranking, and GROMACS Protocol v1 MD | — |
| **Tetrahedral (`R/S`), `E/Z`, and explicit stereogenic-H verification** | **In Scope** (on `-l` path) | Refuses inversions (`ChiralInversionError`), planar/twisted ambiguity, and wrong-face H (`< 1.6 Å`) | For `rDock`/`GOLD`, pass `-l` explicitly to enable the gate |
| **Exotic stereochemistry** (allenes, P(III), spiro-borates, atropisomers) | **Out of Scope** | Not judged by the RDKit SMILES-based stereo gate | Inspect manually or validate with specialist stereochemistry tooling |
| **Ligand protonation, pKa & tautomer enumeration** | **Out of Scope (by design)** | Preserves the **exact** protonation state and formal charge of your `-l` reference without mutating it | Prepare target microstates upstream with `dimorphite_dl`, Schrödinger Epik, or OpenEye QUACPAC |
| **Receptor preparation** (missing loops, His tautomerization, altlocs, water curation) | **Out of Scope (by design)** | Consumes your prepared receptor unchanged; refuses backbone gaps and records altloc conformer `A` | Prepare upstream with Protein Preparation Wizard, PDBFixer, or ChimeraX Dock Prep *(see caution below)* |
| **Metalloproteins & metal coordination sites** | **Detected, Not Modeled** | Detects coordination sites and refuses by default (`MetalCoordinationError`), or logs an explicit `acknowledge` override | Parameterize bonded metal centres externally (`MCPB.py`, CHARMM-GUI, or QM/MM) |
| **Covalent ligands** | **Out of Scope** | Refuses ligand–protein contacts within `1.15 × Σr_cov` instead of extracting them as free ligands | Use covalent docking / covalent MD pipelines |
| **Membrane bilayers & nucleic-acid receptors** | **Out of Scope** | Refuses membrane pressure-coupling requests (`ExecutionPolicyError`) and unsupported nucleic residues (`UnsupportedResidueError`) | CHARMM-GUI Membrane Builder, AMBER nucleic force fields |
| **Binding free-energy calculations (FEP / TI / MM-PBSA)** | **Out of Scope** | Produces reproducible MD trajectories and contact persistence only | OpenFE, `pmx`, `gmx_MMPBSA` |
| **MD Protocol v2 (restrained eq) & OpenMM backend** | **Experimental** | Opt-in only; **Protocol v1 + GROMACS** remains the validated, frozen default | Use GROMACS Protocol v1 for production provenance |
| **Virtual-screening enrichment superiority** | **Not Claimed** | Provides transparent, multi-metric, constraint-driven triage (`final_ranking.csv`); untuned interaction blending showed no Bonferroni-significant uplift over standalone docking/ECFP4 across 20 DEKOIS 2.0 targets | Use Dock2MD for auditable active-site constraints, not black-box AUC tuning |
| **Operating systems** | **Linux / WSL2 primary** | Native macOS (`arm64`) and native Windows CLI are **experimental (`v0.5.1`)**; full GROMACS + ACPYPE + PLIP MD targets Linux/WSL2 | Use WSL2 Ubuntu on Windows or [Google Colab](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb) |

:::caution[Watch ChimeraX Dock Prep defaults]
ChimeraX/Chimera Dock Prep deletes metal ions (`delIons: true`) and collapses alternate locations (`delAltLocs: true`) by default. Dock2MD cannot restore a metal ion that was stripped upstream — inspect your prepared receptor before running `dock2md`.
:::

---

## Choices Dock2MD Makes Automatically (Logged, Never Silent)

Where Dock2MD does make an automatic choice rather than refusing, it logs the choice explicitly:

1. **Alternate-location residues (`altloc`):** Receptor preparation during `run`/`dock` selects conformer `A` and records every affected residue and occupancy under `run_stage.receptor_preparation.altloc` in `run_manifest.json`.
2. **Ranking weight renormalization:** Disabling a metric redistributes its weight across the remaining enabled metrics and prints the effective weights in the `Ranking:` log line. A warning appears only if all listed metrics are enabled and their weights do not sum to `1.0`.
3. **Best-effort version capture:** Dependency version detection never aborts a completed run; an unprobeable version is recorded explicitly as `"unknown"` rather than guessed.
4. **Open Babel version sensitivity (`3.1.1` vs. `3.2.1`):** Conda-forge `openbabel=3.1.1` is pinned in `environment.yml`. Empirical audits (`EV-BENCH-232`) found `openbabel=3.2.1` diverges on `67/512` coordinate-only PDBs (`0/115` with `CONECT` records) and `2/9` MD trajectory systems. `dock2md doctor` flags `3.2.1` as `[DIFFERS]` and `run_manifest.json` records the exact backend used.

## Next Steps

- Ready to set up your environment? Go to [Installation](/getting-started/installation/).
- Compare Dock2MD directly against Open Babel, Meeko, PoseBusters, StreaMD, and AMIA in [Tool Comparison & FAQ](/reference/comparison-and-faq/).
