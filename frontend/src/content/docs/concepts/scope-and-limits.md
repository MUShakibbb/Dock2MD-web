---
title: Scope & Honest Limits
description: Explicit boundaries of what Dock2MD guarantees and what it deliberately leaves to the researcher.
---

Dock2MD documents its scope boundaries upfront rather than silently making undocumented scientific assumptions.

## Explicit Boundaries (`v0.5.0` / `v0.5.1`)

1. **No automated pH/tautomer prediction:** The reconstructed ligand keeps the **exact protonation state and formal charge** of the reference file (`-l`) you supply. Prepare your biologically relevant microstate upstream (e.g., via `dimorphite_dl`, Epik, or OpenEye) before passing `-l`.
2. **Stereochemical gate coverage:** Checks tetrahedral (`R/S`) centres, `E/Z` double bonds, and stereogenic explicit hydrogens on the reference-chemistry path (`-l`). Non-RDKit-SMILES chirality (allenes, P(III), spiro-borates, atropisomers) is outside gate scope.
3. **Native-chemistry engines without `-l`:** Poses from `rDock` or `GOLD` built *without* a separate reference skip atom-mapping and stereo checking because their chemistry is read directly from the pose file. Supply the original docked molecule via `-l` to enforce the stereo gate.
4. **Metal sites, membranes, nucleic acids & covalent ligands:** Metal coordination sites are detected and refused by default (or explicitly acknowledged), not parameterized. Membrane bilayers, nucleic-acid receptors, covalent inhibitors, and binding free-energy calculations (FEP/TI/MM-PBSA) are out of scope.
5. **Open Babel version sensitivity:** Dock2MD pins **`openbabel=3.1.1`** in its Conda environment files (`environment.yml`). Unpinned `3.2.1` builds can diverge structurally from `3.1.1` (`67/627` structural differences observed in audit) and are flagged by `dock2md doctor`.
6. **MD Protocol v1 vs. Experimental v2 & OpenMM:**
   - **MD Protocol v1** (validated, frozen default) uses unrestrained equilibration and evidence-backed cutoffs; every corpus trajectory rests on v1 provenance.
   - **MD Protocol v2** (restrained equilibration) and **OpenMM** backend exist as **experimental** opt-ins and are not default.
7. **Ranking is explainable, not claimed to beat every ML scorer:** Across 20 evaluable DEKOIS 2.0 targets, untuned interaction blending gave no Bonferroni-significant enrichment gain over standalone docking/ECFP4. Dock2MD claims **transparent, auditable, constraint-driven triage** — not superior virtual-screening AUC.
8. **OS Support:** Linux `x86_64` and Windows WSL2 are primary production platforms; native macOS (`arm64`) and native Windows CLI support landed as **experimental** in `v0.5.1` (full GROMACS/ACPYPE/PLIP production MD still targets Linux/WSL2/Colab).
