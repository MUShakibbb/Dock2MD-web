---
title: Quick Start
description: A 5-minute hands-on walkthrough from a bond-lossy Vina PDBQT pose to a chemistry-verified complex, preflight-checked YAML, and PLIP 3.0.0 ranking.
---

This walkthrough uses **one workspace** — Acetylcholinesterase (`4EY7`) bound to Donepezil — to take a raw AutoDock Vina `.pdbqt` pose through four commands:

1. `reconstruct-ligand` — restore bond orders, formal charge, and explicit hydrogens (and trigger a real stereochemical refusal).
2. `build --mode md` — assemble a verified protein–ligand complex PDB.
3. `validate-config` — catch YAML typos and bad residue names in under 1 second.
4. `interactions --config` — stream pinned PLIP 3.0.0 contacts, rank poses, and write creation-time provenance.

## Choose How to Run This Guide

- **Zero install (Browser):** Every step below runs live on bundled `4EY7` + Donepezil inputs in the [Live Workbench](/playground/existing-docking/).
- **Free Cloud GPU (Google Colab):** Run the full form-driven notebook (docking, GNINA GPU rescoring, PLIP ranking, and GROMACS MD) in [Google Colab](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb).
- **Local CLI (Conda):** Install once via the [Installation Guide](/getting-started/installation/) (`conda env create -f environment.yml && pip install -e .`), or test directly on the repository's bundled `examples/protein-ligand-basic/` directory.

## Starting Workspace

Place your prepared receptor, Vina `.pdbqt` output (9 poses, top pose `-11.8 kcal/mol`), and reference `.sdf` (carrying your intended protonation state and stereoisomer) in a working folder:

```text title="Workspace layout"
ache_quickstart/
├── receptor.pdb                # prepared protein (4,997 ATOM records)
├── docking/
│   └── donepezil.pdbqt         # 9 docked poses (bond-order-lossy PDBQT)
└── ligands/
    ├── donepezil.sdf           # chemistry authority: (R)-Donepezil (57 atoms, 28 heavy)
    └── donepezil_inverted.sdf  # opposite (S)-enantiomer (for Step 1b refusal test)
```

*(Starting a brand-new docking campaign from scratch? Run `dock2md init my_project` to scaffold `workflow.yaml`, `receptor/`, `ligands/`, and `output/`.)*

---

## Step 1: Reconstruct the Ligand & Verify the Stereo Gate

A Vina `.pdbqt` file keeps 3D heavy-atom coordinates but drops bond orders and formal charges. Combine the pose (`-d`) with your reference chemistry (`-l`) to write a chemically complete `.sdf`:

```bash title="Reconstruct pose 1 from a multi-pose PDBQT"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --pose 1 \
  -o donepezil_pose1.sdf
```

```text title="Expected output (exit code 0)"
Reconstructed ligand written to: donepezil_pose1.sdf
  pose: 1 of 9
  atoms: 57 (28 heavy)
  net formal charge: +0
```

### Verify the fail-loud refusal (Step 1b)

Now pair the exact same `(R)`-Donepezil 3D pose against the opposite `(S)`-enantiomer reference:

```bash title="Trigger the realised-geometry stereochemical gate"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_inverted.sdf \
  --pose 1 \
  -o should_refuse.sdf
```

```text title="Expected stderr (exit code 1 — no output file written)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6. The result would declare one stereoisomer while its geometry is another.

Expected:
  pose geometry matching every declared stereocentre and E/Z bond
Found:
  1 inverted declared stereo element(s)
Suggestion:
  Check that the reference chemistry and the pose are the same stereoisomer. For a crystal structure, compare the deposited ligand's configuration with the CCD definition.
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

Instead of silently flipping stereochemistry and exiting `0`, Dock2MD refuses to write `should_refuse.sdf` and emits a machine-readable `DOCK2MD_OUTCOME:` marker.

→ **[Try Step 1 live in 3D (clean vs. inverted Donepezil)](/playground/reconstruct/)**

---

## Step 2: Build One MD-Ready Protein–Ligand Complex

Merge `receptor.pdb` with pose 1 using `--mode md`. Unlike `--mode auto` (which falls back to heavy-atom visualization when `-l` is absent), `--mode md` requires reference chemistry and refuses if it is missing:

```bash title="Build verified complex PDB"
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --mode md \
  --pose 1 \
  -o output_complex/
```

This writes:

```text
output_complex/
└── donepezil_pose1_complex.pdb   # receptor + chemistry-verified explicit-H ligand
```

To confirm the guard, re-run without `-l` in `--mode md` (with no colocated `donepezil.sdf` beside the `.pdbqt`): Dock2MD stops with exit code `1` rather than writing a bondless complex.

→ **[Try Step 2 live in 3D (complex builder + pocket viewer)](/playground/complex/)**

---

## Step 3: Write and Preflight-Check an Analysis Config

Create `workflow_existing_docking.yaml` to analyse poses 1–3 with pinned **PLIP 3.0.0** and rank them by Vina score (`60%`) and hydrogen-bond count (`40%`):

```yaml title="workflow_existing_docking.yaml"
docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina
pose: 1-3

complex_generation:
  include_hetatm: false
  validate: true

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.60
    hydrogen_bonds:
      weight: 0.40

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
```

Validate the YAML before launching PLIP:

```bash title="Load-time contract check (<1 second)"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
```

```text title="Expected output (exit code 0)"
OK: 'workflow_existing_docking.yaml' is a valid interactions config.
```

If you mistype a key (e.g., `stratgey:`), leave an unedited `A:***` template placeholder active, or name a residue that does not match `receptor.pdb` (such as `A:ALA295` instead of `A:PHE295`), `validate-config` prints `Error: ...`, emits `DOCK2MD_OUTCOME: reported_failure exit_code=1`, and exits `1` before any compute starts.

---

## Step 4: Run Live PLIP 3.0.0 Interactions & Ranking

Execute the validated config:

```bash title="Reconstruct poses 1–3, run PLIP 3.0.0, rank, and record provenance"
dock2md interactions --config workflow_existing_docking.yaml
```

```text title="Resulting output directory"
output/
├── complexes/
│   ├── donepezil_pose1_complex.pdb
│   ├── donepezil_pose2_complex.pdb
│   └── donepezil_pose3_complex.pdb
├── interactions.csv              # one row per PLIP contact (type, residue, distance, angle)
├── interactions.summary.csv      # one row per pose (status, score, contact count, failure stage)
├── interactions.coordinates.csv  # 3D contact coordinates for viewers and pharmacophores
├── final_ranking.csv             # compound ranking + per-metric values
├── run_manifest.json             # machine-readable funnel counts, config, and dependency versions
├── PROVENANCE.md                 # human-readable Methods summary
└── CITATION.txt                  # invoked tools, detected versions, and project homepages
```

→ **[Try Steps 3–4 live in 3D (GUI ranking configurator + live PLIP 3.0.0 up to 150 poses)](/playground/existing-docking/)**

---

## Where to Go Next

- **Understand the safety model:** Read [Authority Separation & Gates](/concepts/authority-separation/) (3-minute read) and [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
- **Run full docking + library screening:** Go to [Full Screening & ML Dataset Export](/workflows/full-screening/).
- **Take a verified complex into GROMACS MD:** Follow [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/), or run the bundled T4 Lysozyme example (`dock2md md run examples/protein-ligand-basic/amber/project.yaml`).
