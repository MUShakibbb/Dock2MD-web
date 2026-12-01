---
title: Convert AutoDock Vina PDBQT to SDF Without Losing Bond Orders or Stereochemistry
description: Hands-on lab restoring full chemistry onto docked PDBQT poses with authority separation, element-aware H checks, and a live stereochemical refusal test.
---

**Goal:** `docked .pdbqt / .pdb + reference .sdf → verified MD-ready .sdf`

Use the reconstructed `.sdf` directly as ligand input for **ACPYPE / AmberTools GAFF2**, **CGenFF**, **CHARMM-GUI Ligand Reader**, **OpenFF**, **GROMACS / OpenMM**, QM / MM-GBSA / FEP calculations, and stereochemical auditing — preventing the silent bond-order, formal-charge, chirality, and wrong-face-H corruption that `obabel` passes with exit `0`.

:::tip[Zero-install options]
Test both clean and inverted Donepezil poses in 3D via **[Playground 1: Ligand Reconstruction](/playground/reconstruct/)**, or run standalone **Stage 4b** (`reconstruct-ligand`) in **[Google Colab (`colab/dock2md.ipynb`)](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb)**.
:::

## Prerequisites

- Verified environment (`dock2md doctor --profile docking`)
- Docked pose file (`docking/donepezil.pdbqt`, 9 Vina poses) — or a merged complex (`-c complex.pdb`)
- Pre-docking reference (`ligands/donepezil_ref.sdf`) carrying your exact protonation state and `(R)`-stereochemistry *(prepare microstates upstream with `dimorphite_dl`, Epik, or QUACPAC; Dock2MD never guesses pH or tautomers)*

---

## Step 1: Reconstruct Pose 1 With Authority Separation

Coordinates come strictly from `-d` (`--pose-file`); bond orders, formal charges, protonation, and declared stereochemistry come strictly from `-l`:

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

Dock2MD maps heavy atoms onto the reference graph, copies docked coordinates, rebuilds and MMFF-optimizes explicit hydrogens with heavy atoms fixed, and verifies realised 3D `R/S` + `E/Z` stereo plus element-aware X–H geometry (`0.9 Å` to `max(1.45, r_cov(parent) + 0.31 + 0.25) Å`, and `≥ 1.6 Å` from non-bonded heavy atoms).

*(Starting from a co-crystal or complex PDB? Replace `-d ... --pose 1` with `-c complex.pdb`. Avoid blind `obabel docking/donepezil.pdbqt -O unsafe.sdf -h`, which infers bond orders and hydrogens from distorted docked lengths and exits `0`.)*

## Step 2: Trigger a Fail-Loud Stereochemical Refusal

Pair the same `(R)`-Donepezil pose against an `(S)`-enantiomer reference (`donepezil_inverted.sdf`):

```bash title="Verify refusal on stereochemical contradiction"
dock2md reconstruct-ligand \
  -d docking/donepezil.pdbqt \
  -l ligands/donepezil_inverted.sdf \
  --pose 1 \
  -o should_refuse.sdf
```

```text title="Expected stderr (exit code 1 — no file written)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6. The result would declare one stereoisomer while its geometry is another.
...
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

## Step 3: Verify 3D Stereochemistry in RDKit (Optional)

Confirm realised 3D chirality and formal charge before parameterization:

```bash title="Quick 3D stereo & charge check"
python -c "
from rdkit import Chem
mol = Chem.SDMolSupplier('donepezil_pose1.sdf', removeHs=False)[0]
Chem.AssignStereochemistryFrom3D(mol)
print('atoms:', mol.GetNumAtoms(), 'charge:', Chem.GetFormalCharge(mol))
print('chiral:', Chem.FindMolChiralCenters(mol, includeUnassigned=True))
"
```

<details>
<summary><strong>Optional: 1-Minute Live Benchmark Demo on 12 Real wwPDB Inversions</strong></summary>

Run the bundled script against 12 real RCSB PDB deposits whose coordinates contradict their wwPDB CCD ideal stereochemistry (7 tetrahedral inversions, 4 `E/Z` flips, 1 ambiguous twisted double bond) plus 2 clean controls:

```bash title="Run live wwPDB stereo-gate demo (~45 s; requires network, gemmi, rdkit, pyyaml)"
python examples/stereo-gate-registry-cases/run_example.py \
  --work-dir stereo_demo_out
```

- Pass `--dock2md "python -m dock2md"` if `dock2md` is not on `PATH`.
- Prints a side-by-side table of coordinate-perceived stereochemistry vs. `dock2md build --mode md` (`11` `ChiralInversionError`, `1` `StereochemicalAmbiguityError`, `2` controls built) and writes SHA-256 download provenance to `stereo_demo_out/downloads.json`.

</details>

## Next Steps

- Assemble a receptor complex and run GROMACS MD in [Docking Pose to GROMACS MD](/tutorials/docking-to-gromacs-md/).
- Review gate thresholds and failure contracts in [Authority Separation & Gates](/concepts/authority-separation/).
