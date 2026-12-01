---
title: Ligand Reconstruction
description: How-to guide for restoring bond orders, formal charges, and verified explicit hydrogens onto docked or crystal poses with reconstruct-ligand and prepare-complex.
---

Use **`dock2md reconstruct-ligand`** when you need the reconstructed **ligand alone** (for ACPYPE, CGenFF, CHARMM-GUI, or OpenFF), or **`dock2md prepare-complex`** when you already have a bound complex PDB and want both the prepared complex and its matching ligand.

## Prerequisites & Inputs

| Input | Flag | Accepted Formats & Notes |
|---|---|---|
| **Pose source** (pick one) | `-d` / `--pose-file` **or** `-c` / `--complex` | `-d`: `.pdbqt`, `.sdf`/`.sd`, `.mol`, `.mol2`, `.pdb`, `.dlg` (no receptor needed). `-c`: bound protein–ligand `.pdb` |
| **Reference ligand** (chemistry authority) | `-l` / `--reference-ligand` | `.sdf`, `.mol`, `.mol2`, or Meeko `.pdbqt` carrying `REMARK SMILES` — supplies exact bond orders, formal charge, protonation, and stereocentres |
| **Output path** | `-o` / `--output` | `.sdf` (recommended — preserves bond orders and formal charges), `.mol`, or `.pdb` (inspection only) |

---

## Recipe 1: Reconstruct a Ligand Directly From a Docked Pose

```bash title="Extract and chemically restore pose 2 from a multi-pose Vina PDBQT"
dock2md reconstruct-ligand \
  -d poses/donepezil.pdbqt \
  -l references/donepezil_ref.sdf \
  --pose 2 \
  -o donepezil_pose2.sdf
```

```text title="Expected output (exit code 0)"
Reconstructed ligand written to: donepezil_pose2.sdf
  pose: 2 of 9
  atoms: 57 (28 heavy)
  net formal charge: +0
```

## Recipe 2: Reconstruct From a Bound Complex PDB (Ligand Only or Full Complex)

```bash title="Option A — write reconstructed ligand alone from a co-crystal or docked complex"
dock2md reconstruct-ligand \
  -c 4EY7_complex.pdb \
  -l references/donepezil_ref.sdf \
  -o donepezil_reconstructed.sdf
```

```bash title="Option B — write prepared complex PDB AND matching ligand SDF together"
dock2md prepare-complex \
  -c 4EY7_complex.pdb \
  -l references/donepezil_ref.sdf \
  -o 4EY7_prepared.pdb \
  --write-ligand donepezil_for_param.sdf
```

:::note[Overwrite behavior differs]
`prepare-complex` always overwrites `-o` if the file exists (there is no `--overwrite` flag). Using `--write-ligand` guarantees that the ligand you parameterize externally is the exact molecule written into `4EY7_prepared.pdb`.
:::

---

## Outputs

```text title="Artifacts produced"
donepezil_pose2.sdf       # explicit-H 3D SDF: pose heavy-atom XYZ + reference bonds/charge/stereo
4EY7_prepared.pdb         # (prepare-complex) receptor + verified explicit-H ligand
donepezil_for_param.sdf   # (--write-ligand) identical ligand ready for CGenFF / ACPYPE / OpenFF
```

## Common Tuning Knobs

| Flag | Default | Effect |
|---|---|---|
| `--pose N` | `1` | 1-based pose index when reading a multi-pose file with `-d` (refused with `-c`) |
| `--engine NAME` | `auto` | Force parser on `-d`: `auto`, `vina`, `smina`, `gnina`, `autodock4`, `rdock`, `gold`, `generic` (refused with `-c`) |
| `--ligand-resname ID` | Auto-detect | Override auto-detected ligand in `-c`: bare resname (`E20`) or `CHAIN:RESNAME:RESNUM` (`A:E20:604`) |
| `--write-ligand PATH` | None | (`prepare-complex` only) Also write the reconstructed ligand `.sdf`/`.mol` alongside the complex PDB |

---

## What Refuses Loudly & How to Fix It

| Refusal / Exception | Cause | Fix |
|---|---|---|
| `ChiralInversionError` | Realised 3D pose coordinates invert a declared `R/S` stereocentre or `E/Z` double bond | Verify pose and `-l` are the same stereoisomer (or check crystal deposit against its CCD entry) |
| `StereochemicalAmbiguityError` | Near-planar stereocentre (`\|v_norm\| < 0.10`) or twisted double bond (`60°–120°`) | Inspect pose geometry at the named atoms; discard distorted poses |
| `CoordinateTransferError` | Misplaced explicit H (`< 1.6 Å` from non-bonded heavy atom or X–H bond outside `0.9–1.45 Å`) | Inspect heavy-atom clash/geometry at the named parent atom |
| `MissingHeavyAtomError` / `AtomMismatchError` | Pose and reference ligand differ in heavy-atom count or connectivity (or `-l` has multiple fragments / empty bond block) | Supply a single-fragment, chemically complete reference matching the docked compound |
| `ComplexPreparationError` | Multiple/zero HETATM ligand candidates in `-c`, unrecorded covalent contact (`d < 1.15 × Σr_cov` in `prepare-complex`), or incompatible flag (`--pose` with `-c`) | Pass `--ligand-resname A:RES:NUM`, exclude covalent inhibitors, or match flags to `-c` vs. `-d` |

→ **[Test `reconstruct-ligand` live in 3D (clean vs. inverted Donepezil)](/playground/reconstruct/)**

## Next Steps

- Need to merge a separate receptor PDB with one or many docked pose files? Go to [Complex Generation](/workflows/complex-generation/).
- Want the theory behind the stereochemical and explicit-H gates? Read [Authority Separation & Gates](/concepts/authority-separation/).
