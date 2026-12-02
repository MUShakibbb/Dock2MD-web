---
title: Complex Generation
description: Merge a prepared receptor with docked poses from 8 formats into verified MD-ready complexes using dock2md build and batch.
---

Use **`dock2md build`** for one compound or **`dock2md batch`** for an entire docking folder with per-compound fault isolation. The verified `_complex.pdb` files feed directly into **GROMACS** (`dock2md md run` / `pdb2gmx`), **CHARMM-GUI Solution Builder**, **OpenMM**, **PLIP / ProLIF / Discovery Studio**, and **PyMOL / ChimeraX**.

→ Try both single (`dock2md build`) and **Bulk** (`dock2md batch`, up to 60 files / 100 complexes / 25 MB) live in 3D in the **[Complex Generation Playground](/playground/complex/)**.

## Inputs & Outputs

| Role | `build` Flag | `batch` Flag | Notes |
|---|---|---|---|
| **Prepared receptor** | `-r` / `--receptor` | `-r` / `--receptor` *(or `--project-dir`)* | `.pdb` or `.pdbqt`, consumed unchanged |
| **Docking pose(s)** | `-d` / `--docking` *(single file; dir for `gold`)* | `-d` / `--docking-dir` *(dir, or single Glide `_pv.maegz`)* | Format declared via `--engine` (never auto-detected) |
| **Reference ligand(s)** | `-l` / `--ligand` *(single `.sdf`/`.mol2`)* | `-l` / `--ligand-dir` *(recursive `<ID>.sdf`/`.mol2` folder)* | Required for `--mode md` on bond-lossy formats; auto-paired from `dock` output |

---

## Recipe 1: Build One MD-Ready Complex (`build`)

```bash title="Merge receptor + Vina pose 1 + reference SDF in strict MD mode"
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
`dock2md dock -o dock_out/` writes `poses/` and 3D references in `ligands/`. Run `dock2md batch -r receptor.pdb -d dock_out/poses --mode md -o complexes/` without `-l` to auto-pair each `<ID>.sdf`.
:::

```text title="Outputs (ComplexWriter — refuses/skips existing files unless --overwrite)"
complexes/donepezil_pose1_complex.pdb      # --mode md suffix: _complex.pdb
complexes_batch/compound_a_pose1_visual.pdb  # --mode visualization suffix: _visual.pdb
```

---

## Supported Pose Formats (`--engine`)

| `--engine` | Format | `-l` Required in `--mode md`? | Scope |
|---|---|---|---|
| `vina` *(default)*, `smina`, `gnina` | PDBQT (`gnina` ranked via `--gnina-score`) | **Yes** | `build` & `batch` |
| `autodock4` | `.dlg` (GA runs ranked by free energy) | **Yes** | `build` & `batch` |
| `rdock` | Multi-record `.sd`/`.sdf` | Optional *(pass `-l` for stereo gate)* | `build` & `batch` |
| `gold` | `gold_soln_*.sdf` (1 pose/file) | Optional *(pass `-l` for stereo gate)* | `build`: solution dir; `batch`: parent dir |
| `generic` | Non-docking `.pdb`, `.sdf`, `.mol2` (pose 1 only) | **Yes** for `.pdb` | `build` & `batch` only (no score) |
| `glide` | Multi-compound `_pv.maegz` container | Optional *(native Maestro chemistry)* | **`batch` / `interactions` / `screen` only** |

## Tuning Knobs

| Flag | Default | Effect |
|---|---|---|
| `--mode` | `auto` | `md` (strict reference chemistry + stereo/H gates), `visualization` (heavy-atom merge), or `auto` (`md` when `-l` exists) |
| `--pose` | `1` | 1-based pose index (`1`), range (`1-3`), or list (`1,3-5`) |
| `--include-hetatm` | Off | Keep receptor waters/metals/cofactors (needed for PLIP `water_bridge` / `metal_complex`) |
| `--gnina-score` | `cnnscore` | (`--engine gnina`) Pose rank term: `cnnscore`, `cnnaffinity`, or `minimizedaffinity` |
| `--ligand-resname` | Auto-detect | (`--engine generic` `.pdb`) Explicit residue or `CHAIN:RESNAME:RESNUM` |
| `--overwrite` | Off | Replace existing outputs instead of refusing (`build`) or skipping (`batch`) |

<details>
<summary>Companion prep &amp; inspection commands (detect-ligand, expand-assembly, compare, batch --project-dir)</summary>

```bash title="Inspect ligand auto-detection and excluded HETATM records"
dock2md detect-ligand 4EY7_complex.pdb
# Override if multiple ligands survive: --ligand-resname A:E20:604
```

```bash title="Reconstruct a biological unit from REMARK 350 BIOMT operators (unique chain IDs)"
dock2md expand-assembly -r entry.pdb -o assembly.pdb --assembly-id 1 --keep-chains A,B
```

```bash title="Heavy-atom ligand RMSD between two finished complex PDBs (NOT symmetry-corrected)"
dock2md compare ref_complex.pdb target_complex.pdb
# Upper bound for symmetric ligands — use `dock2md validate-docking` for symmetry-corrected RMSD.
```

```bash title="Auto-discover receptor, docking folder, and ligands folder inside a project"
dock2md batch --project-dir my_project/ --mode md -o complexes/
```

</details>

## What Refuses Loudly

| Refusal / Exception | Cause | Fix |
|---|---|---|
| Missing reference in `--mode md` | Bond-lossy pose (`.pdbqt`/`.dlg`/`.pdb`) lacks `-l` and colocated `<ID>.sdf` | Pass `-l reference.sdf` (or `-l ligands_dir/` for `batch`) |
| `BuildConfigError` on `--engine glide` | Glide `_pv.maegz` is a multi-compound container | Use `dock2md batch` or `dock2md interactions` |
| `AmbiguousLigandMatchError` / `DuplicateCompoundIdentityError` | Two files normalize to the same compound ID (e.g. `cmpd.sdf` & `cmpd.mol2`) | Keep one reference per compound ID |
| `batch` exits `1` | Zero complexes built (e.g. single file passed to `batch -l` instead of a folder) | Point `-l` at a directory matching normalized docking stems |

## Next Steps

- Score poses by active-site contacts without saving complexes in [Existing-Docking Analysis & PLIP Ranking](/workflows/existing-docking/).
- Take a verified complex into simulation in [Molecular Dynamics & Google Colab](/workflows/molecular-dynamics/).
