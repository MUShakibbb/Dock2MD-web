"""Subprocess wrapper around the real `python -m dock2md` CLI.

Always invokes the real Dock2MD CLI inside an ephemeral temporary directory so:
1. Every refusal, exit code, `DOCK2MD_OUTCOME` marker, and provenance manifest is authentic.
2. When the subprocess exits, the OS immediately reclaims 100% of RDKit/OpenBabel/PLIP RAM,
   keeping idle container memory well under Render Free's 512 MB cap.
"""

from __future__ import annotations

import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import yaml

DOCK2MD_PYTHON = os.environ.get("DOCK2MD_PYTHON", sys.executable)
CMD_TIMEOUT_SEC = int(os.environ.get("CMD_TIMEOUT_SEC", "55"))
MAX_LIVE_POSES = int(os.environ.get("MAX_LIVE_POSES", "10"))

_OUTCOME_RE = re.compile(r"DOCK2MD_OUTCOME:\s*(\S+)(.*)")
_SAFE_STEM_RE = re.compile(r"[^A-Za-z0-9._-]+")


def _safe_filename(name: str, fallback: str) -> str:
    base = Path(name or fallback).name
    cleaned = _SAFE_STEM_RE.sub("_", base).strip("._")
    return cleaned or fallback


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _parse_outcome(returncode: int, stdout: str, stderr: str) -> dict[str, Any]:
    combined = f"{stderr}\n{stdout}"
    outcome_kind = "success" if returncode == 0 else "refused"
    outcome_detail = ""
    for line in combined.splitlines():
        m = _OUTCOME_RE.search(line)
        if m:
            outcome_kind = m.group(1).strip()
            outcome_detail = m.group(2).strip()
            break

    error_headline = ""
    expected = ""
    found = ""
    suggestion = ""
    lines = [ln.rstrip() for ln in combined.splitlines()]
    for idx, ln in enumerate(lines):
        if ln.lower().startswith("error:") and not error_headline:
            error_headline = ln[len("error:") :].strip()
        elif ln.strip() == "Expected:" and idx + 1 < len(lines):
            expected = lines[idx + 1].strip()
        elif ln.strip() == "Found:" and idx + 1 < len(lines):
            found = lines[idx + 1].strip()
        elif ln.strip() == "Suggestion:" and idx + 1 < len(lines):
            suggestion = lines[idx + 1].strip()

    if returncode != 0 and not error_headline:
        non_empty = [ln.strip() for ln in (stderr + "\n" + stdout).splitlines() if ln.strip()]
        error_headline = non_empty[-1] if non_empty else f"dock2md exited with code {returncode}"

    return {
        "ok": returncode == 0,
        "returncode": returncode,
        "outcome": outcome_kind,
        "outcome_detail": outcome_detail,
        "error": error_headline if returncode != 0 else None,
        "expected": expected or None,
        "found": found or None,
        "suggestion": suggestion or None,
    }


def _run_cli(args: list[str], cwd: Path, timeout: int = CMD_TIMEOUT_SEC) -> tuple[int, str, str, float]:
    cmd = [DOCK2MD_PYTHON, "-m", "dock2md", *args]
    t0 = time.perf_counter()
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            env={**os.environ, "PYTHONUNBUFFERED": "1"},
        )
        return proc.returncode, proc.stdout, proc.stderr, round(time.perf_counter() - t0, 3)
    except subprocess.TimeoutExpired as exc:
        elapsed = round(time.perf_counter() - t0, 3)
        out = exc.stdout.decode(errors="replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
        err = exc.stderr.decode(errors="replace") if isinstance(exc.stderr, bytes) else (exc.stderr or "")
        return 124, out, f"{err}\nERROR: Command exceeded web playground timeout ({timeout}s).", elapsed


def _smiles_to_sdf_bytes(smiles: str) -> bytes:
    """Convert a user-supplied SMILES string into a 3D explicit-H SDF using RDKit."""
    script = (
        "import sys\n"
        "from rdkit import Chem\n"
        "from rdkit.Chem import AllChem\n"
        "smi = sys.argv[1].strip()\n"
        "mol = Chem.MolFromSmiles(smi)\n"
        "if mol is None:\n"
        "    sys.stderr.write(f'Invalid SMILES string: {smi}\\n')\n"
        "    sys.exit(2)\n"
        "mol = Chem.AddHs(mol)\n"
        "params = AllChem.ETKDGv3()\n"
        "params.randomSeed = 42\n"
        "rc = AllChem.EmbedMolecule(mol, params)\n"
        "if rc != 0:\n"
        "    AllChem.Compute2DCoords(mol)\n"
        "mol.SetProp('_Name', 'reference_from_smiles')\n"
        "sys.stdout.write(Chem.MolToMolBlock(mol) + '\\n$$$$\\n')\n"
    )
    proc = subprocess.run(
        [DOCK2MD_PYTHON, "-c", script, smiles],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if proc.returncode != 0:
        raise ValueError(proc.stderr.strip() or "Failed to parse SMILES string.")
    return proc.stdout.encode("utf-8")


def _inspect_sdf(sdf_path: Path) -> dict[str, Any]:
    """Return atom counts, formula, net charge, and stereo centers via RDKit."""
    script = (
        "import json, sys\n"
        "from rdkit import Chem\n"
        "from rdkit.Chem import rdMolDescriptors\n"
        "sup = Chem.SDMolSupplier(sys.argv[1], removeHs=False)\n"
        "mol = sup[0] if len(sup) > 0 else None\n"
        "if mol is None:\n"
        "    print(json.dumps({}))\n"
        "    sys.exit(0)\n"
        "Chem.AssignStereochemistryFrom3D(mol)\n"
        "chiral = [{'atom_idx': int(i), 'label': str(lbl)} for i, lbl in Chem.FindMolChiralCenters(mol, includeUnassigned=True)]\n"
        "heavy = sum(1 for a in mol.GetAtoms() if a.GetAtomicNum() > 1)\n"
        "explicit_h = sum(1 for a in mol.GetAtoms() if a.GetAtomicNum() == 1)\n"
        "info = {\n"
        "    'total_atoms': mol.GetNumAtoms(),\n"
        "    'heavy_atoms': heavy,\n"
        "    'explicit_hydrogens': explicit_h,\n"
        "    'net_formal_charge': Chem.GetFormalCharge(mol),\n"
        "    'formula': rdMolDescriptors.CalcMolFormula(mol),\n"
        "    'canonical_smiles': Chem.MolToSmiles(Chem.RemoveHs(mol), isomericSmiles=True),\n"
        "    'chiral_centers': chiral,\n"
        "}\n"
        "print(json.dumps(info))\n"
    )
    proc = subprocess.run(
        [DOCK2MD_PYTHON, "-c", script, str(sdf_path)],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if proc.returncode == 0 and proc.stdout.strip():
        try:
            return json.loads(proc.stdout.strip())
        except json.JSONDecodeError:
            return {}
    return {}


def probe_runtime_versions() -> dict[str, Any]:
    """Inspect installed Dock2MD + scientific dependency versions cleanly."""
    script = (
        "import importlib.metadata as meta, json\n"
        "out = {}\n"
        "for mod, dist in (('dock2md', 'dock2md'), ('rdkit', 'rdkit'), ('plip', 'plip'), ('yaml', 'PyYAML'), ('numpy', 'numpy')):\n"
        "    try:\n"
        "        m = __import__(mod)\n"
        "        ver = getattr(m, '__version__', None)\n"
        "        if not ver:\n"
        "            try:\n"
        "                ver = meta.version(dist)\n"
        "            except Exception:\n"
        "                ver = 'installed'\n"
        "        out[mod] = ver\n"
        "    except Exception:\n"
        "        out[mod] = None\n"
        "try:\n"
        "    from openbabel import openbabel as ob\n"
        "    out['openbabel'] = ob.OBReleaseVersion()\n"
        "except Exception:\n"
        "    out['openbabel'] = None\n"
        "print(json.dumps(out))\n"
    )
    proc = subprocess.run([DOCK2MD_PYTHON, "-c", script], capture_output=True, text=True, timeout=15)
    if proc.returncode == 0 and proc.stdout.strip():
        return json.loads(proc.stdout.strip())
    return {}


def _detect_reconstruct_supports_docking_flag() -> bool:
    proc = subprocess.run(
        [DOCK2MD_PYTHON, "-m", "dock2md", "reconstruct-ligand", "--help"],
        capture_output=True,
        text=True,
        timeout=10,
    )
    return "--docking" in proc.stdout or "--pose-file" in proc.stdout


def run_reconstruct_ligand(
    *,
    pose_bytes: bytes,
    pose_filename: str,
    pose_kind: str,
    reference_bytes: bytes | None,
    reference_filename: str | None,
    reference_smiles: str | None,
    pose_index: int = 1,
    ligand_resname: str | None = None,
) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="d2m_recon_") as tmp:
        td = Path(tmp)
        pose_name = _safe_filename(pose_filename, "pose.pdb")
        pose_path = td / pose_name
        pose_path.write_bytes(pose_bytes)

        if reference_bytes is not None:
            ref_name = _safe_filename(reference_filename or "reference.sdf", "reference.sdf")
            ref_path = td / ref_name
            ref_path.write_bytes(reference_bytes)
        elif reference_smiles and reference_smiles.strip():
            ref_name = "reference_from_smiles.sdf"
            ref_path = td / ref_name
            try:
                ref_path.write_bytes(_smiles_to_sdf_bytes(reference_smiles.strip()))
            except ValueError as exc:
                return {
                    "ok": False,
                    "returncode": 2,
                    "outcome": "invalid_input",
                    "error": str(exc),
                    "elapsed_sec": 0.0,
                    "cli_command": "",
                }
        else:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": "Provide either a reference ligand file (.sdf/.mol2) or a reference SMILES string.",
                "elapsed_sec": 0.0,
                "cli_command": "",
            }

        out_path = td / "reconstructed_ligand.sdf"
        is_docking = pose_kind == "docking" or pose_path.suffix.lower() in (".pdbqt", ".dlg", ".sdf", ".mol2")
        if is_docking and _detect_reconstruct_supports_docking_flag():
            args = [
                "reconstruct-ligand",
                "-d",
                pose_name,
                "-l",
                ref_name,
                "--pose",
                str(max(1, pose_index)),
                "-o",
                out_path.name,
            ]
            cli_str = f"dock2md reconstruct-ligand -d {pose_name} -l {ref_name} --pose {max(1, pose_index)} -o reconstructed_ligand.sdf"
        else:
            args = ["reconstruct-ligand", "-c", pose_name, "-l", ref_name, "-o", out_path.name]
            cli_str = f"dock2md reconstruct-ligand -c {pose_name} -l {ref_name} -o reconstructed_ligand.sdf"
            if ligand_resname:
                args.extend(["--ligand-resname", ligand_resname.strip()])
                cli_str += f" --ligand-resname {ligand_resname.strip()}"

        rc, stdout, stderr, elapsed = _run_cli(args, cwd=td)
        parsed = _parse_outcome(rc, stdout, stderr)

        sdf_text = None
        sdf_sha256 = None
        ligand_stats: dict[str, Any] = {}
        if rc == 0 and out_path.exists():
            raw = out_path.read_bytes()
            sdf_text = raw.decode("utf-8", errors="replace")
            sdf_sha256 = _sha256_bytes(raw)
            ligand_stats = _inspect_sdf(out_path)

        return {
            **parsed,
            "elapsed_sec": elapsed,
            "cli_command": cli_str,
            "stdout": stdout.strip(),
            "stderr": stderr.strip(),
            "output_filename": "reconstructed_ligand.sdf" if sdf_text else None,
            "reconstructed_sdf": sdf_text,
            "output_sha256": sdf_sha256,
            "input_pose_sha256": _sha256_bytes(pose_bytes),
            "input_reference_sha256": _sha256_bytes(ref_path.read_bytes()),
            "ligand_stats": ligand_stats,
        }


def run_build_complex(
    *,
    receptor_bytes: bytes,
    receptor_filename: str,
    docking_bytes: bytes,
    docking_filename: str,
    reference_bytes: bytes | None,
    reference_filename: str | None,
    reference_smiles: str | None,
    mode: str = "md",
    engine: str = "vina",
    pose: str = "1",
    include_hetatm: bool = False,
) -> dict[str, Any]:
    if mode not in ("md", "auto", "visualization"):
        mode = "md"
    if engine not in ("vina", "smina", "gnina", "autodock4", "rdock", "gold", "generic"):
        engine = "vina"
    # Restrict playground build to a single pose index for clean 3D rendering and low memory
    clean_pose = re.sub(r"[^0-9]", "", str(pose or "1")) or "1"

    with tempfile.TemporaryDirectory(prefix="d2m_build_") as tmp:
        td = Path(tmp)
        rec_name = _safe_filename(receptor_filename, "receptor.pdb")
        dock_name = _safe_filename(docking_filename, "docking.pdbqt")
        (td / rec_name).write_bytes(receptor_bytes)
        (td / dock_name).write_bytes(docking_bytes)

        out_dir = td / "out"
        out_dir.mkdir()

        args = [
            "build",
            "-r",
            rec_name,
            "-d",
            dock_name,
            "--mode",
            mode,
            "--engine",
            engine,
            "--pose",
            clean_pose,
            "-o",
            "out",
            "--overwrite",
        ]
        cli_parts = [
            "dock2md build",
            f"-r {rec_name}",
            f"-d {dock_name}",
            f"--mode {mode}",
            f"--engine {engine}",
            f"--pose {clean_pose}",
        ]

        ref_name = None
        if reference_bytes is not None:
            ref_name = _safe_filename(reference_filename or "reference.sdf", "reference.sdf")
            (td / ref_name).write_bytes(reference_bytes)
        elif reference_smiles and reference_smiles.strip():
            ref_name = "reference_from_smiles.sdf"
            try:
                (td / ref_name).write_bytes(_smiles_to_sdf_bytes(reference_smiles.strip()))
            except ValueError as exc:
                return {
                    "ok": False,
                    "returncode": 2,
                    "outcome": "invalid_input",
                    "error": str(exc),
                    "elapsed_sec": 0.0,
                    "cli_command": "",
                }

        if ref_name:
            args.extend(["-l", ref_name])
            cli_parts.append(f"-l {ref_name}")
        if include_hetatm:
            args.append("--include-hetatm")
            cli_parts.append("--include-hetatm")
        cli_parts.append("-o out/")

        rc, stdout, stderr, elapsed = _run_cli(args, cwd=td)
        parsed = _parse_outcome(rc, stdout, stderr)

        complex_pdb = None
        complex_filename = None
        complex_sha256 = None
        atom_counts = {"protein_atoms": 0, "ligand_atoms": 0}
        if rc == 0:
            pdb_files = sorted(out_dir.glob("*.pdb"))
            if pdb_files:
                raw = pdb_files[0].read_bytes()
                complex_filename = pdb_files[0].name
                complex_pdb = raw.decode("utf-8", errors="replace")
                complex_sha256 = _sha256_bytes(raw)
                prot = sum(1 for ln in complex_pdb.splitlines() if ln.startswith("ATOM  "))
                het = sum(1 for ln in complex_pdb.splitlines() if ln.startswith("HETATM"))
                atom_counts = {"protein_atoms": prot, "ligand_atoms": het}

        return {
            **parsed,
            "elapsed_sec": elapsed,
            "cli_command": " ".join(cli_parts),
            "stdout": stdout.strip(),
            "stderr": stderr.strip(),
            "output_filename": complex_filename,
            "complex_pdb": complex_pdb,
            "output_sha256": complex_sha256,
            "atom_counts": atom_counts,
        }


def _read_csv_rows(path: Path, limit: int = 500) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8", errors="replace", newline="") as fh:
        reader = csv.DictReader(fh)
        rows = []
        for idx, row in enumerate(reader):
            if idx >= limit:
                break
            rows.append(dict(row))
        return rows


def _sanitize_existing_docking_yaml(
    raw_yaml: str,
    *,
    mode: str,
    receptor_rel: str | None,
    docking_dir_rel: str | None,
    ligand_dir_rel: str | None,
    interactions_csv_rel: str | None,
) -> tuple[dict[str, Any], str]:
    """Parse user YAML safely, rewrite only file paths to the sandbox temp dir, and enforce pose cap."""
    data = yaml.safe_load(raw_yaml)
    if not isinstance(data, dict):
        raise ValueError("Workflow YAML must be a mapping at top level.")

    # Never allow external network PubChem fetching or arbitrary filesystem path escapes
    if isinstance(data.get("identifier"), dict):
        data["identifier"]["fetch_pubchem"] = False

    if mode == "docking":
        data["docking"] = {
            "enabled": True,
            "receptor": receptor_rel,
            "path": docking_dir_rel,
        }
        if ligand_dir_rel:
            data["docking"]["ligand_dir"] = ligand_dir_rel
        data.pop("complexes", None)
        data.pop("interactions_csv", None)

        # Enforce pose count ceiling for web container latency/RAM protection
        pose_spec = str(data.get("pose", "1-3"))
        m_range = re.fullmatch(r"\s*(\d+)\s*-\s*(\d+)\s*", pose_spec)
        if m_range:
            lo, hi = int(m_range.group(1)), int(m_range.group(2))
            if hi - lo + 1 > MAX_LIVE_POSES:
                data["pose"] = f"{lo}-{lo + MAX_LIVE_POSES - 1}"
        elif "," in pose_spec:
            parts = [p.strip() for p in pose_spec.split(",") if p.strip()][:MAX_LIVE_POSES]
            data["pose"] = ",".join(parts)
    else:
        data["interactions_csv"] = {
            "enabled": True,
            "path": interactions_csv_rel,
        }
        if receptor_rel:
            data["receptor"] = receptor_rel
        data.pop("docking", None)
        data.pop("complexes", None)

    out_cfg: dict[str, Any] = {
        "interactions_csv": "output/interactions.csv",
        "run_manifest": "output/run_manifest.json",
    }
    ranking_enabled = isinstance(data.get("ranking"), dict) and data["ranking"].get("enabled", True) is not False
    if ranking_enabled:
        out_cfg["final_ranking_csv"] = "output/final_ranking.csv"
    if mode == "docking":
        out_cfg["keep_complexes"] = "output/complexes"
    data["output"] = out_cfg

    sanitized_text = yaml.safe_dump(data, sort_keys=False)
    return data, sanitized_text


def run_existing_docking(
    *,
    yaml_text: str,
    mode: str,
    receptor_bytes: bytes | None = None,
    receptor_filename: str | None = None,
    docking_files: list[tuple[str, bytes]] | None = None,
    ligand_files: list[tuple[str, bytes]] | None = None,
    interactions_csv_bytes: bytes | None = None,
    summary_csv_bytes: bytes | None = None,
    coordinates_csv_bytes: bytes | None = None,
) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="d2m_exist_") as tmp:
        td = Path(tmp)
        receptor_rel = None
        docking_dir_rel = None
        ligand_dir_rel = None
        interactions_csv_rel = None

        if mode == "docking":
            if not receptor_bytes or not docking_files:
                return {
                    "ok": False,
                    "returncode": 2,
                    "outcome": "invalid_input",
                    "error": "Live PLIP docking mode requires a receptor PDB/PDBQT and at least one docking pose file.",
                    "elapsed_sec": 0.0,
                }
            rec_name = _safe_filename(receptor_filename or "receptor.pdb", "receptor.pdb")
            (td / rec_name).write_bytes(receptor_bytes)
            receptor_rel = rec_name

            dock_dir = td / "docking"
            dock_dir.mkdir()
            for fname, fbytes in docking_files[:5]:
                (dock_dir / _safe_filename(fname, "compound.pdbqt")).write_bytes(fbytes)
            docking_dir_rel = "docking"

            if ligand_files:
                lig_dir = td / "ligands"
                lig_dir.mkdir()
                for fname, fbytes in ligand_files[:5]:
                    (lig_dir / _safe_filename(fname, "compound.sdf")).write_bytes(fbytes)
                ligand_dir_rel = "ligands"
        else:
            if not interactions_csv_bytes or not summary_csv_bytes:
                return {
                    "ok": False,
                    "returncode": 2,
                    "outcome": "invalid_input",
                    "error": "interactions_csv mode requires interactions.csv and its companion interactions.summary.csv.",
                    "elapsed_sec": 0.0,
                }
            prior_dir = td / "prior_run"
            prior_dir.mkdir()
            (prior_dir / "interactions.csv").write_bytes(interactions_csv_bytes)
            (prior_dir / "interactions.summary.csv").write_bytes(summary_csv_bytes)
            if coordinates_csv_bytes:
                (prior_dir / "interactions.coordinates.csv").write_bytes(coordinates_csv_bytes)
            interactions_csv_rel = "prior_run/interactions.csv"
            if receptor_bytes:
                rec_name = _safe_filename(receptor_filename or "receptor.pdb", "receptor.pdb")
                (td / rec_name).write_bytes(receptor_bytes)
                receptor_rel = rec_name

        try:
            _, sanitized_yaml = _sanitize_existing_docking_yaml(
                yaml_text,
                mode=mode,
                receptor_rel=receptor_rel,
                docking_dir_rel=docking_dir_rel,
                ligand_dir_rel=ligand_dir_rel,
                interactions_csv_rel=interactions_csv_rel,
            )
        except Exception as exc:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_yaml",
                "error": f"YAML parse error: {exc}",
                "elapsed_sec": 0.0,
            }

        cfg_path = td / "workflow_existing_docking.yaml"
        cfg_path.write_text(sanitized_yaml, encoding="utf-8")

        rc, stdout, stderr, elapsed = _run_cli(
            ["interactions", "--config", cfg_path.name],
            cwd=td,
        )
        parsed = _parse_outcome(rc, stdout, stderr)

        out_dir = td / "output"
        interactions = _read_csv_rows(out_dir / "interactions.csv")
        summary = _read_csv_rows(out_dir / "interactions.summary.csv")
        coordinates = _read_csv_rows(out_dir / "interactions.coordinates.csv")
        ranking = _read_csv_rows(out_dir / "final_ranking.csv")

        manifest = None
        manifest_path = out_dir / "run_manifest.json"
        if manifest_path.exists():
            try:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                manifest = None

        provenance_md = (
            (out_dir / "PROVENANCE.md").read_text(encoding="utf-8", errors="replace")
            if (out_dir / "PROVENANCE.md").exists()
            else None
        )
        citation_txt = (
            (out_dir / "CITATION.txt").read_text(encoding="utf-8", errors="replace")
            if (out_dir / "CITATION.txt").exists()
            else None
        )

        # Return reconstructed complexes for 3Dmol.js live PLIP overlay (capped at 6 complexes for response size)
        complexes: dict[str, str] = {}
        comp_dir = out_dir / "complexes"
        if comp_dir.exists():
            for pdb_file in sorted(comp_dir.glob("*.pdb"))[:6]:
                complexes[pdb_file.stem] = pdb_file.read_text(encoding="utf-8", errors="replace")

        return {
            **parsed,
            "mode": mode,
            "elapsed_sec": elapsed,
            "cli_command": "dock2md interactions --config workflow_existing_docking.yaml",
            "sanitized_yaml": sanitized_yaml,
            "stdout": stdout.strip(),
            "stderr": stderr.strip(),
            "interactions": interactions,
            "summary": summary,
            "coordinates": coordinates,
            "ranking": ranking,
            "complexes": complexes,
            "run_manifest": manifest,
            "provenance_md": provenance_md,
            "citation_txt": citation_txt,
        }


def run_validate_config(*, yaml_text: str, kind: str = "auto") -> dict[str, Any]:
    if kind not in ("auto", "workflow", "md", "md-batch", "interactions"):
        kind = "auto"

    with tempfile.TemporaryDirectory(prefix="d2m_valcfg_") as tmp:
        td = Path(tmp)
        # Create benign stub files for referenced sample paths when validating a standalone YAML
        # so schema/strategy/placeholder contracts are checked cleanly without false path misses
        # unless the user intentionally left placeholders.
        try:
            parsed_yaml = yaml.safe_load(yaml_text)
        except Exception as exc:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_yaml",
                "error": f"YAML syntax error: {exc}",
                "elapsed_sec": 0.0,
                "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
            }

        if isinstance(parsed_yaml, dict):
            sample_dir = Path(__file__).resolve().parent.parent / "sample_data"
            ache_rec = sample_dir / "ache_receptor.pdb"
            rec_val = parsed_yaml.get("receptor")
            if isinstance(rec_val, str) and ache_rec.exists():
                rp = (td / rec_val).resolve()
                if str(rp).startswith(str(td.resolve())) and not rp.exists():
                    rp.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(ache_rec, rp)

            dock_blk = parsed_yaml.get("docking")
            if isinstance(dock_blk, dict) and dock_blk.get("enabled"):
                dr = dock_blk.get("receptor")
                if isinstance(dr, str) and ache_rec.exists():
                    rp = (td / dr).resolve()
                    if str(rp).startswith(str(td.resolve())) and not rp.exists():
                        rp.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(ache_rec, rp)
                dp = dock_blk.get("path")
                if isinstance(dp, str):
                    dpath = (td / dp).resolve()
                    if str(dpath).startswith(str(td.resolve())) and not dpath.exists():
                        dpath.mkdir(parents=True, exist_ok=True)
                        src_dock = sample_dir / "ache_donepezil_docking.pdbqt"
                        if src_dock.exists():
                            shutil.copy2(src_dock, dpath / "donepezil.pdbqt")
                ld = dock_blk.get("ligand_dir")
                if isinstance(ld, str):
                    lpath = (td / ld).resolve()
                    if str(lpath).startswith(str(td.resolve())) and not lpath.exists():
                        lpath.mkdir(parents=True, exist_ok=True)
                        src_ref = sample_dir / "ache_donepezil_ref.sdf"
                        if src_ref.exists():
                            shutil.copy2(src_ref, lpath / "donepezil.sdf")

            icsv = parsed_yaml.get("interactions_csv")
            if isinstance(icsv, dict) and icsv.get("enabled") and isinstance(icsv.get("path"), str):
                p = (td / icsv["path"]).resolve()
                if str(p).startswith(str(td.resolve())):
                    p.parent.mkdir(parents=True, exist_ok=True)
                    src_i = sample_dir / "sample_interactions.csv"
                    src_s = sample_dir / "sample_interactions.summary.csv"
                    if src_i.exists():
                        shutil.copy2(src_i, p)
                    else:
                        p.write_text("identifier,pose,interaction_type\n", encoding="utf-8")
                    if src_s.exists():
                        shutil.copy2(src_s, p.with_suffix(".summary.csv"))
                    else:
                        p.with_suffix(".summary.csv").write_text("identifier,pose,status\n", encoding="utf-8")

        cfg_path = td / "workflow.yaml"
        cfg_path.write_text(yaml_text, encoding="utf-8")

        args = ["validate-config", "--kind", kind, cfg_path.name]
        rc, stdout, stderr, elapsed = _run_cli(args, cwd=td, timeout=20)
        parsed = _parse_outcome(rc, stdout, stderr)
        return {
            **parsed,
            "elapsed_sec": elapsed,
            "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
            "stdout": stdout.strip(),
            "stderr": stderr.strip(),
        }
