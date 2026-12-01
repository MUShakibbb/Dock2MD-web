---
title: Convert AutoDock Vina PDBQT to SDF Without Losing Bond Orders or Stereochemistry
description: Hands-on lab comparing geometry-guessing obabel conversion against authority-separated dock2md reconstruct-ligand, including a live stereochemical refusal test.
---

AutoDock Vina, Smina, and GNINA `.pdbqt` files store 3D coordinates and AutoDock atom types, not bond orders or formal charges. In this lab you will restore full chemistry onto a real docked `.pdbqt` pose, verify explicit hydrogens, and intentionally trigger a stereochemical refusal.

:::tip[Run this lab in your browser]
You can execute both the clean and inverted Donepezil cases with 3Dmol.js inspection in **[Playground 1: Ligand Reconstruction](/playground/reconstruct/)**.
:::

## Prerequisites

- Working `dock2md` environment (`dock2md doctor --profile docking`)
- A docked `.pdbqt` pose (`docking/donepezil.pdbqt`, 9 Vina poses)
- Your pre-docking reference `.sdf` (`ligands/donepezil_ref.sdf`, carrying your intended protonation state and `(R)`-stereochemistry)

## Why `obabel` Alone Silently Breaks Docked Ligands

Running a blind format conversion forces Open Babel to infer bond orders and protonation from distorted docked bond lengths:

```bash title="What NOT to do for MD or PLIP inputs"
obabel docking/donepezil.pdbqt -O unsafe_guess.sdf -h
```

Minor docking distortions (`0.05–0.15 Å`) can downgrade aromatic rings, alter formal charges, invert stereocentres, or place explicit hydrogens on the wrong tetrahedral face — yet `obabel`, `ACPYPE`, `PLIP`, and `GROMACS` still exit `0`.

---

## Step 1: Verify Your Reference Microstate

Dock2MD never guesses pH or tautomers; it preserves the exact microstate declared in `-l`. Confirm your reference `.sdf` is single-fragment, has explicit bonds, and carries your desired protonation state (prepare upstream with `dimorphite_dl`, Epik, or QUACPAC if needed).

## Step 2: Reconstruct Pose 1 With Authority Separation

Combine heavy-atom coordinates from `-d` with bond orders, charges, and stereocentres from `-l`:

```bash title="Reconstruct pose 1 from a multi-pose Vina PDBQT"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_ref.sdf \
  --pose 1 \
  -o donepezil_pose1.sdf
```

```text title="Expected output (exit code 0)"
Reconstructed ligand written to: donepezil_pose1.sdf
  pose: 1 of 9
  atoms: 57 (28 heavy)
  net formal charge: +0
```

Behind the scenes, Dock2MD mapped all 28 heavy atoms onto the reference graph, copied the docked coordinates, rebuilt and MMFF-optimized all 29 explicit hydrogens (heavy atoms fixed), and passed both the `R/S`+`E/Z` stereo gate and `verify_hydrogen_geometry`.

*(Starting from a co-crystal or merged complex PDB instead of a `.pdbqt`? Replace `-d ... --pose 1` with `-c complex.pdb`.)*

## Step 3: Trigger the Refusal Gate With an Inverted Enantiomer

Pair the exact same `(R)`-Donepezil 3D pose against an `(S)`-enantiomer reference (`donepezil_inverted.sdf`):

```bash title="Verify fail-loud refusal on stereochemical contradiction"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_inverted.sdf \
  --pose 1 \
  -o should_refuse.sdf
```

```text title="Expected stderr (exit code 1 — no file written)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6. The result would declare one stereoisomer while its geometry is another.

Expected:
  pose geometry matching every declared stereocentre and E/Z bond
Found:
  1 inverted declared stereo element(s)
Suggestion:
  Check that the reference chemistry and the pose are the same stereoisomer. For a crystal structure, compare the deposited ligand's configuration with the CCD definition.
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

## Step 4: Inspect the Reconstructed SDF in RDKit (Optional)

Confirm that realised 3D chirality and explicit hydrogens match your reference before handing `donepezil_pose1.sdf` to ACPYPE, CGenFF, or OpenFF:

```bash title="Quick 3D stereo & charge sanity check"
python -c "
from rdkit import Chem
mol = Chem.SDMolSupplier('donepezil_pose1.sdf', removeHs=False)[0]
Chem.AssignStereochemistryFrom3D(mol)
print('atoms:', mol.GetNumAtoms(), 'charge:', Chem.GetFormalCharge(mol))
print('chiral:', Chem.FindMolChiralCenters(mol, includeUnassigned=True))
"
```

## Next Steps

- Ready to merge this pose with a receptor and run GROMACS MD? Continue to [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/).
- Want exact gate thresholds (`|v_norm| < 0.10`, `60°–120°`, `< 1.6 Å`)? Read [Authority Separation & Gates](/concepts/authority-separation/).
