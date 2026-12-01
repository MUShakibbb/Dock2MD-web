---
title: YAML Templates Reference (13 YAML + 1 Curated CSV)
description: Precision lookup of every declarative YAML template and CSV contract shipped in src/dock2md/templates/.
---

Every shipped template in `src/dock2md/templates/` keeps optional filters off by default (`enabled: false`) and refuses at load time if an enabled block still contains placeholders (`A:***`, `CHEMBL***`).

## Screening, Acquisition & Analysis Templates

| File (`src/dock2md/templates/`) | Consumed By | Validation | Starter Command / Key Sections |
|---|---|---|---|
| `chembl.yaml` | `dock2md chembl retrieve <file>` | Command load | `target`, `activity`, `quality`, `assay`, `inactivity`, `structure`, `output` |
| `filtering.yaml` | `dock2md filter --filter-config <file>` *(or `run`/`dock`)* | Command load | `dock2md filter --write-example-config filtering.yaml`; `physicochemical`, `druglikeness`, `structural_alerts`, `toxicity`, `admet` |
| `workflow_minimal.yaml` | `dock2md run --config <file>` | `validate-config --kind workflow` *(or `auto`)* | `dock2md init` (default); minimal docking + PLIP |
| `workflow_standard.yaml` | `dock2md run --config <file>` | `validate-config --kind workflow` *(or `auto`)* | `dock2md init --template standard`; full Stages 1–4 + requirements + ranking |
| `workflow_existing_docking.yaml` | `dock2md interactions --config <file>` | `validate-config --kind interactions` *(or `auto`)* | `docking:` / `complexes:` / `interactions_csv:`, `selection:`, requirements, `ranking:` — [Try live](/playground/existing-docking/) |
| `model_dataset.yaml` | `dock2md export-dataset --config <file>` | `validate-config --kind auto` *(as `model-dataset`)* | `dock2md export-dataset --write-template model_dataset.yaml`; `docking:`, `md_simulation:`, `dataset:` |
| `interaction_profile.csv` *(CSV)* | `ranking.metrics.interaction_similarity.reference_compound.profile_csv` | With parent YAML | `dock2md profile-template`; columns `chain,residue,interaction_type,distance,angle,comment` |

---

## Molecular Dynamics & Execution Profiles

| File (`src/dock2md/templates/`) | Consumed By | Validation | Starter Command / Key Sections |
|---|---|---|---|
| `md_standard.yaml` | `dock2md md run <file>` / `md prepare` | `validate-config --kind md` *(or `auto`)* | `dock2md md init` (default); Protocol v1 AMBER/GAFF2 or OpenFF |
| `md_apo.yaml` | `dock2md md run <file>` / `md prepare` | `validate-config --kind md` *(or `auto`)* | `dock2md md init --template apo`; protein-only apo control |
| `md_charmm.yaml` | `dock2md md run <file>` / `md prepare` | `validate-config --kind md` *(or `auto`)* | `dock2md md init --template charmm`; CHARMM36/CGenFF & CHARMM-GUI routes |
| `md_batch.yaml` | `dock2md md batch <file>` | `validate-config --kind md-batch` *(or `auto`)* | `multiple_ligands`, `multiple_simulations`, `parameter_sweep`, or `custom_per_run_settings` |
| `execution_local.yaml` | `--execution <file>` on `run` / `md run` | Command load | `backend: local` (useful with `--detach`) |
| `execution_hpc_slurm.yaml` | `--execution <file>` on `run` / `md run` | Command load | `backend: ssh\|local`, `scheduler: slurm`, `resources:` (preview via `--execution-dry-run`) |
| `execution_remote_ssh.yaml` | `--execution <file>` on `run` / `md run` | Command load | `backend: ssh`, `connection:`, `remote_workdir:` |

*(The package also ships `src/dock2md/templates/README.md`, copied into projects scaffolded by `dock2md init`.)*

---

## Key Schema & Contract Notes

- **`validate-config` vs. command-load validation:** `validate-config --kind` covers `workflow`, `md`, `md-batch`, and `interactions`, while `--kind auto` also validates `model_dataset.yaml` (`model-dataset`). `chembl.yaml`, `filtering.yaml`, and `execution_*.yaml` are validated directly at load time by `chembl retrieve`, `filter`/`run`/`dock`, and `--execution`.
- **`workflow_existing_docking.yaml` `output.keep_complexes`:** Accepts a directory path or `null`/`false` only — boolean `true` is refused (unlike `dock2md run`, where `true` writes a sibling folder).

<details>
<summary>CHARMM36 input modes &amp; optional MD policy / analysis blocks</summary>

| Template / Block | Valid Options & Behaviour |
|---|---|
| `md_charmm.yaml` `input:` *(4 modes)* | `charmm_gui` (full job dir; GROMACS/OpenMM), `complex_cgenff` (complex PDB + `.str`/`.mol2` + reference; GROMACS), `receptor_and_pose_cgenff` (separate receptor + pose + `.str`/`.mol2` + reference; GROMACS), `charmm_gui_split` (separate PDB Reader + Ligand Reader jobs + pose; GROMACS/OpenMM) |
| MD top-level policy blocks *(optional)* | `steric_clash: {policy: refuse\|acknowledge}` (default `refuse`), `metal_site: {policy: refuse\|acknowledge}` (default `refuse`), `heteroatoms: {policy: strip\|refuse}` (default `strip`) |
| MD opt-in analysis blocks *(optional)* | Add `water_site` to `analysis.capabilities` with `analysis.water_site: {reference, site_atoms?, cutoff_nm?}` *(GROMACS only)*; add `reference_interactions` with `analysis.expected_interactions: <yaml>` *(complex mode only)* |

</details>

:::note[Keep hardware flags out of scientific YAML]
Execution device (`--device auto|cpu|gpu`) is strictly CLI-only, and thread counts (`--threads N`) belong on the command line so identical scientific YAML configs run unmodified across laptops, HPC clusters, and Colab.
:::

## Next Steps

- See every CLI flag in [CLI Commands Reference](/reference/cli-commands/).
- Learn how load-time YAML validation catches errors in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
