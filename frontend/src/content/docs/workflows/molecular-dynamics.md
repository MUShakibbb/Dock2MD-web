---
title: Molecular Dynamics & Google Colab GPU
description: How-to guide for running pre-MD integrity gates, GROMACS Protocol v1 simulations, crash-safe resume, multi-ligand batches, and Google Colab GPU runs.
---

Stage 5 (`dock2md md`) automates ligand parameterization, pre-MD receptor/clash/metal integrity checks, solvation and ionization, GROMACS equilibration and production MD, crash-safe resume, and trajectory analysis from a single YAML file (or Quick MD CLI flags).

## Prerequisites & Inputs

| Requirement | Complex Mode (`md_standard.yaml`) | Apo Mode (`md_apo.yaml`) | CHARMM36 Mode (`md_charmm.yaml`) |
|---|---|---|---|
| **Structure input** | Complex `.pdb` (or separate receptor + pose `.pdb`) | Protein-only `.pdb` | Complex `.pdb` + CGenFF `.str` / `.mol2` + CHARMM36 `ff_dir` |
| **Reference chemistry** | Required (`.sdf`/`.mol`/`.mol2` with exact protonation) | None | `.str`/`.mol2` (from CGenFF/CHARMM-GUI) |
| **External binaries on `PATH`** | `gmx` + `acpype` (AmberTools, in `environment.yml`) | `gmx` | `gmx` + `cgenff_charmm2gmx.py` |

---

## Recipe 1: Standard Protein–Ligand MD (YAML Workflow)

```bash title="1. Copy a runnable template and validate it upfront"
dock2md md init --template standard     # writes md_standard.yaml (or --template apo | charmm)
# edit input paths and protocol.production.length_ns in md_standard.yaml
dock2md validate-config --kind md md_standard.yaml
```

```bash title="2. Optional: run pre-MD gates & parameterization only (no simulation)"
dock2md md prepare md_standard.yaml
```

```bash title="3. Run full MD + trajectory analysis (or resume an interrupted run)"
dock2md md run md_standard.yaml --threads 8 --device auto
dock2md md run md_standard.yaml --resume
```

```bash title="4. Quick MD CLI (no YAML file needed for standard GAFF2/OpenFF complex)"
dock2md md run \
  --complex complex.pdb \
  --ligand reference_ligand.sdf \
  --forcefield gaff2 \
  --time 100 \
  --threads 8
```

## Recipe 2: Monitor Live Progress, Run Batches & Plot Comparisons

```bash title="Read-only live stage progress and ETA (point at the WORKSPACE directory, not the YAML)"
dock2md md progress run_output/
```

```bash title="Run multiple ligands or parameter sweeps sequentially"
dock2md validate-config --kind md-batch md_batch.yaml
dock2md md batch md_batch.yaml --resume --on-failure continue
```

```bash title="Overlay existing Dock2MD analysis CSVs into publication figures (TIFF/SVG/PNG)"
dock2md md plot \
  --series run_a/analysis/ligand_rmsd.csv=Donepezil \
  --series run_b/analysis/ligand_rmsd.csv=Analog-2 \
  -o comparison_figs/ \
  --figure png,svg
```

---

## Outputs

```text title="Workspace layout (output.workspace: run_output)"
run_output/
├── param/                   # ACPYPE / CGenFF / OpenFF ligand topology & parameters
├── prep/                    # merged .top, solvated/neutralized .gro (also the stop point of `md prepare`)
├── sim/                     # EM, NVT, NPT, production .mdp/.tpr/.log/.xtc/.edr/.cpt
├── analysis/
│   ├── rmsd.csv             # protein backbone RMSD (+ ligand_rmsd.csv, rmsf.csv, sasa.csv, ...)
│   ├── figures/             # auto-generated analysis plots
│   └── report.md            # human-readable trajectory analysis summary
├── md.ledger.csv            # atomic stage-completion ledger backing --resume
├── run_manifest.json        # user-specified vs. Dock2MD-derived parameters, triage, SHA-256 digests
├── PROVENANCE.md            # Methods-section-ready provenance summary
└── CITATION.txt             # invoked MD & analysis tools + versions + homepages
```

*(Multi-replica runs with `execution.replicas: N` create `replica_01/`, `replica_02/`, … inside the workspace, reusing the identical topology/box/ions with independent velocities.)*

## Common Tuning Knobs

| Key / Flag | Default | Effect |
|---|---|---|
| `protocol.version` | `v1` | `v1` is the frozen, validated default; `v2` (position-restrained 6-stage equilibration) is an **experimental** opt-in |
| `engine` (YAML) / `--engine` (CLI) | `gromacs` | `gromacs` (validated default) or `openmm` (**experimental**; requires removing GROMACS-only `sasa` & `thermodynamics` from `analysis.capabilities`) |
| `execution.replicas` | `1` | Independent velocity replicas sharing one prepared topology |
| `--threads N` / `--nt N` (CLI) | Engine auto | Thread count passed to `gmx mdrun`; kept on CLI so YAMLs stay portable across workstations and HPC |
| `--device` (CLI only) | `auto` | `auto` (passes no device flags), `cpu`, or `gpu` (refuses cleanly if GROMACS lacks GPU support) |
| `analysis.capabilities` | 12 built-ins | `rmsd`, `rmsf`, `radius_of_gyration`, `sasa`, `interaction_persistence`, `thermodynamics`, `pca`, `covariance`, `dccm`, `ligand_com`, `ligand_rmsd`, `dssp` (`clustering` opt-in) |

:::tip[Free T4 GPU via Google Colab]
No local GPU? Launch [`colab/dock2md.ipynb`](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb) to run GROMACS CUDA or OpenMM CUDA on a free T4 GPU. Note that `md batch` and multi-replica runs remain CLI-only, and Colab runtimes are ephemeral — download your workspace before disconnecting.
:::

---

## What Refuses Loudly & How to Fix It

| Refusal / Exception | Cause | Fix |
|---|---|---|
| `PreparationError` (chain gap) | Missing backbone residues in receptor (`REMARK 465`), which `pdb2gmx` would join with an artificial long peptide bond | Rebuild missing loops upstream (e.g., PDBFixer/MODELLER) or cap chain breaks explicitly |
| `StericClashError` | Ligand–protein heavy-atom pair closer than `0.75 × (r_vdW_1 + r_vdW_2)` | Inspect docked pose clash; choose a non-clashing pose or acknowledge explicitly |
| `UnsupportedResidueError` / `MetalCoordinationError` | Non-standard residue (e.g., `MSE`), DNA/lipid, or unmodeled metal coordination site | Replace `MSE`→`MET` upstream; parameterize bonded metal centres externally or set explicit policy |
| `MDResumeError` | `--resume` called after changing inputs, force field, or protocol in the YAML | Start in a new `output.workspace` instead of resuming across changed science |
| `md progress` exits `1` on OpenMM | OpenMM writes no `.log`/`.mdp` files | Inspect `md.ledger.csv` and `sim/<stage>.state.csv` directly |

## Next Steps

- Follow a complete docking-pose-to-GROMACS lab in [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/).
- Check exact MD boundaries (Protocol v1 vs. v2, membranes, metals, free energy) in [Scope & Honest Limits](/concepts/scope-and-limits/).
