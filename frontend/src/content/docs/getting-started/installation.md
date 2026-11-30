---
title: Installation
description: Install Dock2MD cleanly via Conda on Linux, WSL2, macOS (experimental), Windows (experimental), or run in Google Colab.
---

Dock2MD keeps its **MIT-licensed Python core** decoupled from third-party scientific binaries (including GPL-2.0-only **PLIP** and **Open Babel**). Always install scientific dependencies from `conda-forge` first, then install Dock2MD with `--no-deps` so `pip` never shadows your pinned Conda packages.

## 1. Recommended Install (Linux x86_64 & Windows WSL2)

```bash
git clone https://github.com/MUShakibbb/Dock2MD.git
cd Dock2MD

conda env create -f environment.yml
conda activate dock2md
pip install -e . --no-deps
```

Verify your entire toolchain (Python packages, pinned `plip=3.0.0`, `openbabel=3.1.1`, RDKit, docking engines, and GROMACS):

```bash
dock2md doctor
```

:::tip[Why `--no-deps` matters]
In Dock2MD, **PLIP** (`3.0.0`) and **Open Babel** (`3.1.1`) are supplied strictly by `conda-forge` (`environment.yml`) and intentionally omitted from `pyproject.toml` pip metadata. Using `--no-deps` prevents `pip` from accidentally overwriting Conda builds with mismatched wheels (which can diverge chemically — see [Scope & Limits](/concepts/scope-and-limits/)).
:::

## 2. Optional Profiles & Native Binaries

| Profile | Environment File | Adds |
|---|---|---|
| **Full default** | `environment.yml` | RDKit, Meeko, PLIP 3.0.0, Open Babel 3.1.1, ACPYPE/AmberTools, MDAnalysis |
| **Docking engines** | Separate Conda env or system binary | AutoDock Vina, Smina, GNINA, AutoDock4, rDock |
| **GROMACS MD** | System / Conda `gromacs` | Production MD (`dock2md md run`) — tested with GROMACS 2024–2026 |
| **OpenMM MD (experimental)** | `openmm`, `openff-toolkit` | GPU MD without GROMACS (`backend: openmm`) |

## 3. Native macOS (`arm64`) & Native Windows CLI (`v0.5.1`, Experimental)

Release **`v0.5.1`** added experimental native CLI support and GitHub-hosted CI testing on:
- **macOS Apple Silicon (`macos-15`, `arm64`)**
- **Native Windows (`win-64`, PowerShell & `cmd.exe`)**

For full GROMACS + ACPYPE + PLIP production MD campaigns on Windows, **WSL2 (Ubuntu)** remains the primary recommended environment; on native Windows/macOS, core reconstruction, complex building, YAML validation, ranking, and dataset export run directly.

## 4. Zero-Install Browser Companion (Google Colab T4 GPU)

Need a free GPU for docking or short GROMACS/OpenMM MD runs without local setup? Open the official notebook:

- **[Open `colab/dock2md.ipynb` in Google Colab](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb)**

Or test **Ligand Reconstruction**, **Complex Generation**, and **Live PLIP Existing-Docking Analysis** right now with zero login in our [Interactive 3D Playgrounds](/playground/).
