---
title: Molecular Dynamics & Google Colab GPU
description: Run pre-MD integrity gates, GROMACS Protocol v1 simulations, crash-safe resume, sequential batches, plotting, and Google Colab GPU runs.
---

Stage 5 (`dock2md md`) automates ligand parameterization (**GAFF2**, **OpenFF**, **CHARMM36/CGenFF**), pre-MD receptor/clash/metal integrity checks, solvation and ionization, GROMACS equilibration and production MD, ledger-backed resume, and trajectory analysis from one YAML file (or Quick MD flags).

## Inputs & Force Fields

| Template | Force Field(s) | Required Inputs | Binaries on `PATH` |
|---|---|---|---|
| **`md_standard.yaml`** | `gaff2` (ACPYPE) or `openff` (`offxml: openff-2.2.0.offxml`) | `complex` (`.pdb` + `reference:` `.sdf`/`.mol`/`.mol2`) or `receptor_and_pose` | `gmx` + `acpype` (or OpenFF) |
| **`md_apo.yaml`** | `gaff2` (`amber14sb`), `openff`, or `charmm36` *(protein-only)* | Protein-only `.pdb` (`input.apo.file`) | `gmx` *(+ `ff_dir` for `charmm36`)* |
| **`md_charmm.yaml`** | `charmm36` / CGenFF | 4 modes: `charmm_gui`, `complex_cgenff` *(needs `reference:`)*, `receptor_and_pose_cgenff` *(needs `reference:`)*, `charmm_gui_split` | `gmx` + `cgenff_charmm2gmx.py` + `ff_dir` |

---

## Recipe 1: Standard Protein–Ligand MD

```bash title="1. Copy template, edit inputs & protocol.production_length_ns, and validate"
dock2md md init --template standard     # standard | apo | charmm
dock2md validate-config --kind md md_standard.yaml
```

```bash title="2. Optional: parameterize & solvate only (writes prep/prepared.json schema dd324-v2)"
dock2md md prepare md_standard.yaml
```

```bash title="3. Run full MD + analysis, or resume an interrupted run"
dock2md md run md_standard.yaml --threads 8 --device auto
dock2md md run md_standard.yaml --resume
```

```bash title="4. Quick MD CLI (no YAML needed for standard GAFF2 or OpenFF complex)"
dock2md md run --complex complex.pdb --ligand reference_ligand.sdf --forcefield gaff2 --time 100 --threads 8
```

## Recipe 2: Monitor Progress, Run Batches & Plot Comparisons

```bash title="Read-only stage progress & ETA (point at workspace directory, not YAML)"
dock2md md progress run_output/
```

```bash title="Sequential multi-ligand / sweep batch with resume and device control"
dock2md validate-config --kind md-batch md_batch.yaml
dock2md md batch md_batch.yaml --workspace-root batch_out/ --resume --on-failure continue --device auto
```

```bash title="Overlay Dock2MD analysis CSVs into publication figures (TIFF/SVG/PNG)"
dock2md md plot \
  --series run_a/analysis/ligand_rmsd.csv=Donepezil \
  --series run_b/analysis/ligand_rmsd.csv=Analog-2 \
  -o comparison_figs/ --figure png,svg
```

`md plot` auto-detects 5 CSVs (`rmsd.csv`, `ligand_rmsd.csv`, `rmsf.csv`, `radius_of_gyration.csv`, `sasa.csv`) and also accepts `--config spec.yaml`, `--metric`, and `--label`.

```text title="Workspace layout (output.workspace: run_output)"
run_output/
├── param/                     # ACPYPE / CGenFF / OpenFF ligand topology
├── prep/                      # merged .top, solvated/neutralized .gro, prepared.json (dd324-v2)
├── sim/                       # EM, NVT, NPT, production .mdp/.tpr/.log/.xtc/.edr/.cpt
├── analysis/                  # rmsd.csv, ligand_rmsd.csv, rmsf.csv, ..., figures/, report.md
└── md.ledger.csv              # + run_manifest.json, PROVENANCE.md, CITATION.txt
```

*(Setting `execution.replicas: N` creates `replica_01/`, `replica_02/`, … sharing the identical topology/box/ions with fresh velocities.)*

---

## Tuning Knobs

| Key / Flag | Default | Effect |
|---|---|---|
| `protocol.version` | `v1` | `v1` is the frozen, validated default; `v2` (6-stage position-restrained equilibration) is **experimental** (GROMACS complex only) |
| `engine` / `--engine` | `gromacs` | `gromacs` (default) or `openmm` (**experimental** — see caveats below) |
| `execution.replicas` | `1` | Independent velocity replicas reusing one prepared system |
| `--threads N` / `--device` | Auto | CLI-only GROMACS `-nt` and device preference (`auto`, `cpu`, `gpu`) so YAMLs stay host-portable |
| `analysis.capabilities` | 12 built-ins | `rmsd`, `rmsf`, `radius_of_gyration`, `sasa`, `interaction_persistence`, `thermodynamics`, `pca`, `covariance`, `dccm`, `ligand_com`, `ligand_rmsd`, `dssp` *(opt-in: `clustering`, `water_site`, `reference_interactions`)* |

:::tip[Free T4 GPU via Google Colab]
Launch [`colab/dock2md.ipynb`](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb) for **GROMACS CUDA** (`~92.7 ns/day` on T4) or **OpenMM CUDA** (`~75 ns/day` vs. `~1.7 ns/day` on 2-CPU). **`detect-ligand`, `expand-assembly`, Stage 4b `reconstruct-ligand`, Stage 3c GNINA GPU rescoring, and multi-replica MD are all wired into Colab**; only standalone `fingerprint` and `md batch` remain CLI-only. Download workspaces before the ephemeral runtime ends.
:::

---

<details>
<summary>CHARMM36 input modes, pre-flight policies &amp; opt-in analyses (water_site, reference_interactions)</summary>

| `md_charmm.yaml` Input Mode | Files Needed | Engines |
|---|---|---|
| `charmm_gui` | Unmodified CHARMM-GUI job dir (`step1_pdbreader.pdb`, `toppar/`, ligand subdir) | `gromacs`, `openmm` |
| `complex_cgenff` | Complex `.pdb`, **explicit `reference:`**, CGenFF `.str` + `.mol2` | `gromacs` |
| `receptor_and_pose_cgenff` | Separate `receptor` + `pose` `.pdb`, **explicit `reference:`**, `.str` + `.mol2` | `gromacs` |
| `charmm_gui_split` | Separate PDB Reader + Ligand Reader job dirs + `pose` (`.pdb`/`.pdbqt`) | `gromacs`, `openmm` (`.pdb` only) |

- **Pre-flight policies (top-level YAML):** `steric_clash: { policy: refuse|acknowledge }` *(default `refuse`)*, `metal_site: { policy: refuse|acknowledge }` *(default `refuse`)*, `heteroatoms: { policy: strip|refuse }` *(default `strip`)*. Overrides are logged in provenance.
- **Opt-in analyses:**
  ```yaml title="Add under analysis: alongside capabilities"
  analysis:
    capabilities: [rmsd, interaction_persistence, reference_interactions, water_site]
    expected_interactions: expected_contacts.yaml   # requires interaction_persistence
    water_site:
      reference: "resname HOH and resid 900"
      site_atoms: "resid 123 or resid 166"          # optional
      cutoff_nm: 0.35                               # optional
  ```

</details>

<details>
<summary>md_batch modes, experimental OpenMM rules &amp; SSH/Slurm remote dispatch</summary>

- **`md_batch.yaml` (4 modes, enable one):** `multiple_ligands`, `multiple_simulations`, `parameter_sweep`, `custom_per_run_settings`; `on_failure: stop|continue`; `combined_results` overlays ligand curves (RMSF is combined only when Shape 3's explicit `protein:` field confirms the same receptor; multi-replica `replica_NN/analysis/` directories are auto-resolved per replica).
- **Experimental OpenMM (`engine: openmm`):** Accepts an `openmm:` block (`platform`, `friction_per_ps`, `checkpoint_interval_steps`, `state_report_interval_steps`, `small_molecule_forcefield`, `protein_forcefield_files`). Refuses GROMACS-only `sasa`, `thermodynamics`, and `water_site`, non-default GROMACS `tcoupl`/`pcoupl`, and `protocol.version: v2`.
- **Remote dispatch (keep all workflow paths relative inside the workflow directory):**
  ```bash title="Preview Slurm job script or launch detached SSH/Slurm MD"
  dock2md md run md_standard.yaml --execution execution_hpc_slurm.yaml --execution-dry-run
  dock2md md run md_standard.yaml --execution execution_remote_ssh.yaml --detach
  ```

</details>

<details>
<summary>Bundled runnable examples &amp; Google Colab runtime notes</summary>

- **Bundled smoke examples:** `examples/protein-ligand-basic/{amber,charmm}` (T4 lysozyme `3HTB` + `JZ4`, 50 ps smoke demo) and `examples/protein-only-apo` (protein-only `3HTB`).
- **Google Colab tiers (`§4`):** `docking-analysis` (CPU docking/PLIP/ranking), `md-gromacs` (adds CUDA GROMACS, ACPYPE/AmberTools, OpenFF), `md-openmm` (adds OpenMM, `openmmforcefields`, OpenFF). Includes Stage 3c GNINA GPU rescoring and Stage 4b `reconstruct-ligand`.
- **Python 3.13 / Open Babel `3.2.1` note:** On runtimes where Open Babel `3.2.1` shadows the declared `3.1.1` package, `dock2md doctor` reports `[DIFFERS]` because the two versions can protonate identical inputs differently; the active backend version is always recorded in `run_manifest.json`.

</details>

## What Refuses Loudly

| Refusal / Exception | Cause | Fix |
|---|---|---|
| `PreparationError` (chain gap) | Missing backbone residues (`REMARK 465`) would create an artificial peptide bond | Rebuild missing loops upstream (e.g. PDBFixer/MODELLER) or cap breaks |
| `StericClashError` | Ligand–protein heavy atoms closer than `0.75 × (r_vdW_1 + r_vdW_2)` | Pick a non-clashing pose or set `steric_clash: { policy: acknowledge }` |
| `UnsupportedResidueError` / `MetalCoordinationError` | Non-standard residue (e.g. `MSE`), DNA/lipid, or unmodeled metal site | Convert `MSE`→`MET` upstream; parameterize metals or set `metal_site.policy` |
| `MDResumeError` | `--resume` invoked after editing inputs, force field, or protocol | Run in a fresh `output.workspace` |
| `md progress` exits `1` on OpenMM | OpenMM writes no `.log`/`.mdp` files | Inspect `md.ledger.csv` and `sim/<stage>.state.csv` directly |

## Next Steps

- Follow a full docking-pose-to-GROMACS lab in [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/).
- Check exact MD boundaries (Protocol v1 vs. v2, membranes, metals, free energy) in [Scope & Honest Limits](/concepts/scope-and-limits/).
