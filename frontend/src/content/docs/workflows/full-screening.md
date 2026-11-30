---
title: Full Screening & ML Dataset Export
description: Orchestrate Stages 1–4 end-to-end with dock2md chembl, dock, validate-docking, run, and export-dataset.
---

When starting from scratch for a target, Dock2MD chains compound acquisition, library triage, docking, crystallographic redocking validation, PLIP profiling, and ML dataset construction under version-controlled YAML files.

## Stage 1: ChEMBL Acquisition & Library Filtering

```bash
# Fetch and curate ChEMBL bioactivities with explicit inactivity relation contracts
dock2md chembl --config chembl.yaml

# Filter a ligand library by physicochemical descriptors / structural alerts
dock2md filter --config filtering.yaml
```

## Stage 2: Redocking Validation & Docking

Always verify your box and docking protocol against the co-crystallized ligand before screening a library:

```bash
# Compute docking box automatically from co-crystallized ligand
dock2md box -c target_complex.pdb

# Redock co-crystallized ligand and compute symmetry-corrected RMSD (spyrmsd)
dock2md validate-docking \
  -c target_complex.pdb \
  -l native_ligand.sdf \
  --engine vina

# Run full Stage 1–4 screening workflow
dock2md validate-config workflow_standard.yaml
dock2md run --config workflow_standard.yaml
```

## Stage 4b: Model-Ready ML Dataset Export (`export-dataset`)

Turn any completed `interactions.csv` (and optional MD trajectory occupancy runs via `--md-runs`) into deterministic, SHA-256-verified ML bundles (labels, ligand ECFP/descriptor matrices, interaction feature matrices, 3D pharmacophore point clouds, and a dataset card):

```bash
dock2md export-dataset --config model_dataset.yaml
```

Across 21 DEKOIS 2.0 targets (`157` runs, `513.93 s`), `export-dataset` produced `105/105` verified bundles (`23,284,872/23,284,872` exact matrix cells, `42/42` repeat SHA-256 checks). Note: on 5×5 Murcko-scaffold CV over ChEMBL targets, interaction features yielded null uplift over standalone ECFP4 — Dock2MD reports this candidly rather than claiming QSAR superiority.
