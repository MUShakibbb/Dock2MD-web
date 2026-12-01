---
title: YAML Templates Reference (13 YAML + 1 Curated CSV)
description: Precision lookup of every declarative YAML template and CSV contract shipped in src/dock2md/templates/.
---

Every shipped template in `src/dock2md/templates/` obeys two load-time rules:
1. **Starters never alter results unasked** — optional filters and constraints ship with `enabled: false`.
2. **Active placeholders fail loud** — disabled `A:***` / `CHEMBL***` entries stay inert, while enabling a block without replacing placeholders refuses at load time.

## Screening, Acquisition & Analysis Templates

| File (`src/dock2md/templates/`) | Consumed By | `validate-config --kind` | Starter Command / Key Sections |
|---|---|---|---|
| `chembl.yaml` | `dock2md chembl retrieve <file>` | Checked at load by `chembl retrieve` | `target`, `activity`, `quality`, `assay`, `output` |
| `filtering.yaml` | `dock2md filter --filter-config <file>` (or `run`/`dock --filter-config`) | Checked at load by `filter` / `run` | Generate via `dock2md filter --write-example-config filtering.yaml`; `physicochemical`, `druglikeness`, `structural_alerts`, `admet` |
| `workflow_minimal.yaml` | `dock2md run --config <file>` | `workflow` (or `auto`) | Scaffold via `dock2md init` (default); minimal docking + PLIP |
| `workflow_standard.yaml` | `dock2md run --config <file>` | `workflow` (or `auto`) | Scaffold via `dock2md init --template standard`; full Stages 1–4 + requirements + ranking |
| `workflow_existing_docking.yaml` | `dock2md interactions --config <file>` | `interactions` (or `auto`) | `docking:` / `complexes:` / `interactions_csv:`, `selection:`, requirements, `ranking:` — [Try live](/playground/existing-docking/) |
| `model_dataset.yaml` | `dock2md export-dataset --config <file>` | `auto` *(detected as `model-dataset`)* | Generate via `dock2md export-dataset --write-template model_dataset.yaml`; `docking:`, `md_simulation:`, `dataset:` |
| `interaction_profile.csv` *(CSV)* | `ranking.metrics.interaction_similarity.reference_compound.profile_csv` | Checked with parent workflow YAML | Generate via `dock2md profile-template`; columns `chain,residue,interaction_type,distance,angle,comment` |

## Molecular Dynamics & Execution Profiles

| File (`src/dock2md/templates/`) | Consumed By | `validate-config --kind` | Starter Command / Key Sections |
|---|---|---|---|
| `md_standard.yaml` | `dock2md md run <file>` / `md prepare` | `md` (or `auto`) | Copy via `dock2md md init` (default); Protocol v1 AMBER/GAFF2 or OpenFF |
| `md_apo.yaml` | `dock2md md run <file>` / `md prepare` | `md` (or `auto`) | Copy via `dock2md md init --template apo`; protein-only apo control |
| `md_charmm.yaml` | `dock2md md run <file>` / `md prepare` | `md` (or `auto`) | Copy via `dock2md md init --template charmm`; CHARMM36/CGenFF & CHARMM-GUI inputs |
| `md_batch.yaml` | `dock2md md batch <file>` | `md-batch` (or `auto`) | `multiple_ligands`, `parameter_sweep`, `custom_per_run_settings`, or `multiple_simulations` |
| `execution_local.yaml` | `--execution <file>` on `run` / `md run` | Checked at load by `--execution` | `backend: local` (useful with `--detach`) |
| `execution_hpc_slurm.yaml` | `--execution <file>` on `run` / `md run` | Checked at load by `--execution` | `backend: ssh\|local`, `scheduler: slurm`, `resources:` (preview with `--execution-dry-run`) |
| `execution_remote_ssh.yaml` | `--execution <file>` on `run` / `md run` | Checked at load by `--execution` | `backend: ssh`, `connection:`, `remote_workdir:` |

*(The package also ships `src/dock2md/templates/README.md`, copied into every project scaffolded by `dock2md init`.)*

:::note[Keep hardware flags out of scientific YAML]
Execution device (`--device auto|cpu|gpu`) is strictly CLI-only, and thread counts (`--threads N`) should be passed on the command line rather than baked into workflow YAML files so identical scientific configs run unmodified across laptops, HPC clusters, and Colab.
:::

## Next Steps

- See every CLI flag in [CLI Commands Reference](/reference/cli-commands/).
- Learn how load-time YAML validation catches errors in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
