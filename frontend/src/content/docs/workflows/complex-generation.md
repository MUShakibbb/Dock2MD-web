---
title: Complex Generation
description: Build verified protein-ligand complexes from 8 docking/pose formats using dock2md build and dock2md batch.
---

`dock2md build` combines one receptor structure with one docking output file (supporting single or multiple poses), and `dock2md batch` processes an entire directory of docking files while logging per-compound outcomes.

## Supported Pose Formats (`--engine`)

| Engine Flag | Format | Reference (`-l`) Required for `--mode md`? |
|---|---|---|
| `vina` (default) | AutoDock Vina `.pdbqt` | **Yes** (PDBQT lacks bond orders) |
| `smina` | Smina `.pdbqt` | **Yes** |
| `gnina` | GNINA `.pdbqt` (`--gnina-score cnnscore\|cnnaffinity\|minimizedaffinity`) | **Yes** |
| `autodock4` | AutoDock4 `.dlg` (ranked by free energy) | **Yes** |
| `rdock` | rDock / rxDock multi-record `.sd`/`.sdf` | Optional (supply `-l` to enforce stereo gate) |
| `gold` | CCDC GOLD `gold_soln_*.sdf` (read-only) | Optional (supply `-l` to enforce stereo gate) |
| `generic` | Non-docking `.pdb`, `.sdf`, or `.mol2` (pose 1 only) | **Yes** for `.pdb` |
| `glide` | Schrödinger Glide `_pv.maegz` (multi-compound container) | Use `dock2md interactions` / `screen` |

## Modes (`--mode`)

- **`--mode md`:** Requires trustworthy reference chemistry (`-l` or auto-paired `<ID>.sdf` beside the docking file). Refuses loudly if no reference exists; performs full heavy-atom mapping, coordinate transfer, explicit-H MMFF optimization, and stereochemical/H-face gating.
- **`--mode visualization`:** Heavy-atom pose merge for quick inspection without a reference ligand (never recommended for MD parameterization).
- **`--mode auto` (default):** Selects `md` when `-l` is present, otherwise falls back to `visualization`.

## CLI Examples

```bash
# Single verified MD-ready complex (pose 1)
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --mode md \
  --pose 1 \
  -o complexes/

# Preserve crystallographic waters / cofactors / metals (e.g. for water bridges)
dock2md build \
  -r receptor.pdb \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil.sdf \
  --mode md \
  --include-hetatm \
  -o complexes_with_waters/

# Whole directory batch build (poses 1-3 per compound)
dock2md batch \
  -r receptor.pdb \
  -d docking_dir/ \
  -l ligands_dir/ \
  --mode md \
  --pose 1-3 \
  -o complexes_batch/
```

→ **[Run `dock2md build` live in 3D](/playground/complex/)**
