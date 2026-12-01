---
title: Authority Separation & Realised-Geometry Gates
description: How Dock2MD separates docked coordinates from reference chemistry and verifies realised 3D geometry before writing MD-ready files.
---

Docking formats such as `.pdbqt` preserve 3D heavy-atom coordinates but discard bond orders, formal charges, and stereochemistry. Dock2MD enforces strict **authority separation**—reading 3D coordinates solely from the pose and molecular chemistry solely from your reference—so downstream ACPYPE/GAFF2, CGenFF, CHARMM-GUI, OpenFF, GROMACS/OpenMM, and PLIP 3.0.0 runs receive verified, MD-ready ligands (`.sdf`) and complexes (`.pdb`).

## The Two-Authority Model

```text title="Authority separation (fail-loud) vs. geometry guessing"
  Coordinate Authority                    Chemistry Authority
  Pose (.pdbqt / .pdb / .dlg)             Reference (-l .sdf / .mol / .mol2)
   · 3D heavy-atom (x, y, z)               · bond graph & bond orders
   · never decides bond orders             · formal charge & exact microstate
   · never decides charge or stereo        · declared R/S and E/Z stereo
                 │                                       │
                 └───────────────────┬───────────────────┘
                                     ▼
              1. Connectivity-first heavy-atom mapping (AtomMapper)
              2. Coordinate transfer + explicit-H rebuild & restrained MMFF
              3. Realised-3D gates (R/S, E/Z, explicit-H face & X–H length)
                                     │
                       ┌─────────────┴─────────────┐
                       ▼                           ▼
                 PASS (exit 0)              CONTRADICTION (exit 1)
            MD-ready .sdf / .pdb         typed refusal, nothing written
```

| Authority | Source | Controls | Never Controls |
|---|---|---|---|
| **Coordinate** | Pose (`-d` `.pdbqt`/`.dlg`/`.sdf` or `-c` `.pdb`) | 3D heavy-atom `(x, y, z)` positions | Bond orders, aromaticity, formal charge, protonation, stereo tags |
| **Chemistry** | Reference (`-l` `.sdf`/`.mol`/`.mol2`, or Meeko `.pdbqt` with `REMARK SMILES`) | Connectivity, bond orders, formal charges, exact microstate, declared `R/S` & `E/Z` | Docked 3D coordinates |

## Realised-Geometry Gates

Every gate judges the **actual 3D coordinates about to be written to disk**, never metadata tags alone.

| Gate | Exact Condition Checked | Refusal Exception |
|---|---|---|
| **Tetrahedral `R/S` & `E/Z`** | Realised 3D geometry contradicts any declared stereocentre or `E/Z` double bond (up to graph symmetry) | `ChiralInversionError` |
| **Stereochemical ambiguity** | Near-planar tetrahedral centre (`\|v_norm\| < 0.10`) or twisted double bond (`60° < \|torsion\| < 120°`) | `StereochemicalAmbiguityError` |
| **Explicit-H face & bond length** | Any explicit H `< 1.6 Å` from a non-bonded heavy atom (wrong-face tripod), or X–H length outside `0.9 Å < length < max(1.45, r_cov(parent) + 0.31 + 0.25) Å` | `CoordinateTransferError` |

The element-aware upper bound keeps the `1.45 Å` floor for C/N/O/S–H while accommodating valid heavier-element bonds such as selenol `Se–H`.

:::note[Why explicit-H geometry must be verified]
Heavy-atom stereo checks and default PoseBusters (`ignore_hydrogens=True`) strip hydrogens before scoring geometry, missing wrong-face explicit hydrogens placed inside a tetrahedral tripod. Enforcing explicit-H geometry eliminated wrong-face hydrogens (`0/4,183` DEKOIS Vina builds; `0/447` wwPDB builds) while refusing `3,026/3,026` synthetic stereochemical inversions. See [Benchmarks & Citation](/reference/benchmarks/).
:::

<details>
<summary>Reference intake, connectivity mapping & pre-3D guards</summary>

- **Connectivity-first mapping (`AtomMapper`):** Synthetic element-plus-index names (such as `C5` from nameless SDF files) are never trusted as identity evidence; heavy atoms match by perceived molecular connectivity and graph isomorphism instead. If a name match contradicts reference connectivity, Dock2MD discards names and falls back to graph matching (`MissingHeavyAtomError` / `AtomMismatchError` on structural mismatch).
- **Single-fragment, bonded references:** Multi-fragment references (salts, counter-ions) and references with empty or missing bond blocks are refused (`LigandDetectionError`), preventing bondless files from matching arbitrary heavy-atom arrangements.
- **Tripos MOL2 formal charges & resonance:** `.mol2` references preserve `@<TRIPOS>UNITY_ATOM_ATTR` formal charges and SYBYL `O.co2` carboxylate resonance bonds rather than letting RDKit's default reader neutralize or drop them.
- **Restrained hydrogen optimization:** Explicit hydrogens are rebuilt geometrically from mapped heavy atoms (preserving prochiral `CH2`/`NH2` side assignments) and relaxed with heavy-atom-fixed MMFF94; UFF fallback is refused on bonded alkaline-earth, transition, and post-transition metals.
- **Opt-in undefined-stereo refusal:** Pass `--undefined-stereo refuse` (or `undefined_stereo: refuse` in workflow or ChEMBL YAML; default `warn`) to halt with `LigandPreparationError` before ETKDG 3D conformer embedding whenever SMILES or 2D inputs contain unspecified chiral centres or `E/Z` double bonds.

</details>

:::caution[Native-chemistry formats without `-l`]
Poses from `rDock`/`rxDock` or `GOLD` carry native bond tables; building them **without** `-l` skips atom mapping, coordinate transfer, and the stereochemical gate (only hydrogen optimization runs, since stereo is read from the pose itself). Always pass the docked molecule via `-l` to enforce the gate.
:::

## Next Steps

- Try an inverted enantiomer live in [Workbench 1: Ligand Reconstruction](/playground/reconstruct/) or assemble a complex in [Workbench 2: Complex Generation](/playground/complex/).
- See how refusals and provenance artifacts are structured for scripts in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
