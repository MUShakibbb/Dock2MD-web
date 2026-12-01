---
title: Scope & Honest Limits
description: A 30-second decision table of what Dock2MD guarantees, what is experimental, platform boundaries, and what belongs in an upstream specialist tool.
---

Dock2MD declares its scientific, platform, and licensing boundaries upfront so you know in 30 seconds what is verified, what is experimental, and where an upstream specialist tool belongs. Whenever Dock2MD makes an automatic choice rather than refusing, that choice is logged in output provenance.

## 1. Scientific Scope (30-Second Decision Table)

| Domain / Requirement | Status | Dock2MD Behavior | Recommended Companion |
|---|---|---|---|
| **Non-covalent small-molecule ligands** (Vina, Smina, GNINA, AD4, rDock; Glide/GOLD read-only) | **In Scope** | Full authority-separated reconstruction, PLIP 3.0.0 profiling, explainable ranking, and GROMACS Protocol v1 MD | — |
| **Tetrahedral `R/S`, `E/Z` & explicit-H verification** (`-l` path) | **In Scope** | Refuses inversions (`ChiralInversionError`), planar/twisted ambiguity, and misplaced explicit H | For `rDock`/`GOLD`, pass `-l` explicitly |
| **Exotic stereochemistry** (allenes, atropisomers, P(III), spiro-borates) | **Out of Scope** | Not judged by the tetrahedral/`E/Z` stereo gate | Inspect manually or use specialist stereo tooling |
| **Protonation, pKa & tautomer enumeration** | **Out of Scope (by design)** | Preserves the exact microstate and formal charge of `-l` without mutating it | `dimorphite_dl`, Epik, or QUACPAC upstream |
| **Receptor repair** (missing loops, His tautomers, water curation) | **Out of Scope (by design)** | Consumes your prepared receptor; refuses backbone gaps (`> 0.2 nm`) and reduces altlocs deterministically | Protein Preparation Wizard, PDBFixer, or ChimeraX Dock Prep *(see caution)* |
| **Metalloproteins & coordination sites** | **Detected, Not Modeled** | Refuses ligand-coordinating or unsupported metals by default (`MetalCoordinationError` / `UnsupportedMetalError`), unless `metal_site.policy: acknowledge` | `MCPB.py`, CHARMM-GUI, or QM/MM |
| **Covalent ligands** | **Out of Scope** | Refuses ligand–protein contacts `< 1.15 × Σr_cov` (`LigandAdmissibilityError`) | Dedicated covalent docking / MD pipelines |
| **Membranes & nucleic-acid receptors** | **Out of Scope** | Refuses membrane pressure coupling (`ExecutionPolicyError`) and unsupported residues (`UnsupportedResidueError`) | CHARMM-GUI Membrane Builder, AMBER nucleic FFs |
| **Binding free energy (FEP / TI / MM-PBSA)** | **Out of Scope** | Produces reproducible MD trajectories and contact persistence only | OpenFE, `pmx`, `gmx_MMPBSA` |
| **Virtual-screening enrichment superiority** | **Not Claimed** | Transparent, constraint-driven triage (`final_ranking.csv`); untuned interaction blending showed no Bonferroni-significant gain over standalone docking/ECFP4 across 20 DEKOIS 2.0 targets | Use for auditable active-site constraints, not black-box AUC tuning |

:::caution[Watch ChimeraX Dock Prep defaults]
ChimeraX/Chimera Dock Prep deletes metal ions (`delIons: true`) and collapses alternate locations (`delAltLocs: true`) by default. Dock2MD cannot restore a stripped metal ion—inspect your prepared receptor before running `dock2md`.
:::

## 2. Platform Support (`v0.5.1`)

| Platform | Status | Verified Capabilities | Known Boundary |
|---|---|---|---|
| **Linux (`x86_64`) & WSL2 Ubuntu 24.04** | **Primary** | Full stack via `environment.yml`: docking, reconstruction, PLIP 3.0.0, ranking, dataset export, ACPYPE/GAFF2, CGenFF/CHARMM36, OpenFF, GROMACS & OpenMM MD, CUDA GPU | Primary benchmark, validation, and release platform |
| **macOS Apple Silicon (`arm64`)** | **Experimental (`v0.5.1`)** | Full stack via `environment.yml` + separate `dock2md-docking` (`vina`, `smina`) and `dock2md-gromacs` (`gromacs`) envs: docking, reconstruction, PLIP, PyMOL, ACPYPE/GAFF2, CPU GROMACS MD (`--device cpu`), and OpenMM `8.5.2` MD | No CUDA, no `gnina`; Intel Macs (`osx-64`), AutoDock4, and rDock unverified |
| **Native Windows (`win-64`)** | **Experimental (`v0.5.1`)** | Docking (Vina/Smina), reconstruction, PLIP 3.0.0, ranking, filtering, ChEMBL, ADMET-AI, PyMOL figures, MDAnalysis, and OpenMM `8.5.2` apo MD + resume (`environment-windows.yml`) | No `win-64` AmberTools build; use WSL2 Ubuntu 24.04 for ACPYPE/GAFF2, GROMACS MD, OpenMM complex prep, and `gnina`/`autodock4`/`rdock` |

## 3. Experimental Features & Automatic Logged Choices

| Feature / Behavior | Current Boundary |
|---|---|
| **MD Protocol v2** (`protocol.version: v2`) | Experimental, opt-in only. Evaluation across five systems did not meet the adoption threshold (1/5 supported v2, 1/5 worse, 3/5 inconclusive); frozen **Protocol v1** remains the validated default. |
| **OpenMM MD backend** (`--engine openmm`) | Experimental; checked for consistency (not equivalence) against GROMACS across two systems (`n = 5`). |
| **Pharmacophore export** (`export-dataset --pharmacophore`) | Experimental (`dataset.pharmacophore: false` default); a proposed hydrophobic-centre correction failed its acceptance criteria and was not shipped. |
| **Remote SSH & Slurm dispatch** (`--execution`) | Verified for local `--detach` and single-node Linux Slurm VM; not yet verified on multi-node or GPU production clusters. |
| **Open Babel `3.2.1` (Colab / Python 3.13)** | `environment.yml` pins `openbabel=3.1.1`. Audits found `3.2.1` diverges on `67/512` coordinate-only PDBs (`0/115` with `CONECT` records) and `2/9` MD trajectory systems; `dock2md doctor` flags `3.2.1` as `[DIFFERS]`. |

Where Dock2MD makes an automatic decision instead of refusing, it records the choice explicitly:

- **Version-probe fallback:** `run_manifest.json` records `"unknown"` in `dependency_versions` when an invoked tool cannot be probed; `PROVENANCE.md` and `CITATION.txt` suppress `"unknown"` and `"none"` sentinels so prose never prints `"(vunknown)"`.
- **Alternate-location residues (`altloc`):** Docking receptor prep picks conformer `A` (logged with occupancies in `run_manifest.json`). MD receptor prep reduces protein `ATOM` altlocs using `gmx pdb2gmx`'s exact rule—blank if present, else `A`, else first listed (ignoring occupancy)—so GROMACS and OpenMM see identical structures.
- **Weights & reliability flags:** Disabling a ranking metric redistributes its weight across active metrics (`Ranking:` log line). Out-of-domain docking alerts are logged in `docking_reliability_flags`, never hard-refused.

<details>
<summary>Disclosed structural edge cases (macrocycles, CHARMM ions, heteroatoms)</summary>

- **Macrocycles:** Meeko's default may open macrocycle rings. `run` and `dock` warn once per ligand and flag poses with a bond `> 2.5 Å` as `broken_bond_pose` (not refused); `validate-docking` with `-l` refuses them.
- **CHARMM ions:** Nine three-letter CHARMM metal names (`SOD`, `POT`, `CAL`, `CES`, `LIT`, `RUB`, `BAR`, `ZN2`, `CD2`) are detected even without an element column and gated under `metal_site.policy` (rename `SOD`/`POT` to `NA`/`K`, remove, or acknowledge). Four-character names (`CU1P`, `FE2P`) are logged and stripped; `ATOM`-record CHARMM-GUI ions lie outside the `HETATM` scanner.
- **Heteroatoms:** Complex-mode MD strips and logs non-water heteroatoms by default (`heteroatoms.policy: strip`); set `heteroatoms.policy: refuse` to halt (`UnsupportedHeteroatomError`).

</details>

<details>
<summary>Licensing & redistribution boundary (MIT core vs. conda-only GPL-2.0)</summary>

- **MIT core, conda-only GPL-2.0:** Dock2MD's source is MIT-licensed. PLIP `3.0.0` and Open Babel `3.1.1` are **GPL-2.0-only** and installed separately via conda-forge (never in pip extras or Dock2MD archives).
- **No bundled GPL images:** Redistribute source and environment YAMLs—never Docker/VM images or `conda-pack` archives bundling Dock2MD with PLIP or Open Babel unless satisfying GPL-2.0 terms.
- **Data licences:** ChEMBL records are **CC BY-SA 3.0** (credit ChEMBL); wwPDB/RCSB structures and CCD files are **CC0 1.0**.

</details>

## Next Steps

- Set up your verified environment in [Installation](/getting-started/installation/).
- Compare Dock2MD against Open Babel, Meeko, PoseBusters, StreaMD, and AMIA in [Tool Comparison & FAQ](/reference/comparison-and-faq/).
