---
title: Tool Comparison & FAQ
description: Fair comparison of Dock2MD against Open Babel, Meeko, PoseBusters, StreaMD, BioBB, and AMIA, plus concise answers to practitioner questions.
---

Dock2MD does not replace docking engines, force fields, or standalone pose validators — it **orchestrates** them while enforcing fail-loud chemistry, receptor, and provenance contracts across stage boundaries.

## Tool Comparison Matrix

| Tool | Primary Role | Authority Separation (`-l` Ref vs. Pose XYZ) | Realised 3D Explicit-H Face Gate | Pre-MD Receptor Fault Gates | PLIP Ranking & Creation-Time Provenance |
|---|---|---|---|---|---|
| **Dock2MD (`v0.5.0`/`v0.5.1`)** | End-to-end SBDD CLI (`dock` → `reconstruct` → `PLIP` → `MD` → `ML`) | **Yes** (`reconstruct-ligand`, `build`, `prepare-complex`) | **Yes** (`verify_hydrogen_geometry`) | **Yes** (`190/190` across 10 injected fault classes) | **Yes** (`PLIP 3.0.0` pinned + `run_manifest.json` + SHA-256) |
| **Open Babel (`obabel`)** | General format conversion | No (infers bonds from 3D geometry; pH rules overwrite reference) | No | No | No |
| **Meeko (`mk_export`)** | AutoDock PDBQT prep & export | Partial (relies on Meeko-authored PDBQT metadata; fails on raw/Open Babel PDBQTs) | No | No | No |
| **PoseBusters (`0.6.5`)** | Standalone pose physical-plausibility validator | Needs adapter + template for `.pdbqt` (`743/743` raw PDBQTs fail to load) | Default `ignore_hydrogens=True` misses `0/96` H-flips; `False` has 26% control FPs | Ligand-only checks (misses backbone gaps, `MSE`, metals) | No |
| **StreaMD (`0.6.1`)** | Automated docking → GROMACS MD pipeline | No native reference-vs-pose stereo gate | No | Silently passes `5/10` injected fault classes (`NEG-001`, `NEG-003`, `NEG-004`, `X1`, `X2`) | No |
| **BioBB (`biobb_md` / `biobb_amber`)** | Modular engine-native Python workflow wrappers | No built-in PDBQT reference-vs-pose stereo gate | No | Passes raw `.mdp` / AMBER keys directly to engine tools | Workflow-orchestrator dependent |
| **AMIA (`2026`)** | Protein-variant mutagenesis & post-MD trajectory analysis | No (uses `obabel` SMILES→PDBQT; MD run externally) | No | No | Variant contacts / ΔΔG focus |

*(Reflects Dock2MD's pinned `v0.5.0` benchmark and 9-package lifecycle audit alongside EasyDock, DockM8, OpenMMDL, and Anyone Can Dock. For frozen `v0.5.0`, native web GUI `L9` stays `not provided`; `dock2md.pages.dev` is a post-`v0.5.0` stateless CLI playground up to 150 poses. See [Benchmarks & Citation](/reference/benchmarks/).)*

---

## Frequently Asked Questions

### Why not write a short RDKit + PoseBusters script instead?
For a single `.sdf`, a hardened RDKit InChI check (`M2'`) or template-adapted PoseBusters catches `>99%` of heavy-atom inversions — Dock2MD's own benchmarks document that. Dock2MD covers the full pipeline boundary: native `.pdbqt`/`.dlg` parsing, stereogenic explicit-H face gates, load-time YAML/residue checks, pre-MD receptor/clash/metal/gap gates, pinned PLIP `3.0.0` ranking, crash-safe GROMACS resume, and creation-time provenance in one CLI.

### Why doesn't Dock2MD protonate ligands automatically at pH 7.4?
Rule-based pH assignment routinely disagrees with active-site microstates. Dock2MD preserves the exact protonation state and formal charge of your `-l` reference so parameterization never mutates chemistry silently — prepare target microstates upstream (`dimorphite_dl`, Epik, QUACPAC).

### Can I use Dock2MD if I already docked everything in Vina, GNINA, Glide, or GOLD?
Yes — no re-docking needed. Pass your existing pose files straight to `dock2md interactions --config workflow_existing_docking.yaml`, `dock2md build`, or `dock2md reconstruct-ligand`, or try [Playground 3](/playground/existing-docking/).

### Does Dock2MD prepare receptors (missing loops, protonation, altlocs)?
No, by design. Prepare receptors upstream (Protein Preparation Wizard, PDBFixer, ChimeraX Dock Prep — watch ChimeraX's `delIons: true` and `delAltLocs: true` defaults); Dock2MD refuses backbone gaps and logs altloc `A` selection transparently.

### What works on macOS Apple Silicon and native Windows (`v0.5.1`)?
**macOS (`arm64`):** experimental full-stack CLI via `environment.yml` plus separate conda-forge `vina`, `smina`, and CPU `gromacs` / OpenMM `8.5.2` (no CUDA/GNINA; Intel Macs unverified). **Native Windows (`win-64`):** experimental CLI via `environment-windows.yml` covering docking (`vina.exe`/`smina`), reconstruction, PLIP, ranking, dataset export, and OpenMM apo MD; use **WSL2 (Ubuntu 24.04)** for ACPYPE/GAFF2, GROMACS MD, and OpenMM complex prep.

### How does Dock2MD's MIT license interact with GPL-2.0-only PLIP and Open Babel?
Dock2MD's repository is MIT-licensed and ships zero PLIP or Open Babel code; both GPL-2.0-only tools are user-installed via `conda-forge` (`environment.yml`) and excluded from pip metadata. Never redistribute bundled containers, VM images, or `conda-pack` archives combining Dock2MD with GPL-2.0 binaries under MIT terms (see `THIRD_PARTY_LICENSES.md`).

### Why does `obabel -V` print `3.1.0`, and why does Colab flag `3.2.1`?
Conda-forge `openbabel=3.1.1` self-reports `3.1.0` under `obabel -V` — harmless upstream version reporting. By contrast, Colab's Python 3.13 runtime installs `openbabel=3.2.1`, which diverged empirically on `67/512` coordinate-only PDBs (`0/115` with `CONECT`) and `2/9` MD occupancy systems, so `dock2md doctor` marks it `[DIFFERS]`.

### What is the boundary between Google Colab and the local CLI?
The Colab notebook drives the real CLI through stage forms — wiring `detect-ligand`, `expand-assembly`, Stage 3c GNINA GPU rescoring, Stage 4b `reconstruct-ligand`, and multi-replica MD — while standalone `fingerprint` and `md batch` remain CLI-only, and Colab runtimes are ephemeral.

### Why did bare `dock2md doctor` exit with code `1`?
By default (`--profile all`), `doctor` expects all five docking engines plus both GROMACS and OpenMM. Pass `--profile docking`, `--profile md-gromacs`, or `--profile md-openmm` to gate only on your active stack.

### Does Dock2MD improve virtual-screening enrichment over standalone docking?
Not claimed. Across 20 evaluable DEKOIS 2.0 targets, untuned interaction blending gave no Bonferroni-significant enrichment gain over standalone docking/ECFP4 — Dock2MD delivers auditable, constraint-driven active-site triage.

### Are uploaded structures stored by the web playgrounds?
No. Every browser job runs in an ephemeral temporary directory purged automatically (sync jobs immediately; async batch jobs on a 25-minute TTL/LRU schedule), with zero user molecules or CSVs retained.

## Next Steps

- Inspect all benchmark tables, Zenodo archives, and citation metadata in [Benchmarks & Citation](/reference/benchmarks/).
- Check exact boundaries in [Scope & Honest Limits](/concepts/scope-and-limits/).
