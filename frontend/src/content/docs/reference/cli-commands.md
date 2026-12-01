---
title: CLI Commands Reference (23 Commands)
description: Scannable index of all 23 top-level Dock2MD CLI subcommands and nested actions verified against src/dock2md/cli/.
---

Run `dock2md <command> --help` for full flags and defaults, or `dock2md --version` for the installed version. Always invoke via `dock2md` or `python -m dock2md` to preserve exit codes.

## Acquire & Filter (Stage 1)

| Command | Sub-Actions / Key Flags | Purpose |
|---|---|---|
| `dock2md chembl` | `retrieve <chembl.yaml> [-o DIR]` · `resolve-target --uniprot ID` | Fetch and curate ChEMBL actives/inactives into 3D SDF + metadata CSV + provenance JSON |
| `dock2md filter` | `--ligands`, `--filter-config`, `-o`, `--summary`, `--write-example-config` | Triage a ligand library by descriptors, structural alerts, and optional ADMET (no receptor needed) |

## Site Prep, Dock & Box (Stage 2)

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md detect-ligand` | `<complex.pdb>`, `--ligand-resname` | Auto-identify a complex's bound ligand (excluding waters, metals, BioLiP additives) |
| `dock2md expand-assembly` | `-r`, `-o`, `--keep-chains`, `--assembly-id` | Expand `REMARK 350 BIOMT` biological assembly with unique chain IDs |
| `dock2md box` | `--complex`, `--padding`, `--ligand-resname`, `--format plain\|vina\|json` | Compute docking box center/size from a bound crystal ligand |
| `dock2md dock` | `--config`, `-o`, `--resume`, `--strict` | Prepare ligands and run `vina`, `smina`, `gnina`, `autodock4`, or `rdock` (writes `poses/` + `ligands/`) |
| `dock2md validate-docking` | `--complex`, `--reference-ligand`, `--engine`, `--seed`, `-o`, `--no-figure` | Redock co-crystallized ligand and judge top-scored pose by symmetry-corrected RMSD (`spyrmsd`) |

## Reconstruct & Build (Stage 3)

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md reconstruct-ligand` | `-d` (or `-c`), `-l`, `--pose`, `--engine`, `-o` | Restore reference chemistry + explicit H onto a pose or complex and write ligand alone — [Try live](/playground/reconstruct/) |
| `dock2md prepare-complex` | `-c`, `-l`, `-o`, `--write-ligand`, `--ligand-resname` | Restore reference ligand chemistry onto an existing complex PDB (always overwrites `-o`) |
| `dock2md build` | `-r`, `-d`, `-l`, `--mode md\|auto\|visualization`, `--pose`, `--engine`, `-o` | Merge one receptor + one compound's pose(s) into verified complex PDB(s) — [Try live](/playground/complex/) |
| `dock2md batch` | `-r`, `-d`, `-l` (or `--project-dir`), `--mode`, `--pose`, `--engine`, `-o` | Reconstruct an entire directory of docking outputs (including Glide containers and GOLD dirs) |
| `dock2md compare` | `<reference.pdb> <target.pdb>` | Compute heavy-atom ligand RMSD between two finished complex PDBs (not symmetry-corrected) |

## Analyse, Rank & Export (Stage 4)

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md interactions` | `--config` (or `-r`/`-d`/`--complex-dir`, `-o`), `--overwrite` | Stream pinned PLIP 3.0.0 contacts, 3D coordinates, and ranking — [Try live](/playground/existing-docking/) |
| `dock2md rank` | `--interactions`, `--config`, `--receptor`, `-o`, `--pose-level-ranking-csv` | Re-rank an existing `interactions.csv` under new strategies/constraints without re-running PLIP |
| `dock2md fingerprint` | `-i`, `-s`, `-o`, `--matrix`, `--comparison`, `--screening`, `--summary-bundle` | Build sparse/dense residue-interaction fingerprints, retention tables, and frozen feature schemas |
| `dock2md profile-template` | `-c` (or `-r` + `-d` + `-l`), `-o` | Generate a starter curated `interaction_profile.csv` from a complex's PLIP contacts |
| `dock2md screen` | `-r`, `-d`, `--ligand-dir`, `--reference-id`, `--reference-pose`, `-o` | Run `interactions` + `fingerprint` + reference-retention screening in one command |
| `dock2md export-dataset` | `--config` (or `-i`, `-o`, `--actives`, `--inactives`, `--md-runs`, `--write-template`) | Export deterministic ML dataset bundles (`compounds.csv`, binary/quality matrices, 3D points, card) |
| `dock2md run` | `--config`, `--filter-config`, `--execution`, `--resume`, `--strict` | Orchestrate Stages 1–4 end-to-end from a single declarative `workflow.yaml` |

## Molecular Dynamics (Stage 5)

| Command | Sub-Actions & Key Flags | Purpose |
|---|---|---|
| `dock2md md` | `init [--template standard\|apo\|charmm]` | Copy a runnable MD YAML template into a directory |
| | `prepare <md.yaml>` (or `--complex`/`--ligand`/`--forcefield`) | Parameterize ligand, enforce pre-MD gates, solvate/neutralize, then stop (`prep/`) |
| | `run <md.yaml> [--resume] [--threads N] [--device auto\|cpu\|gpu] [--engine gromacs\|openmm]` | Execute full MD (EM/NVT/NPT/production) + trajectory analysis + provenance |
| | `progress <workspace> [--v2] [--pid N]` | Read-only live GROMACS stage progress and ETA from `<workspace>/sim/` |
| | `batch <md_batch.yaml> [--resume] [--on-failure stop\|continue]` | Run multiple ligands, sweeps, or independent MD setups sequentially |
| | `plot [FILES...] [--series FILE=LABEL] -o DIR [--figure tiff,svg]` | Generate publication-style comparison figures from existing Dock2MD analysis CSVs |

## Validation & Diagnostics (Project)

| Command | Key Flags | Purpose |
|---|---|---|
| `dock2md init` | `[DIR]`, `--template minimal\|standard`, `--overwrite` | Scaffold `workflow.yaml`, `receptor/`, `ligands/`, `output/`, `README.md` |
| `dock2md doctor` | `--profile all\|docking\|md-gromacs\|md-openmm`, `--verbose` | Read-only environment check for Python packages, Open Babel shadowing, and external binaries |
| `dock2md validate-config` | `<config.yaml>`, `--kind auto\|workflow\|md\|md-batch\|interactions`, `--quiet` | Fail-loud upfront validation before compute starts |

## Next Steps

- Inspect all 13 declarative YAML templates in [YAML Templates Reference](/reference/yaml-templates/).
- See worked recipes for every stage in the [Workflow Guides](/workflows/ligand-reconstruction/).
