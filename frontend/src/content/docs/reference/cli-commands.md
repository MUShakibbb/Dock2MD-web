---
title: CLI Commands Reference (23 Commands)
description: Scannable index of all 23 top-level Dock2MD CLI subcommands and nested actions verified against src/dock2md/cli/.
---

Run `dock2md <command> --help` for complete defaults, or `dock2md --version` for the installed build. Always invoke via `dock2md` or `python -m dock2md` to preserve exit codes.

## Acquire & Filter (Stage 1)

Fetch bioactivity sets from ChEMBL or triage local ligand libraries before receptor setup.

| Command | Sub-Actions / Key Flags | Purpose |
|---|---|---|
| `dock2md chembl` | `retrieve <chembl.yaml> [-o DIR]` · `resolve-target --uniprot ID` | Curate ChEMBL actives/inactives into 3D SDF, metadata CSV, and provenance JSON |
| `dock2md filter` | `--ligands`, `--filter-config`, `-o`, `--summary`, `--write-example-config` | Triage a ligand library by descriptors, structural alerts, and optional ADMET |

---

## Site Prep, Dock & Box (Stage 2)

Inspect co-crystallized sites, expand biological assemblies, run docking, or validate redocking accuracy.

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md detect-ligand` | `<complex.pdb>`, `--ligand-resname` | Identify a complex's bound ligand (excluding waters, metals, BioLiP additives) |
| `dock2md expand-assembly` | `-r`, `-o`, `--keep-chains`, `--assembly-id` | Expand `REMARK 350 BIOMT` biological assembly with unique chain IDs |
| `dock2md box` | `--complex`, `--padding`, `--ligand-resname`, `--format plain\|vina\|json` | Compute docking box center and size from a bound crystal ligand |
| `dock2md dock` | `--config`, `--filter-config`, `-o`, `--workers`, `--resume`, `--strict` | Prepare ligands and run `vina`, `smina`, `gnina`, `autodock4`, or `rdock` |
| `dock2md validate-docking` | `--complex` *(or `--receptor` + `--crystal-ligand`)*, `--reference-ligand`, `--engine`, `--seed`, `-o`, `--no-figure` | Redock a co-crystallized ligand and judge top pose by symmetry-corrected RMSD (`spyrmsd`) |

<details>
<summary>Additional Stage 2 flags (<code>dock</code>, <code>validate-docking</code>)</summary>

| Command | Additional Verified Flags |
|---|---|
| `dock` | `--score-threshold` / `--score-cutoff`, `--undefined-stereo warn\|refuse`, `--engine`, `--gnina-score`, `--poses-per-compound`, `--n-conformers`, `--embedding-seed`, `--allow-salts`, `--optimize-existing-3d`, `--include-hetatm`, `--no-validate`, `--overwrite`, `--overwrite-manifest`; target/box CLI overrides (`-r`, `--ligands`, `--box-center`/`--box-size`, `--autobox-ligand`, `--autobox-receptor`, `--autobox-receptor-ligand`, `--autobox-residues`, `--box-padding`, `--smiles-column`, `--id-column`, `--sheet`) |
| `validate-docking` | `--dock-ligand`, `--ligand-resname`, `--cpu` / `--threads`, `--exhaustiveness`, `--num-modes`, `--default-altloc`, `--keep-pose-complexes`, `--figure`, `--allow-unaligned-reference`, `--overwrite` |

</details>

---

## Reconstruct & Build (Stage 3)

Transfer pose heavy-atom coordinates onto authoritative reference chemistry (`-l`) under realised-geometry stereochemical and explicit-H gates.

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md reconstruct-ligand` | `-d` *(or `-c`)*, `-l`, `--pose`, `--engine`, `-o` | Restore reference chemistry + explicit H onto a pose or complex and write ligand alone — [Try live](/playground/reconstruct/) |
| `dock2md prepare-complex` | `-c`, `-l`, `-o`, `--write-ligand`, `--ligand-resname` | Restore reference ligand chemistry onto an existing complex PDB (overwrites `-o`) |
| `dock2md build` | `-r`, `-d`, `-l`, `--mode md\|auto\|visualization`, `--pose`, `--engine`, `-o` | Merge one receptor and one compound's pose(s) into verified complex PDB(s) — [Try live](/playground/complex/) |
| `dock2md batch` | `-r`, `-d`, `-l` *(or `--project-dir`)*, `--mode`, `--pose`, `--engine`, `-o` | Reconstruct a directory of docking outputs (including read-only Glide/GOLD inputs) |
| `dock2md compare` | `<reference.pdb> <target.pdb>` | Compute heavy-atom ligand RMSD between two complex PDBs (not symmetry-corrected) |

---

## Analyse, Rank & Export (Stage 4)

Profile contacts with pinned PLIP `3.0.0`, apply active-site constraints, re-rank without re-docking, or export ML datasets.

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md interactions` | `--config` *(or `-r`/`-d`/`--complex-dir`, `-o`)*, `--overwrite` | Stream PLIP `3.0.0` contacts, 3D coordinates, and ranking — [Try live](/playground/existing-docking/) |
| `dock2md rank` | `--interactions`, `--config`, `--receptor`, `-o`, `--pose-level-ranking-csv` | Re-rank an existing `interactions.csv` under new strategies/constraints without re-running PLIP |
| `dock2md fingerprint` | `-i`, `-s`, `-o`, `--matrix`, `--comparison`, `--pairwise`, `--screening`, `--summary-bundle` | Build sparse/dense interaction fingerprints, retention tables, and frozen feature schemas |
| `dock2md profile-template` | `-c` *(or `-r` + `-d` + `-l`)*, `-o` | Generate a starter curated `interaction_profile.csv` from a complex's PLIP contacts |
| `dock2md screen` | `-r`, `-d`, `--ligand-dir`, `--reference-id`, `--reference-pose`, `-o` | Run `interactions` + `fingerprint` + reference-retention screening on existing docking outputs |
| `dock2md export-dataset` | `--config` *(or `-i`, `-o`, `--actives`, `--inactives`, `--md-runs`, `--write-template`)* | Export deterministic ML dataset bundles (`compounds.csv`, matrices, 3D points, dataset card) |
| `dock2md run` | `--config`, `--filter-config`, `--execution`, `--workers`, `--resume`, `--strict` | Orchestrate Stages 1–4 end-to-end from a single declarative `workflow.yaml` |

<details>
<summary>Additional Stage 4 flags (<code>fingerprint</code>, <code>export-dataset</code>, <code>run</code>)</summary>

| Command | Additional Verified Flags |
|---|---|
| `fingerprint` | `--reference-id`, `--reference-pose`, `--retention-detail`, `--feature-schema-input`, `--feature-schema-output`, `--run-manifest`, `--interaction-types`, `--exclude-interaction-types`, `--residues`, `--exclude-residues`, `--require-features`, `--require-mode all\|any`, `--overwrite` |
| `export-dataset` | `--label-id-column`, `--feature-schema-input`, `--pharmacophore`, `--pharmacophore-min-support`, `--pharmacophore-max-enabled`, `--overwrite` |
| `run` | `--score-threshold` / `--score-cutoff`, `--undefined-stereo warn\|refuse`, `--execution-dry-run`, `--detach`, retention toggles (`--keep-complexes`, `--keep-raw-docking-output`, `--keep-ligand-structures`, `--keep-prepared-inputs`, each paired with `--no-keep-*`), plus all target/box/engine flags shared with `dock` |

</details>

---

## Molecular Dynamics (Stage 5)

Parameterize ligands, enforce pre-MD receptor gates, run crash-safe GROMACS (or experimental OpenMM) trajectories, and plot comparison series.

| Command | Sub-Actions & Key Flags | Purpose |
|---|---|---|
| `dock2md md` | `init [DIR] [--template standard\|apo\|charmm] [--overwrite]` | Copy a runnable MD YAML template into a directory |
| | `prepare [md.yaml] [--workspace DIR] [--engine gromacs\|openmm]` | Parameterize ligand, enforce pre-MD gates, solvate/neutralize, write `prepared.json`, then stop |
| | `run [md.yaml] [--resume] [--threads N \| --nt N] [--device auto\|cpu\|gpu] [--engine gromacs\|openmm]` | Execute EM/NVT/NPT/production + trajectory analysis + provenance |
| | `progress <workspace> [--v2] [--pid N]` | Read-only live GROMACS stage progress and ETA from `<workspace>/sim/` |
| | `batch <md_batch.yaml> [--workspace-root DIR] [--resume] [--on-failure stop\|continue] [--device auto\|cpu\|gpu]` | Run multiple ligands, parameter sweeps, or independent MD setups sequentially |
| | `plot [FILES...] [--series FILE=LABEL] [--config FILE] [--metric M] [--label NAME] -o DIR [--figure tiff,svg]` | Generate publication comparison figures from Dock2MD analysis CSVs |

<details>
<summary>Quick MD CLI, dispatch &amp; plot flags (<code>md prepare</code>, <code>md run</code>, <code>md plot</code>)</summary>

| Sub-Action | Additional Verified Flags |
|---|---|
| `md run` / `md prepare` *(Quick MD, no YAML)* | `--complex`, `--ligand`, `--forcefield charmm36\|gaff2\|openff`, `--str`, `--mol2`, `--ff-dir`, `--offxml`, `--identifier`, `--ligand-resname`, `--gmx-bin` *(plus `--time` and `--temperature` on `md run` only; cannot be combined with a positional YAML)* |
| `md run` *(Dispatch)* | `--execution`, `--execution-dry-run`, `--detach` |
| `md plot` *(`--metric` choices)* | `rmsd`, `ligand_rmsd`, `rmsf`, `radius_of_gyration`, `sasa` *(auto-detected from standard Dock2MD filenames; required for custom names)* |

</details>

---

## Validation & Diagnostics (Project)

Scaffold workspaces, verify external binaries, and fail loud on configuration errors before compute starts.

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md init` | `[DIR]`, `--template minimal\|standard`, `--overwrite` | Scaffold `workflow.yaml`, `receptor/`, `ligands/`, `output/`, and `README.md` |
| `dock2md doctor` | `--profile all\|docking\|md-gromacs\|md-openmm`, `--verbose` | Read-only audit of Python packages, Open Babel shadowing, and external binaries |
| `dock2md validate-config` | `<config.yaml>`, `--kind auto\|workflow\|md\|md-batch\|interactions`, `--quiet` | Fail-loud upfront config & reference-pose preflight before compute starts |

Under `--kind auto`, `validate-config` also detects and validates `model_dataset.yaml` (`model-dataset`). `chembl.yaml`, `filtering.yaml`, and `execution_*.yaml` have no `validate-config` kind and are checked directly at load time by `chembl retrieve`, `filter`/`run`/`dock`, and `--execution`.

## Next Steps

- Inspect all 13 declarative YAML templates in [YAML Templates Reference](/reference/yaml-templates/).
- See worked recipes for every stage in the [Workflow Guides](/workflows/ligand-reconstruction/).
