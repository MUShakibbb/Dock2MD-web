---
title: Tool Comparison & FAQ
description: Honest comparison of Dock2MD against Open Babel, Meeko, PoseBusters, StreaMD, BioBB, and AMIA, plus answers to common structure-based workflow questions.
---

## How Dock2MD Compares to Related Tools

Dock2MD does **not** try to replace docking engines, force fields, or general geometry validators — it **orchestrates** established tools and enforces **fail-loud chemical, receptor, and provenance contracts** across the boundaries between them.

| Tool / Workflow | Primary Role | Authority Separation (`-l` Ref vs. Pose XYZ) | Realised 3D Explicit-H Face Gate | Pre-MD Receptor Fault Gates | Live PLIP Ranking + Provenance |
|---|---|---|---|---|---|
| **Dock2MD (`v0.5.1`)** | End-to-end SBDD CLI (`dock` → `reconstruct` → `PLIP` → `MD` → `ML`) | **Yes** (`reconstruct-ligand`, `build`, `prepare-complex`) | **Yes** (`verify_hydrogen_geometry`) | **Yes** (`190/190` across 10 injected fault classes) | **Yes** (`PLIP 3.0.0` pinned + `run_manifest.json` + SHA-256) |
| **Open Babel (`obabel`)** | General chemical format conversion | No (infers bond orders from 3D geometry; pH rules overwrite reference) | No | No | No |
| **Meeko (`mk_export`)** | AutoDock PDBQT prep & export | Partial (requires Meeko-authored PDBQT metadata; fails on raw/Open Babel PDBQTs) | No | No | No |
| **PoseBusters (`0.6.5`)** | Standalone pose physical-plausibility validator | Needs adapter + template for `.pdbqt` (`743/743` raw PDBQTs fail to load) | Default `ignore_hydrogens=True` misses `0/96` H-flips; `False` has 26% control FPs | Ligand-only checks (misses backbone gaps / `MSE` / metals) | No |
| **StreaMD (`0.6.1`)** | Automated docking → GROMACS MD pipeline | No native reference-vs-pose stereo gate | No | Silently passes `5/10` injected fault classes (`NEG-001`, `NEG-003`, `NEG-004`, `X1`, `X2`) | No |
| **AMIA (`2026`)** | Protein-variant mutagenesis & post-MD trajectory analysis | No (uses `obabel` SMILES→PDBQT; MD run externally via CHARMM-GUI/GROMACS) | No | No | Variant contacts / ΔΔG focus |

*(Comparison reflects Dock2MD's pinned source-code & benchmark audit in `v0.5.0`; every benchmark driver is publicly archived.)*

---

## Frequently Asked Questions

### Why not just write a 60-line RDKit + PoseBusters script?
For a single stereo check on an `.sdf` file, a hardened RDKit InChI script (`M2'`) or template-adapted PoseBusters catches >99% of heavy-atom inversions — our own benchmarks explicitly document that. Dock2MD exists for the **entire boundary surface**: native `.pdbqt` handling, explicit stereogenic-H face checks, load-time YAML & receptor-residue contracts (`validate-config`), pre-MD receptor/clash/metal/gap gates, pinned PLIP 3.0.0 ranking, crash-safe GROMACS resume, and creation-time SHA-256 provenance in one tested CLI (`7,883` unit/contract tests).

### Why doesn't Dock2MD automatically protonate my ligands at pH 7.4?
Because silent protonation rules frequently disagree with active-site microstates (as shown in our urate oxidase `4N3M` 4 × 100 ns case study and our MD parameterization audit). Dock2MD deliberately preserves the exact protonation state declared in your reference `-l` file so nothing changes behind your back.

### Can I use Dock2MD if I already docked everything in AutoDock Vina, GNINA, Glide, or GOLD?
Yes — use `workflow_existing_docking.yaml` (`dock2md interactions --config workflow_existing_docking.yaml`) or `dock2md build` / `dock2md reconstruct-ligand`. You never have to re-run docking. [Try it live in Playground 3 →](/playground/existing-docking/)

### Are uploaded molecules stored on your web playground server?
No. Every web playground request executes inside an ephemeral temporary directory (`tempfile.TemporaryDirectory`) that is deleted the instant the HTTP response finishes. No user structures, SMILES, or CSVs are logged or persisted on disk.
