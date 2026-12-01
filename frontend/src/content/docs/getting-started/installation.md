---
title: Installation
description: Install Dock2MD via Conda on Linux or WSL2, use experimental native macOS/Windows CLI builds, or run zero-install in Google Colab.
---

Dock2MD separates its **MIT-licensed Python core** from third-party scientific dependencies (**PLIP 3.0.0** and **Open Babel 3.1.1**, both GPL-2.0-only). Always create the `conda-forge` environment first, then install Dock2MD with `--no-deps` so `pip` never overwrites pinned Conda libraries.

## Choose Your Setup Path

| Path | Best For | Docking + PLIP | GROMACS MD | Status |
|---|---|---|---|---|
| **A. Linux `x86_64` / Windows WSL2** | Full local workflows, HPC, production MD | Yes | Yes | **Primary verified** |
| **B. Native macOS (`arm64`) / Windows** | Local CLI reconstruction, complex build, config check, ranking | Core CLI + analysis | Use WSL2 or Colab | Experimental (`v0.5.1`) |
| **C. Google Colab / Browser** | Zero-install evaluation or free T4 GPU runs | Yes | Short runs (Colab) | Ready to launch |

---

## Path A: Linux `x86_64` & Windows WSL2 (Recommended)

Prerequisites: **Git** and **Miniconda/Conda** (`conda init bash` completed in a fresh shell). Ubuntu 24.04 LTS under WSL2 is the primary regression-tested platform.

### 1. Create the Conda environment and install Dock2MD

```bash title="Install full environment (all stages)"
git clone https://github.com/MUShakibbb/Dock2MD.git
cd Dock2MD

conda env create -f environment.yml
conda activate dock2md
pip install -e . --no-deps
```

`environment.yml` pins Python `3.12`, `rdkit=2025.09.5`, `plip=3.0.0`, `openbabel=3.1.1`, `acpype=2023.10.27`, and `ambertools=24.8`.

:::tip[Need a smaller environment?]
Dock2MD also ships single-purpose Conda files paired with pure-pip extras (which never touch PLIP or Open Babel):

```bash
# Docking & PLIP analysis only
conda env create -f environment-docking.yml
conda activate dock2md-docking
pip install -e ".[docking]"

# GROMACS MD only (or swap for environment-md-openmm.yml / .[md-openmm])
conda env create -f environment-md-gromacs.yml
conda activate dock2md-md-gromacs
pip install -e ".[md-gromacs]"
```
:::

### 2. Install external binaries your workflow uses

Dock2MD orchestrates external docking and MD binaries from `PATH` rather than bundling them in `environment.yml`. Install only what you need:

```bash title="Optional external binaries"
# Docking (default engine: AutoDock Vina)
conda install -c conda-forge vina

# Molecular dynamics (only required for `dock2md md run`)
conda install -c conda-forge gromacs
```

If an external engine (such as `smina` or `gnina`) lives in a separate Conda environment, **append** its `bin/` directory to `PATH` (`export PATH="$PATH:/path/to/env/bin"`). Never prepend it, or you will shadow `dock2md`'s own Python interpreter.

### 3. Optional extras (`admet`, `figure`)

To enable the 11-endpoint ADMET filter (`admet_prediction.enabled: true`) inside the Conda environment without letting `chemprop 2.3+` replace conda-forge RDKit:

```bash
pip install "admet-ai>=2.0.1,<2.1" "chemprop>=2.2.2,<2.3"
```

---

## Path B: Native macOS (`arm64`) & Native Windows CLI (Experimental)

Starting with **`v0.5.1`**, Dock2MD runs native CLI tests in GitHub Actions on **macOS Apple Silicon (`macos-15`, `arm64`)** and **native Windows (`win-64`, PowerShell / `cmd.exe`)**.

Create a Conda environment with Python `3.12`, `rdkit`, `pyyaml`, and `numpy` (plus `plip=3.0.0` and `openbabel=3.1.1` where available on your platform), then install with `--no-deps`:

```bash
git clone https://github.com/MUShakibbb/Dock2MD.git
cd Dock2MD
pip install -e . --no-deps
```

Core reconstruction (`reconstruct-ligand`, `build`, `prepare-complex`), config validation (`validate-config`), ranking (`rank`), and dataset export (`export-dataset`) run natively. For full GROMACS + ACPYPE + PLIP production MD on Windows, use **Path A (WSL2 Ubuntu)**.

---

## Path C: Zero-Install in Your Browser

- **Interactive 3D Workbenches (no login, no install):** Test real `reconstruct-ligand`, `build`, and `interactions --config` with pinned PLIP 3.0.0 in the [Live Workbenches](/playground/).
- **Google Colab (free T4 GPU):** Run docking, interaction ranking, and short GROMACS/OpenMM MD in [`colab/dock2md.ipynb`](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb). Colab runtimes are temporary — download your outputs before the session ends.

---

## Verify Your Installation (`dock2md doctor`)

Run `dock2md doctor` with the profile matching your workflow. It is strictly read-only and prints a fix command for every missing tool:

```bash title="Verify a docking + PLIP environment"
dock2md doctor --profile docking
```

```text title="Expected output (abbreviated)"
[OK     ] python: rdkit
[OK     ] python: yaml
[OK     ] python: plip (docking/ranking + MD analysis)
[OK     ] python: meeko (docking preparation)
[OK     ] binary: obabel (file conversion, PLIP support)
[OK     ] env: Open Babel not shadowed by a PyPI wheel (DD-245)
[OK     ] docking engine: at least one is complete
[ABSENT ] binary: gmx (GROMACS MD engine)
[OK     ] env: PLIP's Open Babel backend is the declared version (DN-014)

All checks passed for profile 'docking'.
```

Available `--profile` values: `docking`, `md-gromacs`, `md-openmm`, or `all` (default).

:::note[Why bare `dock2md doctor` exits `1`]
With `--profile all`, `doctor` checks every docking engine (`vina`, `smina`, `gnina`, `rbdock`, `autodock4`) and both MD stacks (`gmx` and `openmm`). Missing tools you do not use are expected — pass `--profile docking` or `--profile md-gromacs` so the exit code checks only what your profile requires.
:::

---

## Troubleshooting the 3 Real Pitfalls

| Symptom | Cause | Exact Fix |
|---|---|---|
| `[BROKEN ] env: Open Babel not shadowed by a PyPI wheel` | Running `pip install plip`, `pip install openbabel`, or omitting `--no-deps` caused `pip` to overwrite conda-forge Open Babel with a PyPI wheel. | `pip uninstall -y openbabel && conda install -c conda-forge --force-reinstall openbabel=3.1.1` |
| `[DIFFERS] env: PLIP's Open Babel backend...` (or `obabel -V` prints `3.1.0`) | On Python 3.13 (including Colab), conda-forge ships `openbabel=3.2.1`, which diverges from `3.1.1` on coordinate-only PDBs. *(By contrast, conda `openbabel=3.1.1` self-reporting `3.1.0` in `obabel -V` is harmless and passes as `[OK]`.)* | Use Python `3.12` with `openbabel=3.1.1` from `environment.yml` for reproducible PLIP perception. |
| `[BROKEN ] openmm: GPU platform` (`CUDA_ERROR_UNSUPPORTED_PTX_VERSION`) or missing `gmx` / `vina` | `environment-md-openmm.yml` resolved a CUDA toolkit newer than your host GPU driver; or external `vina`/`gmx` was not installed yet. *(For `CondaToSNonInteractiveError`, run the `conda tos accept` command Conda prints.)* | Check driver CUDA in `nvidia-smi`, then run `conda install cuda-version=<driver_version_or_lower>` (or use `--device cpu`). Install `vina`/`gmx` via `conda-forge`. |

---

## Next Step

Your toolchain is verified. Follow the [5-Minute Quick Start](/getting-started/quickstart/) to reconstruct a docked pose, verify a refusal gate, and generate your first PLIP ranking and provenance manifest.
