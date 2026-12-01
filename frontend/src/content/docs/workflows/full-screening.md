---
title: Full Screening & ML Dataset Export
description: End-to-end Stages 1–4 — ChEMBL retrieval, library triage, redocking validation, docking + PLIP screening, and model-ready dataset export.
---

Use this workflow to run a target campaign from scratch across Stages 1–4. Every stage writes standard files consumed by the next, so you can run the full chain or enter at any stage.

## Stage Overview

| Stage | Command(s) | Required Inputs | External Requirement |
|---|---|---|---|
| **1a. Acquire** | `chembl resolve-target`, `chembl retrieve` | `chembl.yaml` (target ID, activity types, cutoffs) | Network access to ChEMBL API |
| **1b. Triage** | `dock2md filter` | Ligand library (`.sdf`/`.mol2`/`.smi`/`.csv`/`.tsv`/`.xlsx`/dir) + `filtering.yaml` | Optional `dock2md[admet]` for ADMET-AI |
| **2–4a. Validate & Screen** | `box`, `validate-docking`, `dock`, `run` | Prepared receptor PDB + bound complex + ligand library | Docking binary (`vina`, `smina`, `gnina`, `autodock4`, or `rdock`) |
| **4b. ML Export** | `dock2md export-dataset` | `model_dataset.yaml`, or `interactions.csv` + optional labels / MD runs | Core Dock2MD only |

---

## Step 1: Acquire Actives & Inactives (`chembl`) and Triage (`filter`)

```bash title="Resolve exact ChEMBL target ID from UniProt and retrieve curated sets"
dock2md chembl resolve-target --uniprot P22303
dock2md chembl retrieve chembl.yaml -o chembl_out/
```

```bash title="Generate starter filtering.yaml (all filters ship off) and triage library"
dock2md filter --write-example-config filtering.yaml
dock2md filter \
  --ligands chembl_out/CHEMBL220_chembl.sdf \
  --filter-config filtering.yaml \
  -o ligands_filtered.sdf \
  --summary filter_summary.csv
```

## Step 2: Inspect the Search Box & Validate Redocking

```bash title="Compute autobox from a co-crystal ligand and validate redocking (semi-automatic mode)"
dock2md box --complex target_complex.pdb --padding 4.0 --format plain
dock2md validate-docking \
  --complex target_complex.pdb \
  --reference-ligand native_ligand.sdf \
  --engine vina --seed 42 \
  -o redock_validation/
```

Validation status is judged strictly on the **top-scored pose's** symmetry-corrected RMSD (`spyrmsd`); the lowest RMSD across all poses is reported separately as informational.

## Step 3: Screen (`run`) or Dock Only (`dock`)

```bash title="Scaffold project, validate workflow.yaml, and execute Stages 1–4"
dock2md init screen_project --template standard
cd screen_project
dock2md validate-config --kind workflow workflow.yaml
dock2md run --config workflow.yaml
```

For docking without PLIP, run `dock2md dock --config workflow.yaml -o dock_out/` (writes `poses/` and 3D references in `ligands/`). Both `dock` and `run` accept `--resume [auto|always|never]` and `--strict`.

## Step 4: Export a Model-Ready ML Bundle (`export-dataset`)

```bash title="Option A — end-to-end YAML (dock -> optional MD -> export)"
dock2md export-dataset --write-template model_dataset.yaml
dock2md export-dataset --config model_dataset.yaml
```

```bash title="Option B — export from a finished interactions.csv + activity labels"
dock2md export-dataset \
  -i output/interactions.csv \
  --actives chembl_out/CHEMBL220_chembl_metadata.csv \
  --inactives chembl_out/CHEMBL220_chembl_inactives_metadata.csv \
  --label-id-column molecule_chembl_id \
  -o output/model_dataset/
```

```text title="Key deliverables"
chembl_out/            -> *_chembl.sdf, *_chembl_metadata.csv, *_inactives*, *_discordant.csv, *_provenance.json
redock_validation/     -> docking_results.sdf, complex_all_poses.pdb, validation_report.{txt,json} (+ PNG if PyMOL installed)
output/model_dataset/  -> compounds.csv, features_binary.csv, features_quality.csv, feature_schema.csv,
                          pharmacophore_points.csv, dataset_manifest.json, DATASET_CARD.md
```

:::note[Honest ML expectation]
`export-dataset` builds deterministic, leak-audited interaction matrices (with Bemis–Murcko scaffolds and optional `--md-runs` MD occupancy joins). Across Dock2MD's three-target ChEMBL Murcko-scaffold CV benchmarks, interaction features showed null uplift over standalone ECFP4 (`p > 0.48`) — see [Benchmarks & Citation](/reference/benchmarks/).
:::

---

## Key Configuration Knobs

| Scope | Key / Flag | Behavior |
|---|---|---|
| **`chembl.yaml`** | `inactivity:` + `discordant:` | Retrieve measured inactives; handle conflicting labels via `exclude_from_inactives` or `exclude_from_both` |
| **`chembl.yaml`** | `output.format: [csv]` | Fast-path skipping 3D SDF embedding when only metadata/labels are needed |
| **Stereo hygiene** | `undefined_stereo: warn\|refuse` *(YAML or `--undefined-stereo`)* | Warn & flag (default) or refuse 2D/SMILES inputs with unspecified stereocentres or `E/Z` bonds before 3D embedding |
| **`workflow.yaml`** | `docking.seed`, `flexible_docking` | Reproducible seeds (`vina`/`smina`/`gnina`); flexible side-chain prep (`vina`/`smina`/`gnina` only) |
| **Artifact retention** | `output.keep_*`, `output.retention_layout: sharded` | Keep poses/complexes/inputs; `sharded` buckets files by 1,000 for `>10k` libraries |
| **Built-in warnings** | Automatic at load / prep | Warns on flexible macrocycle rings during prep and on wrong-sign `score_gate.threshold` values (e.g. negative cutoff on GNINA `cnnscore`) |
| **`export-dataset`** | `--label-id-column`, `--feature-schema-input`, `--md-runs` | Map non-ChEMBL label CSVs, freeze columns to a training schema, or join MD occupancy (sets `below_guidance: true` if `< 10 ns` or `< 3` replicas) |

<details>
<summary>Advanced options: filtering.yaml catalog, validate-docking modes, SSH/Slurm dispatch &amp; model_dataset.yaml</summary>

- **`filtering.yaml` (all sections ship `enabled: false`):** 12 RDKit physicochemical descriptors (`molecular_weight`, `tpsa`, `logp`, `rotatable_bonds`, `hbd`, `hba`, `heavy_atom_count`, `formal_charge`, `fraction_csp3`, `ring_count`, `aromatic_ring_count`, `stereocenter_count`), `druglikeness.qed`, 4 structural-alert catalogs (`pains`, `brenk`, `nih`, `zinc`), and 11 optional ADMET-AI endpoints (`toxicity`: `herg`, `ames`, `dili`; `admet`: `bbb`, `hia`, `pgp_inhibition`, `cyp1a2`, `cyp2c19`, `cyp2c9`, `cyp2d6`, `cyp3a4`).
- **`validate-docking` 3 input modes:**
  1. *Automatic:* `--complex complex.pdb` (auto-extracts receptor; Open Babel perceives ligand chemistry).
  2. *Semi-Automatic:* `--complex complex.pdb --reference-ligand ref.sdf` (authoritative reference chemistry).
  3. *Expert:* `--receptor rec.pdb --crystal-ligand crys.sdf --dock-ligand lig.sdf`.
  Optional: `--default-altloc A` (conformer tie-break for Vina-family engines) and `--allow-unaligned-reference` (test fixtures only).
- **Decoupled remote dispatch (`run`):** Keep `workflow.yaml` unchanged (all paths relative inside its folder) and attach an execution profile:
  ```bash title="Preview or detach a remote SSH / Slurm screening run"
  dock2md run --config workflow.yaml --execution execution_hpc_slurm.yaml --execution-dry-run
  dock2md run --config workflow.yaml --execution execution_remote_ssh.yaml --detach
  ```
- **`model_dataset.yaml` & experimental `--pharmacophore`:** Supports 3 docking sources (`basic_settings`, `workflow_template`, `finished_run`) and optional `md_simulation` (`simulate` or `finished_runs`). Enabling `pharmacophore: true` (or `--pharmacophore`) writes a Pharmit `pharmacophore.json` query; this remains **experimental** because Pharmit can miss single-atom hydrophobic or non-aromatic ring features (a proposed centering adjustment failed frozen specificity criteria and was not shipped — verify features in Pharmit before screening).

</details>

## What Refuses Loudly

| Refusal / Error | Cause | Fix |
|---|---|---|
| `ChemblConfigError` (`pchembl.minimum` + `<`/`<=`) | ChEMBL's server-side pChEMBL filter silently drops inequality records | Allow only `relation.allowed: ["="]` or omit `pchembl.minimum` |
| `ChemblConfigError` (`CHEMBL***` or target mismatch) | Unedited placeholder or mismatched `organism`/`target_type` | Run `dock2md chembl resolve-target --uniprot ...` and match metadata |
| `LigandPreparationError` (`salt_rejection`) | Multi-fragment salt rejected by default | Desalt upstream or set `allow_salts: true` |
| `WorkflowConfigError` (missing box) | Docking enabled without `box.center` or `autobox_*` | Set `docking.box` (from `dock2md box`) or an `autobox_*` mode |
| `ModelDatasetError` (coordinates mismatch) | `interactions.coordinates.csv` does not align row-for-row with `interactions.csv` | Export from one uninterrupted run |

## Next Steps

- Simulate your top-ranked complexes in [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
- Inspect every template key in [YAML Templates Reference](/reference/yaml-templates/).
