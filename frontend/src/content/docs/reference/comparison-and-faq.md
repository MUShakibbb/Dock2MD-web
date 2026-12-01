---
title: Tool Comparison & FAQ
description: Fair comparison of Dock2MD against Open Babel, Meeko, PoseBusters, StreaMD, BioBB, and AMIA, plus concise answers to practitioner questions.
---

Dock2MD does not replace docking engines, force fields, or general pose validators — it **orchestrates** established tools and enforces fail-loud chemistry, receptor, and provenance contracts across the boundaries between them.

## Tool Comparison Matrix

| Tool | Primary Role | Authority Separation (`-l` Ref vs. Pose XYZ) | Realised 3D Explicit-H Face Gate | Pre-MD Receptor Fault Gates | PLIP Ranking & Creation-Time Provenance |
|---|---|---|---|---|---|
| **Dock2MD (`v0.5.0`/`v0.5.1`)** | End-to-end SBDD CLI (`dock` → `reconstruct` → `PLIP` → `MD` → `ML`) | **Yes** (`reconstruct-ligand`, `build`, `prepare-complex`) | **Yes** (`verify_hydrogen_geometry`) | **Yes** (`190/190` across 10 injected fault classes) | **Yes** (`PLIP 3.0.0` pinned + `run_manifest.json` + SHA-256) |
| **Open Babel (`obabel`)** | General format conversion | No (infers bonds from 3D geometry; pH rules can overwrite reference) | No | No | No |
| **Meeko (`mk_export`)** | AutoDock PDBQT prep & export | Partial (relies on Meeko-authored PDBQT metadata; fails on raw/Open Babel PDBQTs) | No | No | No |
| **PoseBusters (`0.6.5`)** | Standalone pose physical-plausibility validator | Needs adapter + template for `.pdbqt` (`743/743` raw PDBQTs fail to load) | Default `ignore_hydrogens=True` misses `0/96` H-flips; `False` has 26% control FPs | Ligand-only checks (misses backbone gaps, `MSE`, metals) | No |
| **StreaMD (`0.6.1`)** | Automated docking → GROMACS MD pipeline | No native reference-vs-pose stereo gate | No | Silently passes `5/10` injected fault classes (`NEG-001`, `NEG-003`, `NEG-004`, `X1`, `X2`) | No |
| **BioBB (`biobb_md` / `biobb_amber`)** | Modular engine-native Python workflow wrappers | No built-in PDBQT reference-vs-pose stereo gate | No | Passes raw `.mdp` / AMBER keys directly to engine tools | Workflow-orchestrator dependent |
| **AMIA (`2026`)** | Protein-variant mutagenesis & post-MD trajectory analysis | No (uses `obabel` SMILES→PDBQT; MD run externally via CHARMM-GUI/GROMACS) | No | No | Variant contacts / ΔΔG focus |

*(Comparison reflects Dock2MD's pinned `v0.5.0` benchmark and source-code audits; see [Benchmarks & Citation](/reference/benchmarks/).)*

---

## Frequently Asked Questions

### Why not write a short RDKit + PoseBusters script instead?
For checking one `.sdf` file, a hardened RDKit InChI script (`M2'`) or template-adapted PoseBusters catches `>99%` of heavy-atom inversions — Dock2MD's own benchmarks document that. Dock2MD covers the full pipeline boundary: native `.pdbqt`/`.dlg` handling, explicit stereogenic-H face checks, load-time YAML/residue checks, pre-MD receptor/clash/metal/gap gates, pinned PLIP 3.0.0 ranking, crash-safe GROMACS resume, and creation-time provenance in one tested CLI.

### Why doesn't Dock2MD protonate ligands automatically at pH 7.4?
Rule-based pH assignment routinely disagrees with active-site microstates. Dock2MD preserves the exact protonation state and formal charge of your `-l` reference so parameterization never mutates chemistry silently — prepare target microstates upstream (`dimorphite_dl`, Epik, QUACPAC).

### Can I use Dock2MD if I already docked everything in Vina, GNINA, Glide, or GOLD?
Yes — you never have to re-dock. Use `dock2md interactions --config workflow_existing_docking.yaml`, `dock2md build`, or `dock2md reconstruct-ligand` directly on your existing pose files, or test them in [Playground 3](/playground/existing-docking/).

### Does Dock2MD prepare receptors (missing loops, protonation, altlocs)?
No, by design. Prepare receptors upstream (Protein Preparation Wizard, PDBFixer, ChimeraX Dock Prep — watch ChimeraX's `delIons: true` and `delAltLocs: true` defaults). Dock2MD refuses backbone gaps and logs altloc `A` selection transparently.

### Why did bare `dock2md doctor` exit with code `1`?
By default (`--profile all`), `doctor` checks all five docking engines and both GROMACS and OpenMM. Pass `--profile docking`, `--profile md-gromacs`, or `--profile md-openmm` so the exit code gates only on your active stack.

### Does Dock2MD improve virtual-screening AUC over standalone docking?
Not claimed. Across 20 evaluable DEKOIS 2.0 targets, untuned interaction blending gave no Bonferroni-significant enrichment gain over standalone docking/ECFP4. Dock2MD delivers transparent, constraint-driven active-site triage — not black-box rescoring superiority.

### Are uploaded structures stored by the web playgrounds?
No. Every browser playground job runs inside an ephemeral `tempfile.TemporaryDirectory` deleted as soon as the request or async job expires; no uploaded molecules, SMILES, or CSVs are persisted.

## Next Steps

- Inspect all benchmark tables, Zenodo archives, and citation metadata in [Benchmarks & Citation](/reference/benchmarks/).
- Check exact boundaries in [Scope & Honest Limits](/concepts/scope-and-limits/).
