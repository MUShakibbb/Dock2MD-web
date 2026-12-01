---
title: Step-by-Step From Docked Pose to Verified GROMACS MD
description: Hands-on lab taking a docked Vina pose through build --mode md, pre-MD integrity gates, prepared.json provenance, GROMACS Protocol v1 simulation, and comparison plotting.
---

**Goal:** `receptor.pdb + pose.pdbqt + ref.sdf → MD-ready complex → verified GROMACS Protocol v1 trajectory & provenance`

Use this workflow to catch receptor gaps, covalent contacts, steric clashes, and unsupported residues before compute hours are spent, producing a solvated topology (`prep/`), trajectory (`sim/`), analysis CSVs/figures (`analysis/`), and full SHA-256 audit trail.

## Prerequisites

- Verified MD stack (`dock2md doctor --profile md-gromacs`)
- `receptor.pdb`, `docking/donepezil.pdbqt`, and `ligands/donepezil_ref.sdf`
- **Zero-prep smoke tests:** run the bundled 50 ps T4 lysozyme demo (`dock2md md run examples/protein-ligand-basic/amber/project.yaml`) or protein-only apo demo (`dock2md md run examples/protein-only-apo/project.yaml`) to verify installation *(50 ps smoke tests only, not production sampling)*

---

## Step 1: Build an MD-Ready Complex (`build --mode md`)

Assemble the receptor and chemistry-verified explicit-H ligand pose:

```bash title="Assemble receptor + explicit-H ligand complex"
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_ref.sdf \
  --mode md --pose 1 \
  -o complex_out/
```

Writes `complex_out/donepezil_pose1_complex.pdb`; `--mode md` refuses immediately if reference chemistry is absent. *(Test interactively in **[Playground 2: Complex Builder](/playground/complex/)**.)*

## Step 2: Initialize & Preflight-Validate `md_standard.yaml`

Copy the shipped Protocol v1 GAFF2/AMBER template and set your complex, reference, and production length:

```bash title="Copy template and edit key fields"
dock2md md init --template standard
```

```yaml title="md_standard.yaml (key fields to edit)"
engine: gromacs              # gromacs (default) | openmm (experimental)

force_field:
  gaff2:
    enabled: true

input:
  complex:
    enabled: true
    file: complex_out/donepezil_pose1_complex.pdb
    reference: ligands/donepezil_ref.sdf
    resname: null            # auto-detects the non-protein ligand

protocol:
  version: v1                # frozen validated default (v2 is experimental)
  production_length_ns: 10.0

output:
  workspace: run_output
```

Validate schema and paths in `<1 s` before calling ACPYPE or GROMACS:

```bash title="Preflight config validation"
dock2md validate-config --kind md md_standard.yaml
# OK: 'md_standard.yaml' is a valid md config.
```

## Step 3: Run Pre-MD Gates & Parameterization Only (`md prepare`)

Exercise ligand parameterization, pre-MD integrity gates, solvation, and ionization without launching `gmx mdrun`:

```bash title="Prepare topology and verify pre-MD contracts"
dock2md md prepare md_standard.yaml
```

| Pre-MD Gate | What It Refuses | Exception Class |
|---|---|---|
| **Backbone chain gap** | Missing receptor residues (`REMARK 465`) `pdb2gmx` would span with a fake bond | `PreparationError` |
| **Covalent / admissibility** | `LINK`/`CONECT` or ligand–protein heavy-atom covalent contact, multi-`MODEL`, or altLoc | `LigandAdmissibilityError` |
| **Severe steric clash** | Non-covalent ligand–protein overlap `< 0.75 × (r_vdW_1 + r_vdW_2)` | `StericClashError` |
| **Unsupported residues / metals** | `MSE`, DNA/lipids, or unmodeled ligand-coordinating metal sites | `UnsupportedResidueError` / `MetalCoordinationError` |

When clean, `md prepare` writes the solvated `.gro`, merged `.top`, and **`run_output/prep/prepared.json`** (schema `dd324-v2`), recording SHA-256 digests of raw `source_inputs`, derived `.top`/`.itp`/`.gro` files, `dock2md_version`, `gmx_version`, `ACPYPE`/`AmberTools` versions, and `command_line`. Identical re-runs reuse this verified system so random `genion` placements never drift.

<details>
<summary><strong>Optional: Opt-in pre-flight policies & <code>prepared.json</code> fields</strong></summary>

Add top-level policy blocks in `md_standard.yaml` only when overriding defaults:

```yaml title="Optional MD pre-flight policies"
steric_clash: { policy: refuse }   # refuse (default) | acknowledge
metal_site:   { policy: refuse }   # refuse (default) | acknowledge
heteroatoms:  { policy: strip }    # strip (default, logged) | refuse (UnsupportedHeteroatomError)
```

Key fields in `prep/prepared.json` (`dd324-v2`): `schema`, `dock2md_version`, `gmx_version`, `ligand_parameterization` (`backend_tool_version`, `force_field_family`, `charge_method`), `inputs`, `files` (output SHA-256 map), `source_inputs` (raw complex/receptor/reference SHA-256s), and `command_line`.

</details>

## Step 4: Run Production MD, Monitor Progress & Resume

Launch EM → NVT → NPT → Production → Trajectory Analysis with your host thread count on the CLI:

```bash title="Run full workflow, check live ETA, or resume cleanly"
dock2md md run md_standard.yaml --threads 8 --device auto
dock2md md progress run_output/                   # read-only ETA (workspace dir)
dock2md md run md_standard.yaml --resume --threads 8
```

*(Quick one-liner without YAML: `dock2md md run --complex complex_out/donepezil_pose1_complex.pdb --ligand ligands/donepezil_ref.sdf --forcefield gaff2 --time 10 --threads 8`.)*

## Step 5: Inspect Outputs & Plot Comparisons

```text title="Completed workspace"
run_output/
├── param/             # ACPYPE/GAFF2 ligand parameters
├── prep/              # merged .top, solvated .gro, prepared.json (dd324-v2)
├── sim/               # EM, NVT, NPT, production .mdp/.tpr/.log/.xtc/.edr/.cpt
├── analysis/          # rmsd.csv, ligand_rmsd.csv, rmsf.csv, sasa.csv, figures/, report.md
├── md.ledger.csv      # atomic stage ledger backing --resume
└── run_manifest.json  # parameters, triage & SHA-256 digests (+ PROVENANCE.md, CITATION.txt)
```

Overlay multiple trajectories into publication-ready figures:

```bash title="Compare ligand RMSD across runs"
dock2md md plot \
  --series run_output/analysis/ligand_rmsd.csv=Donepezil \
  --series run_analog/analysis/ligand_rmsd.csv=Analog-2 \
  -o figures/ --figure png,svg
```

<details>
<summary><strong>Platform & Free GPU Tips (macOS, Windows, Google Colab)</strong></summary>

- **macOS Apple Silicon (`v0.5.1`, experimental):** pass `--device cpu` explicitly (no NVIDIA CUDA; OpenMM `--device auto` probes `OpenCL` before `CPU`, and conda-forge GROMACS runs on CPU).
- **Windows:** native CLI supports docking, PLIP, and OpenMM apo MD; use **WSL2 (Ubuntu 24.04)** for GROMACS, ACPYPE/GAFF2, and OpenMM complex MD.
- **No local GPU?** Run GROMACS CUDA or experimental OpenMM CUDA on a free T4 GPU in **[Google Colab (`colab/dock2md.ipynb`)](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb)** (`md-gromacs` or `md-openmm` tiers; download your workspace before disconnecting).

</details>

## Next Steps

- Scale to multi-ligand batches, replicas, and sweeps in [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
- Review controlled MD-prep fault benchmarks in [Benchmarks & Citation](/reference/benchmarks/).
