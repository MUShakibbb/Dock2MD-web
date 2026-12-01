---
title: Authority Separation & Realised-Geometry Gates
description: A 3-minute mental model of how Dock2MD separates pose coordinates from reference chemistry and checks realised 3D geometry before writing to disk.
---

Every structure-based pipeline moves ligands across format boundaries that drop chemical information. A Vina/Smina/GNINA `.pdbqt` keeps 3D coordinates and AutoDock atom types, but discards bond orders, aromaticity, and formal charges.

## Before vs. After: Geometry Guessing vs. Authority Separation

```text title="Without Dock2MD — geometry guessing (silent corruption)"
  docked pose (.pdbqt / .pdb)
          │
          ▼  obabel / unguarded template
  guess bond orders & H from 3D bond lengths
          │
          ▼  no realised-3D stereo or H-face check
  PLIP / ACPYPE / GROMACS ──▶ exit 0 on wrong isomer, charge, or H-face
```

```text title="With Dock2MD — strict authority separation (fail-loud)"
  Coordinate Authority                  Chemistry Authority
  (pose .pdbqt / .pdb / .dlg)           (reference -l .sdf / .mol2)
   • 3D heavy-atom (x, y, z)             • molecular graph & bond orders
   • NEVER decides bond orders           • formal charge & protonation
   • NEVER decides charge/stereo         • declared R/S and E/Z stereo
             │                                     │
             └──────────────┬──────────────────────┘
                            ▼
             1. Heavy-atom graph mapping & coordinate transfer
             2. Explicit-H rebuild + heavy-atom-fixed MMFF optimization
             3. Realised-3D gates (R/S, E/Z, explicit-H face & bond length)
                            │
               ┌────────────┴────────────┐
               ▼                         ▼
         PASS (exit 0)            CONTRADICTION (exit 1)
         write .sdf / .pdb        typed refusal, nothing written
```

## The Two-Authority Contract

| Authority | Source | Controls | Never Controls |
|---|---|---|---|
| **Coordinate Authority** | Pose (`-d` `.pdbqt`/`.dlg`/`.sdf` or `-c` `.pdb`) | 3D heavy-atom `(x, y, z)` positions | Bond orders, aromaticity, formal charge, protonation, stereochemical tags |
| **Chemistry Authority** | Reference ligand (`-l` `.sdf`/`.mol`/`.mol2`, or Meeko `.pdbqt` with `REMARK SMILES`) | Connectivity, bond multiplicities, formal charges, exact microstate, declared `R/S` & `E/Z` | Docked 3D coordinates |

## What Runs Inside the Four-Step Pipeline

1. **Graph mapping:** Maps pose heavy atoms onto the reference molecular graph (atom-name match or substructure isomorphism, handling symmetric automorphisms safely). Missing heavy atoms or element mismatches raise `MissingHeavyAtomError` / `AtomMismatchError`.
2. **Coordinate transfer:** Copies exact heavy-atom `(x, y, z)` coordinates from the pose onto the reference topology.
3. **Explicit-H rebuild & restrained optimization:** Rebuilds explicit hydrogens geometrically on every mapped heavy atom (preserving prochiral `CH2`/`NH2` side assignments from the reference), then optimizes H positions with MMFF while fixing heavy atoms (`UFF` fallback is refused on bonded transition/post-transition/alkaline-earth metals).
4. **Realised-geometry gates:** Checks the **actual 3D coordinates about to be written**, never just metadata tags:

| Gate | Exact Condition Checked (`chemistry.py`) | Refusal Exception |
|---|---|---|
| **Tetrahedral `R/S` & `E/Z` gate** | Realised 3D configuration contradicts any declared chiral centre or `E/Z` double bond (up to graph symmetry) | `ChiralInversionError` |
| **Stereochemical ambiguity gate** | Near-planar tetrahedral centre (`\|v_norm\| < 0.10`) or twisted double bond (`60° < \|torsion\| < 120°`) | `StereochemicalAmbiguityError` |
| **Explicit-H face & bond gate** (`verify_hydrogen_geometry`) | Any explicit H closer than `1.6 Å` to a non-bonded heavy atom (wrong-face H inside the tripod) or X–H bond outside `0.9–1.45 Å` | `CoordinateTransferError` |

:::note[Why the explicit-H face gate matters]
Heavy-atom stereo checks and default PoseBusters (`ignore_hydrogens=True`) strip hydrogens before judging geometry, missing wrong-face explicit hydrogens placed on tetrahedral stereocentres. In Dock2MD's `v0.5.0` audits, enforcing `verify_hydrogen_geometry` cut wrong-face explicit hydrogens to `0.00%` (`0/4,183` DEKOIS Vina builds; `0/447` wwPDB Pop B builds), alongside `3,026 / 3,026` synthetic stereochemical inversions refused. See [Benchmarks & Citation](/reference/benchmarks/) for the full evidence table.
:::

:::caution[Native-chemistry formats without `-l`]
Poses from `rDock`/`rxDock` or `GOLD` carry native bond tables, so building them **without** `-l` skips atom mapping, coordinate transfer, and the stereochemical gate (only hydrogen optimization runs, because stereo is read from the pose itself). Always pass the docked input molecule via `-l` when you want the stereo gate enforced.
:::

## Next Steps

- See how refusals are structured for scripts and AI agents in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
- Test an inverted enantiomer live in [Workbench 1: Ligand Reconstruction](/playground/reconstruct/).
