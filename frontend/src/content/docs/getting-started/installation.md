---
title: Installation
description: Install Dock2MD via Conda on Linux or WSL2, use experimental v0.5.1 macOS/Windows builds, or run zero-install in Google Colab.
---

Create the `conda-forge` environment first, then install Dock2MD with `--no-deps` so `pip` never overwrites pinned **PLIP 3.0.0** or **Open Babel 3.1.1**.

## Setup Paths

| Path | Platform | Docking + PLIP | MD Support | Status |
|---|---|---|---|---|
| **A. Linux & WSL2** | Ubuntu 24.04 LTS (`linux-64`, native or WSL2) | All engines | GROMACS (Protocol v1 default; CUDA/CPU) + OpenMM `8.5.2` *(experimental)* | **Primary verified** |
| **B1. macOS Apple Silicon** | macOS 15 (`arm64`) | `vina`, `smina` | GROMACS `2026.3` CPU + ACPYPE/GAFF2 + OpenMM `8.5.2` CPU *(experimental)* | Experimental (`v0.5.1`) |
| **B2. Native Windows** | Windows (`win-64`, PowerShell / `cmd.exe`) | `vina.exe`, `smina` | OpenMM `8.5.2` **apo MD** + resume *(experimental)*; WSL2 for GROMACS/complex | Experimental (`v0.5.1`) |
| **C. Browser / Colab** | Zero local install | Yes (+ GNINA GPU rescoring) | Short GROMACS or OpenMM runs in Colab | Ready to launch |

---

## Path A: Native Linux & Windows WSL2 (Primary)

**Native Linux** and **Windows WSL2** (`Ubuntu 24.04 LTS`) are the primary verified environments. Prerequisites: Git (or source archive) and Miniforge/Miniconda (`conda init bash` once).

```bash title="Install full environment (Python 3.12, RDKit 2025.09.5, PLIP 3.0.0, Open Babel 3.1.1)"
git clone https://github.com/MUShakibbb/Dock2MD.git
cd Dock2MD
conda env create -f environment.yml
conda activate dock2md
pip install -e . --no-deps
```

Install only the external binaries your workflow calls; if placed in a separate Conda env, **append** its `bin/` to `PATH`, never prepend.

```bash title="External binaries (install only what you need)"
conda install -c conda-forge vina      # default docking engine
conda install -c conda-forge gromacs   # MD only (verified with GROMACS 2026.3)
```

<details>
<summary>Source tarball, Conda ToS, smaller profiles, and <code>linux-64</code> CI lockfiles</summary>

- **Source archive:** `tar xzf dock2md-0.5.1.tar.gz && cd dock2md-0.5.1`
- **Conda ToS:** on `CondaToSNonInteractiveError`, run the `conda tos accept ...` command Conda prints (Miniforge avoids this).
- **Smaller profiles** (pure-pip extras never touch Conda PLIP/Open Babel):

| File | Scope | Command |
|---|---|---|
| `environment-core.yml` | Minimal CLI/YAML/RDKit base | `conda env create -f environment-core.yml` |
| `environment-docking.yml` | Docking, PLIP `3.0.0`, ranking | `conda env create -f environment-docking.yml && conda activate dock2md-docking && pip install -e ".[docking]"` |
| `environment-md-gromacs.yml` | GAFF2/ACPYPE, OpenFF, MDAnalysis | `conda env create -f environment-md-gromacs.yml && conda activate dock2md-md-gromacs && pip install -e ".[md-gromacs]"` |
| `environment-md-openmm.yml` | OpenMM `8.5.2` *(experimental)*, ACPYPE, OpenFF | `conda env create -f environment-md-openmm.yml && conda activate dock2md-md-openmm && pip install -e ".[md-openmm]"` |

- **Static `linux-64` CI lockfiles** (`locks/conda-linux-64.explicit.txt` + `locks/pip.txt`; Linux only):

```bash title="Rebuild exact linux-64 CI environment"
conda create -n dock2md-locked --file locks/conda-linux-64.explicit.txt
PYTHONNOUSERSITE=1 conda run -n dock2md-locked python -s -m pip install --no-deps -r locks/pip.txt
pip install --no-deps -e .
```

</details>

---

## Path B1: macOS Apple Silicon (`arm64`, Experimental `v0.5.1`)

Verified full-stack on `macos-15` (`arm64`): docking (`vina=1.2.5`, `smina=2020.12.10`), reconstruction, PLIP `3.0.0`, PyMOL figures, ACPYPE/GAFF2, CPU GROMACS `2026.3` (`ARM_NEON_ASIMD`, `--device cpu`), and OpenMM `8.5.2` *(experimental)*. **Limits:** no NVIDIA/CUDA, no `gnina`, Intel Macs / AutoDock4 / rDock unverified.

<details>
<summary>macOS Apple Silicon setup commands</summary>

```bash title="environment.yml + separate engine envs (Miniforge arm64)"
git clone https://github.com/MUShakibbb/Dock2MD.git && cd Dock2MD
conda env create -f environment.yml && conda activate dock2md
pip install -e . --no-deps

conda create -y -n dock2md-docking -c conda-forge --override-channels vina=1.2.5 smina=2020.12.10
conda create -y -n dock2md-gromacs -c conda-forge --override-channels gromacs=2026.3
export PATH="$PATH:$CONDA_PREFIX/../dock2md-docking/bin:$CONDA_PREFIX/../dock2md-gromacs/bin"

dock2md doctor --profile docking
dock2md doctor --profile md-gromacs
dock2md doctor --profile md-openmm
```

</details>

---

## Path B2: Native Windows (`win-64`, Experimental `v0.5.1`)

Verified CLI on `windows-latest` (**PowerShell** & **`cmd.exe`**) via `environment-windows.yml`, omitting only AmberTools-blocked `ambertools`, `acpype`, and `openmmforcefields`. Supports docking, reconstruction, PLIP `3.0.0` + Open Babel `3.1.1`, ranking, filtering, ChEMBL, ADMET-AI, PyMOL figures, MDAnalysis, and **OpenMM `8.5.2` apo MD + resume** *(experimental)*.

Use **WSL2 Ubuntu 24.04 (Path A)** for ACPYPE/GAFF2, GROMACS MD, OpenMM complex-mode prep, and `gnina`/`autodock4`/`rdock`.

<details>
<summary>Native Windows setup commands (PowerShell &amp; <code>cmd.exe</code>)</summary>

```powershell title="PowerShell setup (Miniforge Windows-x86_64)"
git clone https://github.com/MUShakibbb/Dock2MD.git; cd Dock2MD
conda env create -f environment-windows.yml
conda activate dock2md
pip install -e . --no-deps

# Separate Smina env (libboost 1.82 vs RDKit 1.86) + official Vina 1.2.5 binary
conda create -y -n dock2md-smina -c conda-forge --override-channels smina
New-Item -ItemType Directory -Force -Path C:\dock2md-tools | Out-Null
Invoke-WebRequest -Uri "https://github.com/forlilab/AutoDock-Vina/releases/download/v1.2.5/vina_1.2.5_win.exe" `
  -OutFile C:\dock2md-tools\vina.exe

$sminaRoot = Join-Path (Split-Path $env:CONDA_PREFIX -Parent) "dock2md-smina"
$env:PATH = "$env:PATH;$sminaRoot\Library\bin;$sminaRoot\Scripts;$sminaRoot;C:\dock2md-tools"
dock2md doctor --profile docking
```

In `cmd.exe`, append the same paths with `set "PATH=%PATH%;..."`.

</details>

---

## Path C: Browser Workbenches & Google Colab

- **Browser Workbenches:** Run `reconstruct-ligand`, `build`, and `interactions --config` with pinned PLIP `3.0.0` at [/playground/](/playground/).
- **Google Colab Companion:** Launch [`colab/dock2md.ipynb`](https://colab.research.google.com/github/MUShakibbb/Dock2MD/blob/main/colab/dock2md.ipynb) (ephemeral runtime—download outputs first) and select one of three Conda tiers:

| Colab Tier | Environment File | Scope |
|---|---|---|
| `docking-analysis` | `colab/environment-colab-docking-only.yml` | Docking, PLIP, ranking (CPU, ~3–5 min) |
| `md-gromacs` | `colab/environment-colab-full.yml` | Above + CUDA GROMACS, ACPYPE/AmberTools, OpenFF |
| `md-openmm` | `colab/environment-colab-md-openmm.yml` | Above + OpenMM *(experimental)*, ACPYPE, OpenFF |

:::caution[Colab Python 3.13 & Open Babel `3.2.1` (`[DIFFERS]`)]
Colab runs Python `3.13`, where `conda-forge` ships `openbabel=3.2.1`. `dock2md doctor` reports `[DIFFERS]` (logged in `run_manifest.json`); `3.2.1` diverges from `3.1.1` on coordinate-only PDBs (67/512) and MD PLIP occupancies (2/9 systems, up to 0.13). Use local Python `3.12` + `openbabel=3.1.1` for exact reproducibility.
:::

---

## Optional & Pre-Included Tools

`admet-ai>=2.0.1,<2.1`, `chemprop>=2.2.2,<2.3`, and `pymol-open-source` are **already included** in `environment.yml` and `environment-windows.yml`.

<details>
<summary>Profile-env ADMET-AI, headless PyMOL (<code>libgl1</code>), and CHARMM36 <code>cgenff_charmm2gmx.py</code></summary>

- **ADMET-AI in smaller profile envs** (`filtering.yaml` `toxicity:` and `admet:` sections; `chemprop<2.3` preserves conda-forge RDKit): `pip install "admet-ai>=2.0.1,<2.1" "chemprop>=2.2.2,<2.3"`
- **Headless Linux PyMOL (`validate-docking --figure`):** requires system `libGL` (`sudo apt install libgl1`).
- **CHARMM36 / CGenFF MD only:** obtain Lemkul-Lab's `cgenff_charmm2gmx.py` and CHARMM36 port separately; place on `PATH` or set `force_field.charmm36.cgenff_charmm2gmx_script` in `md_charmm.yaml`.

</details>

---

## Verify & Troubleshoot (`dock2md doctor`)

Pass `--profile docking`, `md-gromacs`, or `md-openmm` (bare `doctor` checks `--profile all` and exits `1` when unused engines are absent):

```bash title="Read-only environment check"
dock2md doctor --profile docking
```

| Symptom | Fix |
|---|---|
| `[BROKEN ] env: Open Babel not shadowed by a PyPI wheel` | `pip uninstall -y openbabel && conda install -c conda-forge --force-reinstall openbabel=3.1.1` |
| `[DIFFERS] env: PLIP's Open Babel backend...` | Use Python `3.12` + `openbabel=3.1.1`. *(Conda `3.1.1` self-reporting `3.1.0` in `obabel -V` is harmless and `[OK]`.)* |
| `[BROKEN ] openmm: GPU platform` (`CUDA_ERROR_UNSUPPORTED_PTX_VERSION`) | Match driver CUDA from `nvidia-smi`: `conda install cuda-version=<driver_or_lower>` (or `--device cpu`). |

<details>
<summary>Licensing &amp; redistribution (<code>THIRD_PARTY_LICENSES.md</code>)</summary>

- **MIT core:** Dock2MD source, notebooks, and `environment*.yml` files.
- **Conda-only GPL-2.0-only:** **PLIP 3.0.0** and **Open Babel 3.1.1** are never listed in pip extras. Never bundle them with Dock2MD in a container image, `conda-pack`, or VM archive without satisfying GPL-2.0 terms; share source + `environment*.yml` instead.
- **External data:** ChEMBL is **CC BY-SA 3.0**; RCSB PDB / wwPDB CCD is **wwPDB CC0 1.0**.

</details>

---

**Next:** [5-Minute Quick Start](/getting-started/quickstart/)
