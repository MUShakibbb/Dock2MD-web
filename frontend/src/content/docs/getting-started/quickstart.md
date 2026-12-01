---
title: Quick Start
description: Take a bond-lossy Vina PDBQT pose to a chemistry-verified complex, preflight-checked YAML, and PLIP 3.0.0 ranking in four commands.
---

Take one Acetylcholinesterase (`4EY7`) + Donepezil `.pdbqt` pose through four commands: **reconstruct the ligand**, **build an MD-ready complex**, **validate the YAML**, and **run PLIP 3.0.0 ranking**.

## How to Run This Guide

- **Browser (zero install):** Run Step 1 ([`/playground/reconstruct/`](/playground/reconstruct/)), Step 2 ([`/playground/complex/`](/playground/complex/)), or Steps 3–4 ([`/playground/existing-docking/`](/playground/existing-docking/)) live in 3D.
- **Google Colab (free GPU):** Launch [`colab/dock2md.ipynb`](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb) for form-driven docking, GNINA GPU rescoring, PLIP ranking, and short GROMACS or experimental OpenMM MD.
- **Local CLI (Conda):** Install via the [Installation Guide](/getting-started/installation/) (`conda env create -f environment.yml && conda activate dock2md && pip install -e . --no-deps`), or try the [bundled repository examples](#try-bundled-repository-examples).

```text title="Starting workspace (4EY7 + 9 Vina poses, top pose -11.8 kcal/mol)"
ache_quickstart/
├── receptor.pdb                # prepared protein (4,997 ATOM records)
├── docking/donepezil.pdbqt     # 9 docked poses (bond-order-lossy PDBQT)
└── ligands/
    ├── donepezil.sdf           # chemistry authority: (R)-Donepezil (57 atoms, 28 heavy)
    └── donepezil_inverted.sdf  # opposite (S)-enantiomer (for Step 1b refusal test)
```

---

## Step 1: Reconstruct the Ligand & Verify the Stereo Gate

Combine the docked coordinates (`-d`) with reference chemistry (`-l`) to restore bond orders, formal charges, and explicit hydrogens:

```bash title="Reconstruct pose 1 from a multi-pose PDBQT"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --pose 1 \
  -o donepezil_pose1.sdf
```

```text title="Output (exit code 0)"
Reconstructed ligand written to: donepezil_pose1.sdf
  pose: 1 of 9
  atoms: 57 (28 heavy)
  net formal charge: +0
```

:::tip[Where `donepezil_pose1.sdf` is used]
Feed this chemistry-complete, MD-ready `.sdf` directly into ligand parameterization tools—**ACPYPE / AmberTools (GAFF2)**, **CGenFF / ParamChem**, **CHARMM-GUI Ligand Reader**, or **OpenFF Toolkit**—without re-inferring bond orders from coordinates.
:::

### Verify the fail-loud refusal (Step 1b)

Pair the same `(R)`-Donepezil coordinates against the inverted `(S)`-enantiomer reference:

```bash title="Trigger the realised-geometry stereochemistry gate"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_inverted.sdf \
  --pose 1 \
  -o should_refuse.sdf
```

```text title="Stderr (exit code 1 — no file written)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6. The result would declare one stereoisomer while its geometry is another.
...
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

→ **[Try Step 1 live in 3D](/playground/reconstruct/)**

---

## Step 2: Build One MD-Ready Complex

Merge receptor and pose 1 with `--mode md`, which requires reference chemistry and refuses with exit code `1` if it is missing:

```bash title="Build verified complex PDB"
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --mode md \
  --pose 1 \
  -o output_complex/
```

Writes `output_complex/donepezil_pose1_complex.pdb` (receptor + explicit-H, stereo-checked ligand).

:::tip[Where `donepezil_pose1_complex.pdb` is used]
Pass this MD-ready `complex.pdb` straight into **`dock2md md run` / `md prepare` (GROMACS Protocol v1 default, or experimental OpenMM)**, **CHARMM-GUI Solution Builder**, **OpenMM**, or **PLIP 3.0.0** (`interactions --complex-dir`).
:::

→ **[Try Step 2 live in 3D](/playground/complex/)**

---

## Step 3: Preflight-Check an Analysis Config

Save `workflow_existing_docking.yaml` to analyse poses 1–3 with PLIP `3.0.0` and rank by Vina score (`60%`) and hydrogen bonds (`40%`), then check it in under 1 second:

```yaml title="workflow_existing_docking.yaml"
docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/
engine: vina
pose: 1-3
complex_generation: { include_hetatm: false, validate: true }
ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score: { weight: 0.60 }
    hydrogen_bonds: { weight: 0.40 }
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
```

```bash title="Validate YAML before launching PLIP"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
# OK: 'workflow_existing_docking.yaml' is a valid interactions config.
```

Typos, unedited `A:***` placeholders, or mismatched residue names exit `1` (`DOCK2MD_OUTCOME: reported_failure exit_code=1`) before compute starts.

---

## Step 4: Run Live PLIP 3.0.0 Interactions & Ranking

```bash title="Reconstruct poses 1–3, run PLIP 3.0.0, rank, and record provenance"
dock2md interactions --config workflow_existing_docking.yaml
```

```text title="Output directory"
output/
├── complexes/donepezil_pose{1,2,3}_complex.pdb
├── interactions.csv              # per-contact PLIP table (type, residue, distance, angle)
├── interactions.summary.csv      # per-pose status, docking score, contact counts
├── interactions.coordinates.csv  # 3D contact coordinates for viewers/pharmacophores
├── final_ranking.csv             # compound ranking + per-metric values
├── run_manifest.json             # funnel counts, config, dependency versions
├── PROVENANCE.md                 # Methods summary
└── CITATION.txt                  # invoked tools and detected versions
```

→ **[Try Steps 3–4 live in 3D](/playground/existing-docking/)**

---

## Try Bundled Repository Examples

The `examples/` directory ships in the **git repository** and **source archive (`dock2md-0.5.1.tar.gz`)**—not in a built wheel. Run from the repository root:

| Example | Command | Notes |
|---|---|---|
| **New docking project** | `dock2md init my_project` | Scaffolds `workflow.yaml`, `receptor/`, `ligands/`, `output/`. |
| **Protein–ligand MD (GAFF2, Protocol v1)** | `dock2md md run examples/protein-ligand-basic/amber/project.yaml` | `3HTB` + JZ4; ~17–24 min at 8 CPU threads (`--threads N`, `--resume`). |
| **Protein-only (apo) MD** | `dock2md md run examples/protein-only-apo/project.yaml` | Ligand-free `3HTB` (`system.mode: apo`); RMSD, RMSF, Rg. |
| **Stereo gate demo (<1 min)** | `python examples/stereo-gate-registry-cases/run_example.py --work-dir stereo_gate_demo` | Fetches 12 real PDB conflicts + 2 controls from RCSB; pass a new empty dir. |

<details>
<summary>CHARMM36 / CGenFF example (<code>examples/protein-ligand-basic/charmm/</code>)</summary>

Copy `examples/protein-ligand-basic/charmm/project.yaml.template` to `project.yaml`, supply your own CGenFF `.str`/`.mol2` (`app.cgenff.com`), CHARMM36 port `ff_dir`, and Lemkul-Lab `cgenff_charmm2gmx.py`, then run `dock2md md run examples/protein-ligand-basic/charmm/project.yaml`.

</details>

---

**Next:** [Authority Separation & Gates](/concepts/authority-separation/) · [Full Screening & Dataset Export](/workflows/full-screening/) · [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/)
