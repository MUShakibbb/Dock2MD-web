---
title: Full Screening & ML Dataset Export
description: How-to guide for end-to-end Stages 1–4 — ChEMBL retrieval, library filtering, redocking validation, docking+PLIP screening, and model-ready dataset export.
---

Use this workflow when starting a target campaign from scratch. Every stage reads standard files written by the previous stage, so you can run the whole chain or enter at any stage.

## Prerequisites & Inputs

| Stage | Command | Required Inputs | External Dependency |
|---|---|---|---|
| **1a. Acquire** | `dock2md chembl retrieve` | `chembl.yaml` (target ID, activity types, potency cutoff) | Internet access to ChEMBL API |
| **1b. Triage** | `dock2md filter` | Ligand library (`.sdf`/`.mol2`/`.smi`/`.csv`/`.xlsx`/folder) + `filtering.yaml` | Optional `admet-ai` only if ADMET filter enabled |
| **2. Validate & Dock** | `box`, `validate-docking`, `dock`, `run` | Prepared receptor PDB + bound complex (for box/redocking) + ligand library | Docking binary on `PATH` (`vina`, `smina`, `gnina`, `autodock4`, or `rdock`) |
| **4b. ML Export** | `dock2md export-dataset` | `model_dataset.yaml` (or finished `interactions.csv` + optional labels / MD runs) | None beyond Dock2MD core |

---

## Step 1: Acquire Actives From ChEMBL & Filter Library

```bash title="Optional: find the exact ChEMBL target ID for a UniProt accession"
dock2md chembl resolve-target --uniprot P22303
```

```bash title="1a. Retrieve curated actives (+ optional inactives) from chembl.yaml"
dock2md chembl retrieve chembl.yaml -o chembl_out/
```

```bash title="1b. Generate a starter filtering.yaml and triage the library"
dock2md filter --write-example-config filtering.yaml
dock2md filter \
  --ligands chembl_out/CHEMBL220_chembl.sdf \
  --filter-config filtering.yaml \
  -o ligands_filtered.sdf \
  --summary filter_summary.csv
```

## Step 2: Compute the Box & Validate Your Protocol by Redocking

Before screening a library, verify that your docking engine recovers the co-crystallized pose using symmetry-corrected RMSD (`spyrmsd`):

```bash title="Inspect the autobox implied by the co-crystallized ligand"
dock2md box --complex target_complex.pdb --padding 4.0 --format plain
```

```bash title="Redock the crystallographic ligand (semi-automatic mode: receptor auto-extracted, chemistry from -l)"
dock2md validate-docking \
  --complex target_complex.pdb \
  --reference-ligand native_ligand.sdf \
  --engine vina \
  --seed 42 \
  -o redock_validation/
```

Validation status is judged strictly on the **top-scored pose's RMSD** (lowest RMSD across all poses is reported separately as informational only).

## Step 3: Run Full Screening (`run`) or Docking Only (`dock`)

```bash title="Scaffold a project, validate workflow.yaml, and run Stages 1–4"
dock2md init screen_project --template standard
cd screen_project
# place receptor/ and ligands/, edit workflow.yaml box and output paths
dock2md validate-config --kind workflow workflow.yaml
dock2md run --config workflow.yaml
```

Need to run docking alone first and analyse later? Run `dock2md dock --config workflow.yaml -o dock_out/` — it writes `dock_out/poses/` and `dock_out/ligands/` and stops before PLIP. Both `dock` and `run` support `--resume [auto|always|never]` and `--strict`.

## Step 4: Export a Model-Ready ML Dataset Bundle (`export-dataset`)

Generate a template or export directly from a completed `interactions.csv` (optionally joining ChEMBL labels and MD occupancy):

```bash title="Option A — end-to-end YAML (dock -> optional MD -> export)"
dock2md export-dataset --write-template model_dataset.yaml
dock2md export-dataset --config model_dataset.yaml
```

```bash title="Option B — export directly from a finished interactions.csv"
dock2md export-dataset \
  -i output/interactions.csv \
  --actives chembl_out/CHEMBL220_chembl_metadata.csv \
  --inactives chembl_out/CHEMBL220_chembl_inactives_metadata.csv \
  -o output/model_dataset/
```

---

## Outputs

```text title="Key deliverables across Stages 1–4"
chembl_out/
├── CHEMBL220_chembl.sdf                 # 3D prepared active compounds
├── CHEMBL220_chembl_metadata.csv        # per-activity evidence rows (never silently averaged)
└── CHEMBL220_chembl_provenance.json     # query, ChEMBL release, funnel counts, SHA-256 digests

redock_validation/
├── docking_results.sdf                  # reconstructed redocked poses
├── complex_all_poses.pdb
├── validation_report.txt                # top-scored & best-RMSD summary
└── validation_report.json               # (+ overlay PNG when PyMOL is installed; --no-figure to skip)

output/model_dataset/
├── compounds.csv                        # status, docking scores, activity labels, in_feature_matrix flag
├── features_binary.csv                  # 0/1 residue-interaction matrix
├── features_quality.csv                 # geometry-graded [0, 1] interaction matrix
├── feature_schema.csv                   # frozen column vocabulary for --feature-schema-input reuse
├── pharmacophore_points.csv             # typed 3D contact points (when interactions.coordinates.csv exists)
├── dataset_manifest.json                # input SHA-256 checksums and row/column counts
└── DATASET_CARD.md                      # column schema and honest stopping-point limits
```

:::note[Honest ML expectation]
`export-dataset` builds deterministic, leak-audited interaction matrices (with optional `--md-runs` MD occupancy join and experimental `--pharmacophore` Pharmit export). In Dock2MD's ChEMBL Murcko-scaffold CV benchmarks, interaction features showed null uplift over standalone ECFP4 — see [Benchmarks & Citation](/reference/benchmarks/) before designing downstream QSAR claims.
:::

## Common Tuning Knobs

| Command / Key | Default | Effect |
|---|---|---|
| `docking.seed` (in `workflow.yaml`) | Unset | Reproducible poses for `vina`/`smina`/`gnina` (not available for `autodock4`/`rdock`) |
| `run --strict` / `dock --strict` | Off | Exit `1` if any compound failed (default exits `0` unless every compound failed) |
| `run --resume` | `auto` | Continue an interrupted run from its checkpoint (`auto`, `always`, `never`) |
| `export-dataset --feature-schema-input` | Observed | Freeze feature columns to match a training set's `feature_schema.csv` |
| `export-dataset --md-runs PATH` | None | Join MD contact occupancy from a mapping CSV or `md batch` folder (`md_occupancy.csv`, `features_md_occupancy.csv`) |

---

## What Refuses Loudly & How to Fix It

| Refusal / Error | Cause | Fix |
|---|---|---|
| `ChemblConfigError` on `pchembl.minimum` with `<`/`<=` | ChEMBL's server-side `pChEMBL` prefilter silently drops inequality records | Either allow only `relation.allowed: ["="]` or omit `pchembl.minimum` |
| `ChemblConfigError` on `CHEMBL***` or target mismatch | Placeholder left unedited, or ChEMBL target organism/type disagrees with YAML | Run `dock2md chembl resolve-target --uniprot ...` and match `organism`/`target_type` |
| `LigandPreparationError` (`salt_rejection`) | Multi-fragment salt input rejected by default (`no-silent-correction`) | Desalt explicitly upstream or opt in via config |
| `WorkflowConfigError` (missing box) | `workflow.yaml` enabled docking with no `docking.box` or `autobox_*` | Add `docking.box.center`/`size` (from `dock2md box`) or enable `autobox_receptor` / `autobox_ligand` |
| `ModelDatasetError` on coordinates mismatch | `interactions.coordinates.csv` does not align row-for-row with `interactions.csv` | Regenerate interactions from one uninterrupted run rather than mixing files |

## Next Steps

- Take your top-ranked complexes into GROMACS MD with [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
- Inspect all 13 YAML templates in [YAML Templates Reference](/reference/yaml-templates/).
