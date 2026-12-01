---
title: Complex Generation
description: How-to guide for merging a prepared receptor with docked poses from 8 formats into verified MD-ready complexes using dock2md build and batch.
---

Use **`dock2md build`** to generate complex PDB(s) for **one compound**, or **`dock2md batch`** to process an entire directory of docking outputs with per-compound fault isolation.

## Prerequisites & Inputs

| Input | `build` Flag | `batch` Flag | Notes |
|---|---|---|---|
| **Prepared receptor** | `-r` / `--receptor` | `-r` / `--receptor` (or `--project-dir`) | `.pdb` or `.pdbqt`, consumed unchanged |
| **Docking pose(s)** | `-d` / `--docking` (single file; directory only for `gold`) | `-d` / `--docking-dir` (directory, or single Glide `_pv.maegz`) | Format selected explicitly via `--engine` (never auto-detected) |
| **Reference ligand(s)** | `-l` / `--ligand` (single `.sdf`/`.mol2`) | `-l` / `--ligand-dir` (folder of `<ID>.sdf`/`.mol2`, searched recursively) | Required for `--mode md` on bond-lossy formats (or auto-found beside `dock` output) |

---

## Recipe 1: Build One Verified MD-Ready Complex (`build`)

```bash title="Merge receptor PDB + Vina pose 1 + reference SDF in strict MD mode"
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --mode md \
  --pose 1 \
  -o complexes/
```

## Recipe 2: Build an Entire Docking Folder (`batch`)

```bash title="Process poses 1–3 for every compound in docking_dir/"
dock2md batch \
  -r receptor.pdb \
  -d docking_dir/ \
  -l ligands_dir/ \
  --mode md \
  --pose 1-3 \
  -o complexes_batch/
```

:::tip[Direct hand-off from `dock2md dock`]
`dock2md dock -o dock_out/` writes poses to `dock_out/poses/` and 3D chemistry references to `dock_out/ligands/`. You can run `dock2md batch -r receptor.pdb -d dock_out/poses --mode md -o complexes/` without passing `-l`; Dock2MD auto-pairs each `<ID>.sdf` beside the poses.
:::

---

## Outputs

```text title="Output file naming (ComplexWriter)"
complexes/
└── donepezil_pose1_complex.pdb    # --mode md suffix: _complex.pdb (receptor + explicit-H ligand)

complexes_batch/
├── compound_a_pose1_complex.pdb
├── compound_a_pose2_complex.pdb
└── compound_a_pose3_complex.pdb   # --mode visualization writes _visual.pdb instead
```

Existing files are **not** overwritten by default (`build` refuses; `batch` skips) unless you pass `--overwrite`.

## Supported Pose Formats (`--engine`)

| `--engine` | Format | `-l` Required for `--mode md`? | `build` vs. `batch` Scope |
|---|---|---|---|
| `vina` *(default)* | AutoDock Vina `.pdbqt` | **Yes** | Both |
| `smina` | Smina `.pdbqt` | **Yes** | Both |
| `gnina` | GNINA `.pdbqt` | **Yes** | Both (rank via `--gnina-score`) |
| `autodock4` | AutoDock4 `.dlg` (all GA runs ranked by free energy) | **Yes** | Both |
| `rdock` | rDock / rxDock multi-record `.sd`/`.sdf` | Optional *(pass `-l` for stereo gate)* | Both |
| `gold` | CCDC GOLD `gold_soln_*.sdf` (1 pose per file) | Optional *(pass `-l` for stereo gate)* | `build` takes compound's solution dir; `batch` takes parent dir |
| `generic` | Non-docking `.pdb`, `.sdf`, `.mol2` (pose 1 only) | **Yes** for `.pdb` | Both (`build`/`batch` only; no docking score) |
| `glide` | Schrödinger Glide `_pv.maegz` multi-compound container | Optional *(native Maestro chemistry)* | **`batch` / `interactions` / `screen` only** (refused by `build`) |

## Common Tuning Knobs

| Flag | Default | Effect |
|---|---|---|
| `--mode` | `auto` | `md` (strict reference chemistry + stereo/H gates), `visualization` (heavy-atom merge only), or `auto` (`md` when `-l` exists, else `visualization`) |
| `--pose` | `1` | 1-based single pose (`1`), range (`1-3`), or list (`1,3-5`) |
| `--include-hetatm` | Off | Retain receptor `HETATM` records (waters, cofactors, metals) — required for downstream PLIP `water_bridge` / `metal_complex` detection |
| `--gnina-score` | `cnnscore` | (`--engine gnina` only) Pose ranking term: `cnnscore`, `cnnaffinity`, or `minimizedaffinity` |
| `--ligand-resname` | Auto-detect | (`--engine generic` `.pdb` only) Explicit ligand residue or `CHAIN:RESNAME:RESNUM` |
| `--overwrite` | Off | Replace existing complex PDBs instead of refusing (`build`) or skipping (`batch`) |

---

## What Refuses Loudly & How to Fix It

| Refusal / Exception | Cause | Fix |
|---|---|---|
| Missing reference in `--mode md` | Bond-lossy pose (`.pdbqt`/`.dlg`/`.pdb`) has no `-l` and no colocated `<ID>.sdf` | Pass `-l reference.sdf` (or `-l ligands_dir/` for `batch`) |
| `BuildConfigError` on `--engine glide` | Glide `_pv.maegz` is a multi-compound container | Switch from `dock2md build` to `dock2md batch` or `dock2md interactions` |
| `AmbiguousLigandMatchError` / `DuplicateCompoundIdentityError` | Two files normalize to the same compound ID (e.g. `cmpd.sdf` and `cmpd.mol2`) | Remove the duplicate file so each ID maps 1-to-1 |
| `batch` exits `1` (`reported_failure`) | Zero complexes built across the batch (e.g. passed a single file to `batch -l` instead of a folder) | Check `-l` is a directory matching normalized docking stems (trailing `_out`/`_docked`/`_dock`/`_vina` stripped) |

→ **[Test `dock2md build` live in 3D](/playground/complex/)**

## Next Steps

- Ready to score poses by active-site contacts without storing per-pose complexes? Continue to [Existing-Docking Analysis & PLIP Ranking](/workflows/existing-docking/).
- Taking one verified complex straight into MD? Go to [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
