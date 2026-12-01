---
title: Ligand Reconstruction
description: Restore bond orders, formal charges, and verified explicit hydrogens onto docked or crystal poses with reconstruct-ligand and prepare-complex.
---

Use **`dock2md reconstruct-ligand`** to export a standalone, MD-ready explicit-H ligand for **ACPYPE / AmberTools (GAFF2)**, **CGenFF**, **CHARMM-GUI Ligand Reader**, **OpenFF**, **GROMACS**, or **OpenMM** — or **`dock2md prepare-complex`** to write the prepared complex PDB and matching ligand together.

→ Try it live in 3D in the **[Ligand Reconstruction Playground](/playground/reconstruct/)** or run **Stage 4b (`reconstruct-ligand`)** in [Google Colab](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb).

## Inputs & Outputs

| Role | Flag | Accepted Formats & Notes |
|---|---|---|
| **Pose source** *(pick one)* | `-d` / `--pose-file` **or** `-c` / `--complex` | `-d`: `.pdbqt`, `.sdf`/`.sd`, `.mol`, `.mol2`, `.pdb`, `.dlg` (no receptor needed). `-c`: bound protein–ligand `.pdb` |
| **Reference chemistry** | `-l` / `--reference-ligand` | `.sdf`, `.mol`, `.mol2` (including Tripos `@<TRIPOS>UNITY_ATOM_ATTR` formal charges & SYBYL `O.co2` resonance), or Meeko `.pdbqt` with `REMARK SMILES` |
| **Output file** | `-o` / `--output` | `.sdf` *(recommended — keeps bond orders & formal charges)*, `.mol`, or `.pdb` *(inspection only)* |

---

## Recipe 1: Reconstruct From a Docked Pose File

```bash title="Restore pose 2 from a multi-pose Vina PDBQT"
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

## Recipe 2: Reconstruct From a Bound Complex PDB

```bash title="Option A — standalone ligand for external parameterization"
dock2md reconstruct-ligand \
  -c 4EY7_complex.pdb \
  -l references/donepezil_ref.sdf \
  -o donepezil_reconstructed.sdf
```

```bash title="Option B — prepared complex PDB + identical ligand SDF"
dock2md prepare-complex \
  -c 4EY7_complex.pdb \
  -l references/donepezil_ref.sdf \
  -o 4EY7_prepared.pdb \
  --write-ligand donepezil_for_param.sdf
```

:::note[Overwrite behavior]
Both `reconstruct-ligand` and `prepare-complex` overwrite `-o` directly — neither accepts `--overwrite`. Passing `--write-ligand` guarantees that the SDF you parameterize matches the ligand written into the complex PDB.
:::

---

## Tuning Knobs

| Flag | Default | Effect |
|---|---|---|
| `--pose N` | `1` | 1-based pose index for `-d` multi-pose files (refused with `-c`) |
| `--engine NAME` | `auto` | Force pose parser on `-d`: `auto`, `vina`, `smina`, `gnina`, `autodock4`, `rdock`, `gold`, `generic` (refused with `-c`) |
| `--ligand-resname ID` | Auto-detect | Override ligand selection in `-c`: bare resname (`E20`) or `CHAIN:RESNAME:RESNUM` (`A:E20:604`; refused with `-d`) |
| `--write-ligand PATH` | None | (`prepare-complex` only) Write the matching explicit-H ligand `.sdf`/`.mol` alongside the complex PDB |

## What Refuses Loudly

| Exception | Cause | Fix |
|---|---|---|
| `ChiralInversionError` | 3D pose coordinates invert a declared `R/S` centre or `E/Z` bond | Verify pose and `-l` share the same stereoisomer |
| `StereochemicalAmbiguityError` | Near-planar stereocentre (`\|v_norm\| < 0.10`) or twisted double bond (`60°–120°`) | Inspect geometry at the named atoms; discard distorted poses |
| `CoordinateTransferError` | Explicit H `< 1.6 Å` from a non-bonded heavy atom, or X–H length outside `0.9 Å` to `max(1.45, r_cov(parent) + 0.31 + 0.25) Å` | Inspect heavy-atom clash or geometry at the named parent atom |
| `MissingHeavyAtomError` / `AtomMismatchError` | Heavy-atom count/connectivity mismatch, multi-fragment salt, or empty bond block in `-l` | Supply a single-fragment, chemically complete reference |
| `LigandAdmissibilityError` | Covalent `LINK`/`CONECT` or unrecorded covalent contact (`d < 1.15 × Σr_cov`), multiple `MODEL`s, or ligand `altLoc`s in `-c` | Exclude covalent adducts, split multi-model PDBs, or pick one conformer |
| `ComplexPreparationError` | Zero or multiple HETATM ligand candidates in `-c`, unsupported `-o` suffix, or mismatched `-c`/`-d` flags | Pass `--ligand-resname A:RES:NUM`, use `.sdf`/`.mol`/`.pdb`, and match flags to input mode |

## Next Steps

- Merge a separate receptor with docked poses in [Complex Generation](/workflows/complex-generation/).
- Review the stereochemical and explicit-H gate rules in [Authority Separation & Gates](/concepts/authority-separation/).
