---
title: YAML Templates Reference (13 Templates)
description: Inventory of all 13 declarative YAML templates and curated CSV contracts shipped in src/dock2md/templates/.
---

Every Dock2MD workflow is driven by version-controlled YAML templates designed around two rules:
1. **Starters never alter results unasked** — optional filters and score gates ship with `enabled: false`.
2. **Active placeholders fail loud** — disabled `A:***` or `CHEMBL***` entries remain inert, while enabling a section without replacing placeholders refuses at load time via `validate-config`.

## Screening, Acquisition & Analysis Templates

| Template (`src/dock2md/templates/`) | Command | Purpose |
|---|---|---|
| `chembl.yaml` | `dock2md chembl` | ChEMBL target bioactivity acquisition and curation |
| `filtering.yaml` | `dock2md filter` | Physicochemical descriptor and structural-alert triage |
| `workflow_minimal.yaml` | `dock2md run` | Minimal docking + PLIP pipeline |
| `workflow_standard.yaml` | `dock2md run` | Full Stages 1–4 docking, PLIP, requirements, and weighted ranking |
| `workflow_existing_docking.yaml` | `dock2md interactions` | Analyse/rank pre-existing docking outputs (`docking:`, `complexes:`, or `interactions_csv:`) — **[Test live](/playground/existing-docking/)** |
| `model_dataset.yaml` | `dock2md export-dataset` | Model-ready ML dataset bundle + pharmacophore export |
| `interaction_profile.csv` *(curated CSV)* | `profile_csv:` | Declare desired target interactions without needing a reference crystal pose (`DD-205`) |

## Molecular Dynamics & Execution Profiles

| Template (`src/dock2md/templates/`) | Command | Purpose |
|---|---|---|
| `md_standard.yaml` | `dock2md md run` | Validated **Protocol v1** AMBER / GAFF2 protein–ligand MD |
| `md_apo.yaml` | `dock2md md run` | Protein-only apo control MD |
| `md_charmm.yaml` | `dock2md md run` | CHARMM36 / CGenFF protein–ligand MD |
| `md_batch.yaml` | `dock2md md batch` | Multi-system / multi-replica MD campaign orchestrator |
| `execution_local.yaml` | Execution profile | Local workstation thread/resource policy |
| `execution_hpc_slurm.yaml` | Execution profile | SLURM HPC batch submission policy |
| `execution_remote_ssh.yaml` | Execution profile | Remote SSH GPU host dispatch policy |

:::note[Thread & Device Flags]
Runtime hardware flags (`--threads`, `--device`) are passed on the command line rather than baked into scientific YAML files, keeping YAML configurations cleanly portable across laptops, HPC clusters, and Google Colab.
:::
