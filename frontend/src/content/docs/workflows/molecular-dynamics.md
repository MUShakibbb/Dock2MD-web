---
title: Molecular Dynamics & Google Colab GPU
description: Run crash-safe GROMACS Protocol v1 simulations, batch multi-replica campaigns, and trajectory analysis locally, on SLURM HPC, or on free Google Colab T4 GPUs.
---

Stage 5 (`dock2md md`) automates parameterization (`ACPYPE/GAFF2` or `CHARMM36/CGenFF`), pre-MD receptor/ligand integrity gates, solvation/ionization, energy minimization, equilibration, production MD, crash-safe checkpoint resume, and post-MD trajectory analysis.

## Shipped MD Templates

| Template | Use Case |
|---|---|
| `md_standard.yaml` | Protein–ligand complex under **Protocol v1** (AMBER / GAFF2) |
| `md_apo.yaml` | Protein-only apo control simulation |
| `md_charmm.yaml` | Protein–ligand complex under CHARMM36 / CGenFF |
| `md_batch.yaml` | Multi-system / multi-replica campaign orchestrator |

## CLI Subcommands

```bash
# 1. Validate MD config upfront
dock2md validate-config --kind md md_standard.yaml

# 2. Prepare topology & run pre-MD receptor/clash/metal/stereo gates only
dock2md md prepare md_standard.yaml

# 3. Execute (or safely resume after interruption) full MD workflow
dock2md md run md_standard.yaml

# 4. Inspect live progress across replicas/stages
dock2md md progress md_standard.yaml

# 5. Run trajectory RMSD / RMSF / Rg / contact occupancy analysis
dock2md md analyze md_standard.yaml
```

## Protocol v1 vs. Experimental v2 & OpenMM

- **MD Protocol v1 (Frozen Default):** Validated across the Dock2MD corpus (`12/12` 5 ns GPU replicas + `4 × 100 ns` UOX provenance trajectories), with evidence-backed cutoffs (`DD-136`) and publication Methods generation (`DD-140`).
- **MD Protocol v2 (Experimental):** Position-restrained equilibration opt-in; **not** default pending clean corrected validation.
- **OpenMM Backend (Experimental):** Available for GPU execution without GROMACS (`backend: openmm`), including in Google Colab.

## Free T4 GPU Execution in Google Colab

Don't have a local GPU? Run GROMACS CUDA or OpenMM CUDA directly in your browser using the official notebook (measured ~92.7 ns/day on T4):

- **[Launch `colab/dock2md.ipynb` on Google Colab](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb)**
