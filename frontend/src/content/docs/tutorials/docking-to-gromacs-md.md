---
title: Step-by-Step From Docked Pose to Verified GROMACS MD
description: Sequential lab taking a Vina PDBQT pose through build --mode md, pre-MD receptor/clash/metal gates, GROMACS Protocol v1 simulation, resume, and comparison plotting.
---

This lab takes one docked `.pdbqt` pose and a prepared receptor PDB all the way through chemistry-verified complex generation, pre-MD integrity checks, GROMACS Protocol v1 production MD, live progress tracking, and trajectory plotting.

## Prerequisites

- Verified MD environment (`dock2md doctor --profile md-gromacs` — checks RDKit, PLIP 3.0.0, Open Babel 3.1.1, MDAnalysis, `acpype`, and `gmx`)
- `receptor.pdb`, `docking/donepezil.pdbqt`, and `ligands/donepezil_ref.sdf` *(or run the bundled T4 Lysozyme example directly via `dock2md md run examples/protein-ligand-basic/amber/project.yaml`)*

---

## Step 1: Build a Verified Complex (`build --mode md`)

Combine the receptor, pose 1, and reference chemistry in strict MD mode:

```bash title="Assemble receptor + chemistry-verified explicit-H ligand"
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_ref.sdf \
  --mode md \
  --pose 1 \
  -o complex_out/
```

Expected artifact: `complex_out/donepezil_pose1_complex.pdb`. Because `--mode md` is explicit, omitting `-l` (when no colocated reference exists) refuses immediately instead of falling back to heavy-atom visualization mode.

→ **[Test Step 1 live in 3D](/playground/complex/)**

## Step 2: Initialize and Edit `md_standard.yaml`

Copy the shipped Protocol v1 GAFF2/AMBER template into your working folder:

```bash title="Copy runnable MD config template"
dock2md md init --template standard
```

Edit `input.complex` and `protocol.production` in `md_standard.yaml`:

```yaml title="md_standard.yaml (key fields to edit)"
engine: gromacs

force_field:
  gaff2:
    enabled: true

input:
  complex:
    enabled: true
    file: complex_out/donepezil_pose1_complex.pdb
    reference: ligands/donepezil_ref.sdf
    resname: null          # auto-detects the non-protein ligand

protocol:
  version: v1              # frozen, validated default
  production:
    length_ns: 10.0

output:
  workspace: run_output
```

## Step 3: Preflight-Validate the Config (`<1 s`)

```bash title="Catch typos and incompatible settings before touching GROMACS"
dock2md validate-config --kind md md_standard.yaml
```

```text title="Expected output (exit code 0)"
OK: 'md_standard.yaml' is a valid md config.
```

## Step 4: Run Pre-MD Gates & Parameterization Only (`md prepare`)

Before committing compute hours, run parameterization (`ACPYPE/GAFF2`), pre-MD integrity checks, solvation, and ionization without launching `gmx mdrun`:

```bash title="Prepare topology & exercise Surface 3 integrity gates"
dock2md md prepare md_standard.yaml
```

`md prepare` stops with a typed refusal (exit `1`) if any Surface 3 contract fails:

| Pre-MD Gate | What It Refuses | Exception Class |
|---|---|---|
| Backbone chain gap | Missing receptor residues (`REMARK 465`) that `pdb2gmx` would stretch into a fake bond | `PreparationError` |
| Covalent contact | Ligand–protein heavy-atom distance `< 1.15 × Σr_cov` without `LINK` | `ComplexPreparationError` |
| Severe steric clash | Non-covalent ligand–protein overlap `< 0.75 × (r_vdW_1 + r_vdW_2)` | `StericClashError` |
| Unsupported residues / metals | `MSE` selenomethionine, DNA/lipids, or unmodeled metal coordination sites | `UnsupportedResidueError` / `MetalCoordinationError` |

When clean, `md prepare` writes the solvated, neutralized coordinates and merged topology to `run_output/prep/`.

## Step 5: Run Production MD, Monitor Progress & Resume

Launch the full workflow (EM → NVT → NPT → Production → Trajectory Analysis) with your host thread count on the CLI:

```bash title="Run full MD workflow (or pass --resume after interruption)"
dock2md md run md_standard.yaml --threads 8 --device auto
```

In a second terminal, inspect live read-only stage progress and ETA by pointing `md progress` at the **workspace directory** (not the YAML file):

```bash title="Live stage progress (read-only)"
dock2md md progress run_output/
```

If interrupted (`Ctrl-C`, `SIGTERM`, or HPC wall-time limit), continue cleanly from the last completed stage recorded in `run_output/md.ledger.csv`:

```bash title="Crash-safe resume"
dock2md md run md_standard.yaml --resume --threads 8
```

*(Prefer a one-liner without editing YAML? Run `dock2md md run --complex complex_out/donepezil_pose1_complex.pdb --ligand ligands/donepezil_ref.sdf --forcefield gaff2 --time 100 --threads 8`.)*

## Step 6: Inspect Outputs & Plot Comparisons

```text title="Completed workspace"
run_output/
├── param/             # ACPYPE/GAFF2 ligand parameters
├── prep/              # merged topology (.top) + solvated/neutralized .gro
├── sim/               # EM, NVT, NPT, production .mdp/.tpr/.log/.xtc/.edr/.cpt
├── analysis/
│   ├── rmsd.csv       # backbone RMSD (+ ligand_rmsd.csv, rmsf.csv, sasa.csv, ...)
│   ├── figures/       # per-run plots
│   └── report.md      # human-readable trajectory summary
├── md.ledger.csv      # stage-completion ledger
├── run_manifest.json  # user vs. Dock2MD-derived parameters + triage + SHA-256 digests
├── PROVENANCE.md      # Methods-section-ready provenance summary
└── CITATION.txt       # invoked software + detected versions + homepages
```

To overlay trajectories from two runs (e.g., two ligands or replicas) into publication-ready figures:

```bash title="Compare ligand RMSD across runs"
dock2md md plot \
  --series run_output/analysis/ligand_rmsd.csv=Donepezil \
  --series run_analog/analysis/ligand_rmsd.csv=Analog-2 \
  -o figures/ \
  --figure png,svg
```

:::tip[No local GPU?]
Run GROMACS CUDA or experimental OpenMM CUDA on a free T4 GPU via **[Google Colab (`colab/dock2md.ipynb`)](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb)**. Download your workspace before the Colab session ends.
:::

## Next Steps

- Scale to multiple ligands or parameter sweeps in [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
- Review controlled MD-prep fault benchmarks (`190/190` stops) in [Benchmarks & Citation](/reference/benchmarks/).
