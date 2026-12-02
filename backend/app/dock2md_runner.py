"""Subprocess wrapper around the real `python -m dock2md` CLI.

Always invokes the real Dock2MD CLI inside an ephemeral temporary directory so:
1. Every refusal, exit code, `DOCK2MD_OUTCOME` marker, and provenance manifest is authentic.
2. When the subprocess exits, the OS immediately reclaims 100% of RDKit/OpenBabel/PLIP RAM,
   keeping idle container memory well under Render Free's 512 MB cap.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from pathlib import Path, PurePosixPath
from typing import Any, Callable

import yaml

DOCK2MD_PYTHON = os.environ.get("DOCK2MD_PYTHON", sys.executable)
CMD_TIMEOUT_SEC = int(os.environ.get("CMD_TIMEOUT_SEC", "60"))
JOB_TIMEOUT_SEC = int(os.environ.get("JOB_TIMEOUT_SEC", "900"))
MAX_LIVE_POSES = int(os.environ.get("MAX_LIVE_POSES", "150"))
MAX_ZIP_EXTRACT_BYTES = 45 * 1024 * 1024
MAX_BATCH_FILES = 150
MAX_BATCH_BUILD_FILES = 60
MAX_BATCH_BUILD_COMPLEXES = 100

VALID_BATCH_ENGINES: tuple[str, ...] = (
    "vina",
    "smina",
    "gnina",
    "autodock4",
    "rdock",
    "gold",
    "glide",
    "generic",
)
VALID_BATCH_MODES: tuple[str, ...] = ("md", "auto", "visualization")

ALLOWED_DOCKING_EXTENSIONS: tuple[str, ...] = (
    ".pdbqt",
    ".sdf",
    ".sd",
    ".dlg",
    ".mol2",
    ".mae",
    ".maegz",
    ".pdb",
)
ALLOWED_LIGAND_EXTENSIONS: tuple[str, ...] = (".sdf", ".sd", ".mol", ".mol2")
ALLOWED_COMPLEX_EXTENSIONS: tuple[str, ...] = (".pdb",)

_OUTCOME_RE = re.compile(r"DOCK2MD_OUTCOME:\s*(\S+)(.*)")
_SAFE_STEM_RE = re.compile(r"[^A-Za-z0-9._-]+")
_WINDOWS_DRIVE_RE = re.compile(r"^[A-Za-z]:")
_POSE_DONE_RE = re.compile(r"interaction\(s\)\s+recorded", re.IGNORECASE)
_BATCH_DONE_RE = re.compile(r"(?:Complex written to|Failed to process)", re.IGNORECASE)
_BATCH_FAILED_RE = re.compile(r"^ERROR:\s*Failed to process\s+'([^']+)'\s+pose\s+(\d+):\s*(.+)$")
_BATCH_SKIPPED_RE = re.compile(r"^WARNING:\s*Skipping\s+'([^']+)':\s*(.+)$")
_MISSING_POSE_RE = re.compile(r"Pose\s+\d+\s+not found", re.IGNORECASE)


def _safe_filename(name: str, fallback: str) -> str:
    base = Path(name or fallback).name
    cleaned = _SAFE_STEM_RE.sub("_", base).strip("._")
    return cleaned or fallback


def _sanitize_relative_path(raw_path: str, fallback_ext: str) -> str:
    """Validate and sanitize a relative path from an upload or ZIP archive.

    Preserves subdirectory hierarchy while rejecting absolute paths and `..`
    traversal attempts loudly.
    """
    normalized = (raw_path or "").replace("\\", "/").strip()
    if not normalized:
        raise ValueError("Empty path in uploaded archive.")
    if normalized.startswith("/") or _WINDOWS_DRIVE_RE.match(normalized):
        raise ValueError(f"Absolute path is forbidden in archive entry: '{raw_path}'.")

    raw_parts = [p for p in normalized.split("/") if p not in ("", ".")]
    if not raw_parts:
        raise ValueError(f"Invalid empty path in archive entry: '{raw_path}'.")
    if any(p == ".." for p in raw_parts):
        raise ValueError(f"Path traversal ('..') is forbidden in archive entry: '{raw_path}'.")

    safe_parts: list[str] = []
    for idx, part in enumerate(raw_parts):
        is_last = idx == len(raw_parts) - 1
        cleaned = _SAFE_STEM_RE.sub("_", part).strip("._")
        if not cleaned:
            if is_last:
                cleaned = f"item{fallback_ext}"
            else:
                raise ValueError(f"Invalid directory segment '{part}' in archive entry '{raw_path}'.")
        safe_parts.append(cleaned)

    return PurePosixPath(*safe_parts).as_posix()


def _write_relative_file(base_dir: Path, rel_path: str, data: bytes) -> Path:
    base_resolved = base_dir.resolve()
    dest = (base_resolved / Path(*PurePosixPath(rel_path).parts)).resolve()
    if not dest.is_relative_to(base_resolved):
        raise ValueError(f"Refused to write path outside workspace: '{rel_path}'.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return dest


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def expand_uploaded_files(
    items: list[tuple[str, bytes]],
    *,
    allowed_exts: tuple[str, ...],
    max_files: int = MAX_BATCH_FILES,
) -> list[tuple[str, bytes]]:
    """Expand raw uploads and `.zip` archives safely.

    Preserves sanitized relative paths inside ZIP archives, blocks absolute
    paths and `..` traversal, enforces size limits, and loudly refuses
    duplicate file path collisions instead of silently overwriting.
    """
    out: list[tuple[str, bytes]] = []
    seen_paths: set[str] = set()
    total_extracted = 0

    def _record(rel_path: str, data: bytes) -> None:
        key = rel_path.lower()
        if key in seen_paths:
            raise ValueError(
                f"Duplicate file collision in upload/archive: '{rel_path}'. "
                "Rename or remove duplicate entries before uploading."
            )
        seen_paths.add(key)
        out.append((rel_path, data))

    for fname, fbytes in items:
        low = (fname or "").lower()
        if low.endswith(".zip"):
            try:
                zf = zipfile.ZipFile(io.BytesIO(fbytes))
            except zipfile.BadZipFile as exc:
                raise ValueError(f"Invalid ZIP archive '{fname}': {exc}") from exc
            with zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    member = info.filename
                    norm_member = member.replace("\\", "/")
                    if (
                        norm_member.startswith("__MACOSX/")
                        or "/__MACOSX/" in norm_member
                        or PurePosixPath(norm_member).name.startswith(".")
                    ):
                        continue
                    # Validate traversal / absolute paths before extension filtering so zip-slip is always refused
                    ext = PurePosixPath(norm_member).suffix.lower()
                    rel_path = _sanitize_relative_path(member, ext or (allowed_exts[0] if allowed_exts else ".dat"))
                    if allowed_exts and ext not in allowed_exts:
                        continue
                    if info.file_size > 15 * 1024 * 1024 or total_extracted + info.file_size > MAX_ZIP_EXTRACT_BYTES:
                        raise ValueError("ZIP archive uncompressed contents exceed the 45 MB safety limit.")
                    data = zf.read(info)
                    total_extracted += len(data)
                    _record(rel_path, data)
                    if len(out) >= max_files:
                        return out
        else:
            norm_name = (fname or "").replace("\\", "/")
            if (
                norm_name.startswith("__MACOSX/")
                or "/__MACOSX/" in norm_name
                or PurePosixPath(norm_name).name.startswith(".")
            ):
                continue
            ext = Path(norm_name).suffix.lower()
            if not allowed_exts or ext in allowed_exts:
                safe_name = _safe_filename(norm_name, f"item{allowed_exts[0] if allowed_exts else '.dat'}")
                _record(safe_name, fbytes)
                if len(out) >= max_files:
                    return out
    return out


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
        low = ln.lower()
        if low.startswith("error:") and not error_headline:
            error_headline = ln[len("error:") :].strip()
        elif low.startswith("dock2md: error:") and not error_headline:
            error_headline = ln[len("dock2md: error:") :].strip()
        elif ln.strip() == "Expected:" and idx + 1 < len(lines):
            expected = lines[idx + 1].strip()
        elif ln.strip() == "Found:" and idx + 1 < len(lines):
            found = lines[idx + 1].strip()
        elif ln.strip() == "Suggestion:" and idx + 1 < len(lines):
            suggestion = lines[idx + 1].strip()

    if returncode != 0 and not error_headline:
        non_empty = [
            ln.strip()
            for ln in (stderr + "\n" + stdout).splitlines()
            if ln.strip() and not _OUTCOME_RE.search(ln)
        ]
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


def _run_cli_streaming(
    args: list[str],
    cwd: Path,
    timeout: int = JOB_TIMEOUT_SEC,
    on_progress: Callable[[int, str], None] | None = None,
    progress_re: re.Pattern[str] | None = None,
) -> tuple[int, str, str, float]:
    """Run CLI with real-time stderr streaming for async multi-pose PLIP or batch jobs."""
    cmd = [DOCK2MD_PYTHON, "-m", "dock2md", *args]
    t0 = time.perf_counter()
    proc = subprocess.Popen(
        cmd,
        cwd=str(cwd),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1,
        env={**os.environ, "PYTHONUNBUFFERED": "1"},
    )
    stderr_lines: list[str] = []
    poses_done = 0
    done_re = progress_re or _POSE_DONE_RE
    assert proc.stderr is not None and proc.stdout is not None

    try:
        for line in proc.stderr:
            stderr_lines.append(line)
            if done_re.search(line):
                poses_done += 1
            if on_progress and line.strip():
                on_progress(poses_done, line.strip())
            if time.perf_counter() - t0 > timeout:
                proc.kill()
                stderr_lines.append(f"\nERROR: Job exceeded maximum runtime ({timeout}s).\n")
                return 124, proc.stdout.read(), "".join(stderr_lines), round(time.perf_counter() - t0, 3)
        remaining = max(1.0, timeout - (time.perf_counter() - t0))
        stdout_text = proc.stdout.read()
        rc = proc.wait(timeout=remaining)
        return rc, stdout_text, "".join(stderr_lines), round(time.perf_counter() - t0, 3)
    except subprocess.TimeoutExpired:
        proc.kill()
        stderr_lines.append(f"\nERROR: Job exceeded maximum runtime ({timeout}s).\n")
        return 124, "", "".join(stderr_lines), round(time.perf_counter() - t0, 3)


def _smiles_to_sdf_bytes(smiles: str) -> bytes:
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
    proc = subprocess.run([DOCK2MD_PYTHON, "-c", script, smiles], capture_output=True, text=True, timeout=15)
    if proc.returncode != 0:
        raise ValueError(proc.stderr.strip() or "Failed to parse SMILES string.")
    return proc.stdout.encode("utf-8")


def _inspect_sdf(sdf_path: Path) -> dict[str, Any]:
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
    proc = subprocess.run([DOCK2MD_PYTHON, "-c", script, str(sdf_path)], capture_output=True, text=True, timeout=15)
    if proc.returncode == 0 and proc.stdout.strip():
        try:
            return json.loads(proc.stdout.strip())
        except json.JSONDecodeError:
            return {}
    return {}


def probe_runtime_versions() -> dict[str, Any]:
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


def _validate_and_count_pose_expr(pose_expr: str) -> tuple[str, int]:
    """Validate a Dock2MD pose expression ('1', '1-3', '1,3,5') and return (cleaned, unique_pose_count)."""
    cleaned = str(pose_expr or "1").strip()
    if not cleaned:
        raise ValueError("Pose expression cannot be empty. Use a pose number or range such as '1' or '1-3'.")
    poses: set[int] = set()
    tokens = [tok.strip() for tok in cleaned.split(",")]
    if any(not tok for tok in tokens):
        raise ValueError(
            f"Invalid pose expression '{pose_expr}'. Use a pose number, comma list, or range such as '1', '1-3', or '1,3,5'."
        )
    for tok in tokens:
        m = re.fullmatch(r"(\d+)\s*-\s*(\d+)", tok)
        if m:
            lo, hi = int(m.group(1)), int(m.group(2))
            if lo < 1 or hi < lo:
                raise ValueError(
                    f"Invalid pose range '{tok}' in pose expression '{pose_expr}'. Ranges must satisfy 1 <= start <= end."
                )
            if hi - lo + 1 > MAX_BATCH_BUILD_COMPLEXES + 1:
                return cleaned, hi - lo + 1
            poses.update(range(lo, hi + 1))
        elif tok.isdigit():
            val = int(tok)
            if val < 1:
                raise ValueError(f"Pose index must be >= 1, got '{tok}' in pose expression '{pose_expr}'.")
            poses.add(val)
        else:
            raise ValueError(
                f"Invalid pose expression '{pose_expr}'. Use a pose number, comma list, or range such as '1', '1-3', or '1,3,5'."
            )
    return cleaned, max(1, len(poses))


def _flatten_unique_files(
    expanded: list[tuple[str, bytes]], target_dir: Path, label: str
) -> list[str]:
    """Write expanded files flat into `target_dir`, loudly refusing duplicate basenames."""
    target_dir.mkdir(parents=True, exist_ok=True)
    seen: dict[str, str] = {}
    written: list[str] = []
    for rel_path, data in expanded:
        base = PurePosixPath(rel_path).name
        key = base.lower()
        if key in seen:
            raise ValueError(
                f"Duplicate {label} filename '{base}' when flattening into {target_dir.name}/ "
                f"(conflicts with '{seen[key]}'). Rename duplicate files before uploading."
            )
        seen[key] = rel_path
        (target_dir / base).write_bytes(data)
        written.append(base)
    return written


def _parse_batch_outcomes(stdout: str, stderr: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Parse genuine per-pose failures and non-missing-pose skips from `dock2md batch` logs.

    A file having fewer poses than requested (e.g. `--pose 1-5` on a 3-pose PDBQT) logs
    `WARNING: Skipping '<file>': (pose N) Pose N not found ...` — this is NOT a failure
    and must not inflate `failed_items` / `failed_count`.
    """
    failed_items: list[dict[str, Any]] = []
    skipped_items: list[dict[str, Any]] = []
    seen_failed: set[tuple[str, int, str]] = set()
    seen_skipped: set[tuple[str, str]] = set()

    for line in f"{stderr}\n{stdout}".splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        m_fail = _BATCH_FAILED_RE.match(stripped)
        if m_fail:
            fname, pose_str, reason = m_fail.group(1), m_fail.group(2), m_fail.group(3).strip()
            pose_num = int(pose_str)
            sig = (fname, pose_num, reason)
            if sig not in seen_failed:
                seen_failed.add(sig)
                failed_items.append(
                    {
                        "file": fname,
                        "pose": pose_num,
                        "reason": reason,
                        "kind": "failed",
                    }
                )
            continue

        m_skip = _BATCH_SKIPPED_RE.match(stripped)
        if m_skip:
            fname, reason = m_skip.group(1), m_skip.group(2).strip()
            if _MISSING_POSE_RE.search(reason):
                continue
            sig_skip = (fname, reason)
            if sig_skip not in seen_skipped:
                seen_skipped.add(sig_skip)
                skipped_items.append(
                    {
                        "file": fname,
                        "reason": reason,
                        "kind": "skipped",
                    }
                )

    return failed_items, skipped_items


def execute_batch_build_in_dir(
    work_dir: Path,
    *,
    receptor_bytes: bytes,
    receptor_filename: str,
    docking_items: list[tuple[str, bytes]],
    ligand_items: list[tuple[str, bytes]] | None = None,
    engine: str = "vina",
    mode: str = "md",
    pose: str = "1",
    include_hetatm: bool = False,
    on_progress: Callable[[int, str], None] | None = None,
    timeout_sec: int = JOB_TIMEOUT_SEC,
) -> dict[str, Any]:
    """Run real `dock2md batch` inside `work_dir` for async bulk complex generation."""
    def _batch_error(msg: str, elapsed: float = 0.0) -> dict[str, Any]:
        return {
            "ok": False,
            "returncode": 2,
            "outcome": "invalid_input",
            "error": msg,
            "elapsed_sec": elapsed,
            "built_count": 0,
            "failed_count": 0,
            "skipped_count": 0,
            "built_complexes": [],
            "failed_items": [],
            "skipped_items": [],
            "has_manifest": False,
        }

    if engine not in VALID_BATCH_ENGINES:
        return _batch_error(
            f"Unsupported docking engine '{engine}'. "
            f"Expected one of: {', '.join(VALID_BATCH_ENGINES)}."
        )
    if mode not in VALID_BATCH_MODES:
        return _batch_error(
            f"Unsupported batch build mode '{mode}'. "
            f"Expected one of: {', '.join(VALID_BATCH_MODES)}."
        )
    if not receptor_bytes:
        return _batch_error("Bulk complex generation requires a receptor structure (.pdb or .pdbqt).")
    if not docking_items:
        return _batch_error(
            "No valid docking pose files found in upload. "
            "Supported formats: .pdbqt, .sdf, .mol2, .dlg, .mae, .maegz, .pdb, .zip."
        )

    try:
        expanded_dock = expand_uploaded_files(
            docking_items,
            allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
            max_files=MAX_BATCH_BUILD_FILES + 1,
        )
    except ValueError as exc:
        return _batch_error(str(exc))

    if len(expanded_dock) == 0:
        return _batch_error(
            "No valid docking pose files found in upload. "
            "Supported formats: .pdbqt, .sdf, .mol2, .dlg, .mae, .maegz, .pdb, .zip."
        )
    if len(expanded_dock) > MAX_BATCH_BUILD_FILES:
        return _batch_error(
            f"Uploaded more than {MAX_BATCH_BUILD_FILES} docking files, which exceeds the "
            f"web bulk-build limit ({MAX_BATCH_BUILD_FILES} files). Split the batch or run "
            "`dock2md batch` locally for unlimited scale."
        )

    try:
        clean_pose, poses_per_file = _validate_and_count_pose_expr(pose)
    except ValueError as exc:
        return _batch_error(str(exc))

    est_complexes = len(expanded_dock) * poses_per_file
    if est_complexes > MAX_BATCH_BUILD_COMPLEXES:
        return _batch_error(
            f"Requested ~{est_complexes} complexes ({len(expanded_dock)} docking file(s) × "
            f"{poses_per_file} pose(s) each), which exceeds the {MAX_BATCH_BUILD_COMPLEXES}-complex "
            "web bulk-build limit. Reduce `--pose`, upload fewer files, or run `dock2md batch` locally."
        )

    expanded_lig: list[tuple[str, bytes]] = []
    if ligand_items:
        try:
            expanded_lig = expand_uploaded_files(
                ligand_items,
                allowed_exts=ALLOWED_LIGAND_EXTENSIONS,
                max_files=MAX_BATCH_FILES,
            )
        except ValueError as exc:
            return _batch_error(str(exc))

    work_dir.mkdir(parents=True, exist_ok=True)
    rec_ext = Path(receptor_filename or "receptor.pdb").suffix.lower()
    rec_name = f"receptor{rec_ext}" if rec_ext in (".pdb", ".pdbqt") else "receptor.pdb"
    (work_dir / rec_name).write_bytes(receptor_bytes)

    dock_dir = work_dir / "docking_in"
    lig_dir = work_dir / "ligands_in"
    try:
        _flatten_unique_files(expanded_dock, dock_dir, "docking")
        if expanded_lig:
            _flatten_unique_files(expanded_lig, lig_dir, "ligand")
    except ValueError as exc:
        return _batch_error(str(exc))

    out_dir = work_dir / "output"
    comp_dir = out_dir / "complexes"
    comp_dir.mkdir(parents=True, exist_ok=True)

    args = [
        "batch",
        "-r",
        rec_name,
        "-d",
        "docking_in",
    ]
    cli_parts = [
        "dock2md batch",
        f"-r {rec_name}",
        "-d docking_in",
    ]
    if expanded_lig:
        args.extend(["-l", "ligands_in"])
        cli_parts.append("-l ligands_in")

    args.extend(
        [
            "--mode",
            mode,
            "--engine",
            engine,
            "--pose",
            clean_pose,
            "-o",
            "output/complexes",
            "--overwrite",
        ]
    )
    cli_parts.extend(
        [
            f"--mode {mode}",
            f"--engine {engine}",
            f"--pose {clean_pose}",
            "-o output/complexes",
            "--overwrite",
        ]
    )
    if include_hetatm:
        args.append("--include-hetatm")
        cli_parts.append("--include-hetatm")

    rc, stdout, stderr, elapsed = _run_cli_streaming(
        args,
        cwd=work_dir,
        timeout=timeout_sec,
        on_progress=on_progress,
        progress_re=_BATCH_DONE_RE,
    )
    parsed = _parse_outcome(rc, stdout, stderr)

    built_complexes: list[dict[str, Any]] = []
    for pdb_path in sorted(comp_dir.glob("*.pdb")):
        raw = pdb_path.read_bytes()
        text = raw.decode("utf-8", errors="replace")
        prot_atoms = sum(1 for ln in text.splitlines() if ln.startswith("ATOM  "))
        lig_atoms = sum(1 for ln in text.splitlines() if ln.startswith("HETATM"))
        built_complexes.append(
            {
                "filename": pdb_path.name,
                "stem": pdb_path.stem,
                "protein_atoms": prot_atoms,
                "ligand_atoms": lig_atoms,
                "sha256": _sha256_bytes(raw),
            }
        )

    manifest_path = out_dir / "batch_manifest.csv"
    with manifest_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(
            fh,
            fieldnames=["filename", "stem", "protein_atoms", "ligand_atoms", "sha256"],
        )
        writer.writeheader()
        for row in built_complexes:
            writer.writerow(row)

    preview_filename: str | None = None
    preview_pdb: str | None = None
    if built_complexes:
        preview_filename = built_complexes[0]["filename"]
        preview_pdb = (comp_dir / preview_filename).read_text(encoding="utf-8", errors="replace")

    failed_items, skipped_items = _parse_batch_outcomes(stdout, stderr)

    return {
        **parsed,
        "mode": mode,
        "engine": engine,
        "pose": clean_pose,
        "elapsed_sec": elapsed,
        "cli_command": " ".join(cli_parts),
        "stdout": stdout.strip(),
        "stderr": stderr[-6000:].strip(),
        "docking_file_count": len(expanded_dock),
        "ligand_file_count": len(expanded_lig),
        "built_count": len(built_complexes),
        "failed_count": len(failed_items),
        "skipped_count": len(skipped_items),
        "built_complexes": built_complexes,
        "complex_keys": [c["stem"] for c in built_complexes],
        "failed_items": failed_items,
        "skipped_items": skipped_items,
        "preview_filename": preview_filename,
        "preview_pdb": preview_pdb,
        "has_manifest": manifest_path.exists(),
    }


def _read_csv_rows(path: Path, limit: int = 2500) -> tuple[list[dict[str, str]], int]:
    if not path.exists():
        return [], 0
    with path.open("r", encoding="utf-8", errors="replace", newline="") as fh:
        reader = csv.DictReader(fh)
        rows = []
        total = 0
        for row in reader:
            total += 1
            if len(rows) < limit:
                rows.append(dict(row))
        return rows, total


def _count_poses_in_spec(pose_spec: str) -> int:
    count = 0
    for token in str(pose_spec).split(","):
        token = token.strip()
        if not token:
            continue
        m = re.fullmatch(r"(\d+)\s*-\s*(\d+)", token)
        if m:
            lo, hi = int(m.group(1)), int(m.group(2))
            count += max(1, hi - lo + 1)
        elif token.isdigit():
            count += 1
    return max(1, count)


def _sanitize_existing_docking_yaml(
    raw_yaml: str,
    *,
    mode: str,
    receptor_rel: str | None,
    docking_dir_rel: str | None,
    docking_file_count: int,
    ligand_dir_rel: str | None,
    complexes_dir_rel: str | None,
    interactions_csv_rel: str | None,
    scores_input_rel: str | None,
    reference_pose_rel: str | None,
    reference_ligand_rel: str | None,
    profile_csv_rel: str | None,
    keep_complexes: bool = True,
) -> tuple[dict[str, Any], str]:
    """Parse user YAML safely, rewrite only local paths to the job sandbox, and enforce the 150-pose ceiling."""
    data = yaml.safe_load(raw_yaml)
    if not isinstance(data, dict):
        raise ValueError("Workflow YAML must be a mapping at top level.")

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
        data.pop("receptor", None)

        # Enforce total pose budget <= MAX_LIVE_POSES (150) fail-loudly (respecting selection.top_n)
        pose_spec = str(data.get("pose", "1-3"))
        poses_per_file = _count_poses_in_spec(pose_spec)
        est_total = poses_per_file * max(1, docking_file_count)
        sel_blk = data.get("selection")
        if isinstance(sel_blk, dict) and sel_blk.get("enabled", True):
            top_n_blk = sel_blk.get("top_n")
            if isinstance(top_n_blk, dict) and top_n_blk.get("enabled", True) and top_n_blk.get("value"):
                try:
                    tn = int(top_n_blk["value"])
                    unit = str(sel_blk.get("unit", "compound")).strip().lower()
                    est_total = min(est_total, tn if unit == "pose" else tn * poses_per_file)
                except (TypeError, ValueError):
                    pass
        if est_total > MAX_LIVE_POSES:
            raise ValueError(
                f"Requested ~{est_total} poses ({docking_file_count} file(s) × {poses_per_file} pose(s) each), "
                f"which exceeds the {MAX_LIVE_POSES}-pose web limit. Reduce `pose:`, upload fewer compounds, "
                f"enable `selection.top_n`, or run locally with `dock2md interactions --config` for unlimited scale."
            )
    elif mode == "complexes":
        prev_resname = (
            data.get("complexes", {}).get("ligand_resname")
            if isinstance(data.get("complexes"), dict)
            else None
        )
        data["complexes"] = {
            "enabled": True,
            "path": complexes_dir_rel,
            "ligand_resname": prev_resname,
        }
        if receptor_rel:
            data["receptor"] = receptor_rel
        data.pop("docking", None)
        data.pop("interactions_csv", None)
        # Keep complexes mode honest: only strip a disabled template `ranking:` block.
        # If raw YAML explicitly enables `ranking:` with `complexes:`, leave it intact
        # so Dock2MD's real validator/CLI runs interaction-only ranking or refuses score metrics.
        if isinstance(data.get("ranking"), dict) and data["ranking"].get("enabled") is False:
            data.pop("ranking", None)
    else:
        data["interactions_csv"] = {
            "enabled": True,
            "path": interactions_csv_rel,
        }
        if receptor_rel:
            data["receptor"] = receptor_rel
        data.pop("docking", None)
        data.pop("complexes", None)

    if mode == "docking":
        if scores_input_rel:
            data["scores_input"] = scores_input_rel
        else:
            data["scores_input"] = None
    else:
        data.pop("scores_input", None)

    # Wire reference_compound.pose / ligand_reference / profile_csv inside ranking.metrics.interaction_similarity
    ranking_blk = data.get("ranking")
    if isinstance(ranking_blk, dict) and isinstance(ranking_blk.get("metrics"), dict):
        sim_blk = ranking_blk["metrics"].get("interaction_similarity") or ranking_blk["metrics"].get(
            "fingerprint_similarity"
        )
        if isinstance(sim_blk, dict) and sim_blk.get("enabled", True) is not False:
            if profile_csv_rel:
                sim_blk["reference_compound"] = {"profile_csv": profile_csv_rel}
                # Per interaction_profile.csv spec, geometry grading must stay off for curated profiles
                if isinstance(sim_blk.get("geometry"), dict):
                    sim_blk["geometry"]["enabled"] = False
            elif reference_pose_rel:
                rc_dict: dict[str, Any] = {"pose": reference_pose_rel}
                if reference_ligand_rel:
                    rc_dict["ligand_reference"] = reference_ligand_rel
                sim_blk["reference_compound"] = rc_dict

    out_cfg: dict[str, Any] = {
        "interactions_csv": "output/interactions.csv",
        "run_manifest": "output/run_manifest.json",
    }
    ranking_enabled = isinstance(data.get("ranking"), dict) and data["ranking"].get("enabled", True) is not False
    if ranking_enabled:
        out_cfg["final_ranking_csv"] = "output/final_ranking.csv"
    if mode == "docking":
        out_cfg["scores_output"] = "output/scores_output.csv"
        if keep_complexes:
            out_cfg["keep_complexes"] = "output/complexes"
    data["output"] = out_cfg

    sanitized_text = yaml.safe_dump(data, sort_keys=False)
    return data, sanitized_text


def execute_existing_docking_in_dir(
    td: Path,
    *,
    yaml_text: str,
    mode: str,
    receptor_bytes: bytes | None = None,
    receptor_filename: str | None = None,
    docking_files: list[tuple[str, bytes]] | None = None,
    ligand_files: list[tuple[str, bytes]] | None = None,
    complex_files: list[tuple[str, bytes]] | None = None,
    interactions_csv_bytes: bytes | None = None,
    summary_csv_bytes: bytes | None = None,
    coordinates_csv_bytes: bytes | None = None,
    scores_input_bytes: bytes | None = None,
    reference_pose_bytes: bytes | None = None,
    reference_pose_filename: str | None = None,
    reference_ligand_bytes: bytes | None = None,
    reference_ligand_filename: str | None = None,
    profile_csv_bytes: bytes | None = None,
    keep_complexes: bool = True,
    inline_complex_limit: int = 3,
    timeout: int = JOB_TIMEOUT_SEC,
    on_progress: Callable[[int, str], None] | None = None,
) -> dict[str, Any]:
    receptor_rel = None
    docking_dir_rel = None
    ligand_dir_rel = None
    complexes_dir_rel = None
    interactions_csv_rel = None
    scores_input_rel = None
    reference_pose_rel = None
    reference_ligand_rel = None
    profile_csv_rel = None
    dock_count = 0

    if receptor_bytes:
        rec_name = _safe_filename(receptor_filename or "receptor.pdb", "receptor.pdb")
        (td / rec_name).write_bytes(receptor_bytes)
        receptor_rel = rec_name

    if mode == "docking":
        if not receptor_bytes or not docking_files:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": "Docking poses mode requires a receptor PDB/PDBQT and at least one docking file (or ZIP).",
                "elapsed_sec": 0.0,
            }
        try:
            expanded_dock = expand_uploaded_files(
                docking_files,
                allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
                max_files=MAX_BATCH_FILES,
            )
        except ValueError as exc:
            return {"ok": False, "returncode": 2, "outcome": "invalid_input", "error": str(exc), "elapsed_sec": 0.0}
        if not expanded_dock:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": (
                    "No valid docking pose files "
                    f"({', '.join(ALLOWED_DOCKING_EXTENSIONS)}) found in upload."
                ),
                "elapsed_sec": 0.0,
            }
        dock_dir = td / "docking"
        dock_dir.mkdir(exist_ok=True)
        for rel_path, fbytes in expanded_dock:
            _write_relative_file(dock_dir, rel_path, fbytes)
        docking_dir_rel = "docking"
        dock_count = len(expanded_dock)

        if ligand_files:
            try:
                expanded_lig = expand_uploaded_files(
                    ligand_files,
                    allowed_exts=ALLOWED_LIGAND_EXTENSIONS,
                    max_files=MAX_BATCH_FILES,
                )
            except ValueError as exc:
                return {"ok": False, "returncode": 2, "outcome": "invalid_input", "error": str(exc), "elapsed_sec": 0.0}
            if expanded_lig:
                lig_dir = td / "ligands"
                lig_dir.mkdir(exist_ok=True)
                for rel_path, fbytes in expanded_lig:
                    _write_relative_file(lig_dir, rel_path, fbytes)
                ligand_dir_rel = "ligands"
    elif mode == "complexes":
        if not complex_files:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": "complexes mode requires at least one complex PDB file (or ZIP).",
                "elapsed_sec": 0.0,
            }
        try:
            expanded_comp = expand_uploaded_files(
                complex_files,
                allowed_exts=ALLOWED_COMPLEX_EXTENSIONS,
                max_files=MAX_BATCH_FILES,
            )
        except ValueError as exc:
            return {"ok": False, "returncode": 2, "outcome": "invalid_input", "error": str(exc), "elapsed_sec": 0.0}
        if not expanded_comp:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": "No valid complex .pdb files found in upload.",
                "elapsed_sec": 0.0,
            }
        comp_in = td / "complexes_in"
        comp_in.mkdir(exist_ok=True)
        parent_dirs: set[str] = set()
        for rel_path, fbytes in expanded_comp:
            _write_relative_file(comp_in, rel_path, fbytes)
            parent_str = PurePosixPath(rel_path).parent.as_posix()
            parent_dirs.add("" if parent_str == "." else parent_str)
        if len(parent_dirs) == 1:
            only_parent = next(iter(parent_dirs))
            complexes_dir_rel = f"complexes_in/{only_parent}" if only_parent else "complexes_in"
        else:
            return {
                "ok": False,
                "returncode": 2,
                "outcome": "invalid_input",
                "error": (
                    "Dock2MD's complexes: mode reads a single directory non-recursively. "
                    "Place all complex .pdb files in one folder inside the ZIP archive."
                ),
                "elapsed_sec": 0.0,
            }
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
        prior_dir.mkdir(exist_ok=True)
        (prior_dir / "interactions.csv").write_bytes(interactions_csv_bytes)
        (prior_dir / "interactions.summary.csv").write_bytes(summary_csv_bytes)
        if coordinates_csv_bytes:
            (prior_dir / "interactions.coordinates.csv").write_bytes(coordinates_csv_bytes)
        interactions_csv_rel = "prior_run/interactions.csv"

    if mode == "docking" and scores_input_bytes:
        (td / "scores_input.csv").write_bytes(scores_input_bytes)
        scores_input_rel = "scores_input.csv"

    ref_dir = td / "reference"
    if reference_pose_bytes:
        ref_dir.mkdir(exist_ok=True)
        rp_name = _safe_filename(reference_pose_filename or "known_binder.pdb", "known_binder.pdb")
        (ref_dir / rp_name).write_bytes(reference_pose_bytes)
        reference_pose_rel = f"reference/{rp_name}"
        if reference_ligand_bytes:
            rl_name = _safe_filename(reference_ligand_filename or "ligand_reference.sdf", "ligand_reference.sdf")
            (ref_dir / rl_name).write_bytes(reference_ligand_bytes)
            reference_ligand_rel = f"reference/{rl_name}"
    if profile_csv_bytes:
        ref_dir.mkdir(exist_ok=True)
        (ref_dir / "interaction_profile.csv").write_bytes(profile_csv_bytes)
        profile_csv_rel = "reference/interaction_profile.csv"

    try:
        _, sanitized_yaml = _sanitize_existing_docking_yaml(
            yaml_text,
            mode=mode,
            receptor_rel=receptor_rel,
            docking_dir_rel=docking_dir_rel,
            docking_file_count=dock_count,
            ligand_dir_rel=ligand_dir_rel,
            complexes_dir_rel=complexes_dir_rel,
            interactions_csv_rel=interactions_csv_rel,
            scores_input_rel=scores_input_rel,
            reference_pose_rel=reference_pose_rel,
            reference_ligand_rel=reference_ligand_rel,
            profile_csv_rel=profile_csv_rel,
            keep_complexes=keep_complexes,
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

    rc, stdout, stderr, elapsed = _run_cli_streaming(
        ["interactions", "--config", cfg_path.name],
        cwd=td,
        timeout=timeout,
        on_progress=on_progress,
    )
    parsed = _parse_outcome(rc, stdout, stderr)

    out_dir = td / "output"
    interactions, interactions_total = _read_csv_rows(out_dir / "interactions.csv", limit=2500)
    summary, summary_total = _read_csv_rows(out_dir / "interactions.summary.csv", limit=1000)
    coordinates, coordinates_total = _read_csv_rows(out_dir / "interactions.coordinates.csv", limit=2500)
    ranking, ranking_total = _read_csv_rows(out_dir / "final_ranking.csv", limit=1000)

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

    comp_dir = out_dir / "complexes"
    complex_keys: list[str] = []
    complexes_inline: dict[str, str] = {}
    if comp_dir.exists():
        all_pdbs = sorted(comp_dir.glob("*.pdb"))
        complex_keys = [p.stem for p in all_pdbs]
        # Prefer inlining top-ranked representative complexes first so the UI renders #1 immediately
        preferred: list[str] = []
        for row in ranking[:inline_complex_limit]:
            cid = row.get("compound_id", "")
            rpose = row.get("representative_pose", "1")
            cand = f"{cid}_pose{rpose}_complex"
            if cand in complex_keys and cand not in preferred:
                preferred.append(cand)
        for k in complex_keys:
            if len(preferred) >= inline_complex_limit:
                break
            if k not in preferred:
                preferred.append(k)
        for k in preferred:
            p = comp_dir / f"{k}.pdb"
            if p.exists():
                complexes_inline[k] = p.read_text(encoding="utf-8", errors="replace")
    elif mode == "complexes" and complexes_dir_rel:
        comp_in = td / complexes_dir_rel
        if comp_in.exists():
            all_pdbs = sorted(comp_in.glob("*.pdb"))
            complex_keys = [p.stem for p in all_pdbs]
            preferred = []
            for row in ranking[:inline_complex_limit]:
                cid = (row.get("compound_id") or "").strip()
                if cid in complex_keys and cid not in preferred:
                    preferred.append(cid)
            for k in complex_keys:
                if len(preferred) >= inline_complex_limit:
                    break
                if k not in preferred:
                    preferred.append(k)
            for k in preferred:
                p = comp_in / f"{k}.pdb"
                if p.exists():
                    complexes_inline[k] = p.read_text(encoding="utf-8", errors="replace")

    return {
        **parsed,
        "mode": mode,
        "elapsed_sec": elapsed,
        "cli_command": "dock2md interactions --config workflow_existing_docking.yaml",
        "sanitized_yaml": sanitized_yaml,
        "stdout": stdout.strip(),
        "stderr": stderr[-6000:].strip(),
        "interactions": interactions,
        "interactions_total": interactions_total,
        "summary": summary,
        "summary_total": summary_total,
        "coordinates": coordinates,
        "coordinates_total": coordinates_total,
        "ranking": ranking,
        "ranking_total": ranking_total,
        "complex_keys": complex_keys,
        "complexes": complexes_inline,
        "run_manifest": manifest,
        "provenance_md": provenance_md,
        "citation_txt": citation_txt,
    }


def run_existing_docking(**kwargs: Any) -> dict[str, Any]:
    """Synchronous convenience wrapper (used by legacy endpoint and unit tests)."""
    with tempfile.TemporaryDirectory(prefix="d2m_exist_") as tmp:
        return execute_existing_docking_in_dir(Path(tmp), **kwargs)


def run_validate_config(
    *,
    yaml_text: str,
    kind: str = "auto",
    mode: str | None = None,
    sample_id: str | None = None,
    receptor_bytes: bytes | None = None,
    receptor_filename: str | None = None,
    docking_files: list[tuple[str, bytes]] | None = None,
    ligand_files: list[tuple[str, bytes]] | None = None,
    complex_files: list[tuple[str, bytes]] | None = None,
    interactions_csv_bytes: bytes | None = None,
    summary_csv_bytes: bytes | None = None,
    coordinates_csv_bytes: bytes | None = None,
    scores_input_bytes: bytes | None = None,
    reference_pose_bytes: bytes | None = None,
    reference_pose_filename: str | None = None,
    reference_ligand_bytes: bytes | None = None,
    reference_ligand_filename: str | None = None,
    profile_csv_bytes: bytes | None = None,
) -> dict[str, Any]:
    """Run real `dock2md validate-config` against uploaded user files when provided,
    falling back to sample files only for un-uploaded slots (keeping backward
    compatibility when called with only `yaml_text` + optional `sample_id`).
    """
    if kind not in ("auto", "workflow", "md", "md-batch", "interactions"):
        kind = "auto"

    with tempfile.TemporaryDirectory(prefix="d2m_valcfg_") as tmp:
        td = Path(tmp)
        td_resolved = td.resolve()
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

        def _within_td(rel_val: str) -> Path | None:
            p = (td_resolved / rel_val).resolve()
            return p if p.is_relative_to(td_resolved) else None

        if isinstance(parsed_yaml, dict):
            sample_dir = Path(__file__).resolve().parent.parent / "sample_data"
            ache_rec = sample_dir / "ache_receptor.pdb"

            def _materialize_receptor(rel_val: Any) -> None:
                if not isinstance(rel_val, str) or not rel_val.strip():
                    return
                rp = _within_td(rel_val)
                if rp is None or rp.exists():
                    return
                rp.parent.mkdir(parents=True, exist_ok=True)
                if receptor_bytes is not None:
                    rp.write_bytes(receptor_bytes)
                elif ache_rec.exists():
                    shutil.copy2(ache_rec, rp)

            _materialize_receptor(parsed_yaml.get("receptor"))

            dock_blk = parsed_yaml.get("docking")
            if isinstance(dock_blk, dict) and dock_blk.get("enabled", True):
                _materialize_receptor(dock_blk.get("receptor"))
                dp = dock_blk.get("path")
                if isinstance(dp, str):
                    dpath = _within_td(dp)
                    if dpath is not None and not dpath.exists():
                        dpath.mkdir(parents=True, exist_ok=True)
                        if docking_files:
                            try:
                                expanded_dock = expand_uploaded_files(
                                    docking_files,
                                    allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
                                    max_files=MAX_BATCH_FILES,
                                )
                            except ValueError as exc:
                                return {
                                    "ok": False,
                                    "returncode": 2,
                                    "outcome": "invalid_input",
                                    "error": str(exc),
                                    "elapsed_sec": 0.0,
                                    "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
                                }
                            for rel_p, fbytes in expanded_dock:
                                _write_relative_file(dpath, rel_p, fbytes)
                        else:
                            src_dock = sample_dir / "ache_donepezil_docking.pdbqt"
                            if src_dock.exists():
                                shutil.copy2(src_dock, dpath / "donepezil.pdbqt")
                ld = dock_blk.get("ligand_dir")
                if isinstance(ld, str):
                    lpath = _within_td(ld)
                    if lpath is not None and not lpath.exists():
                        lpath.mkdir(parents=True, exist_ok=True)
                        if ligand_files:
                            try:
                                expanded_lig = expand_uploaded_files(
                                    ligand_files,
                                    allowed_exts=ALLOWED_LIGAND_EXTENSIONS,
                                    max_files=MAX_BATCH_FILES,
                                )
                            except ValueError as exc:
                                return {
                                    "ok": False,
                                    "returncode": 2,
                                    "outcome": "invalid_input",
                                    "error": str(exc),
                                    "elapsed_sec": 0.0,
                                    "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
                                }
                            for rel_p, fbytes in expanded_lig:
                                _write_relative_file(lpath, rel_p, fbytes)
                        else:
                            src_ref = sample_dir / "ache_donepezil_ref.sdf"
                            if src_ref.exists():
                                shutil.copy2(src_ref, lpath / "donepezil.sdf")

            comp_blk = parsed_yaml.get("complexes")
            if isinstance(comp_blk, dict) and comp_blk.get("enabled", True) and isinstance(comp_blk.get("path"), str):
                cpath = _within_td(comp_blk["path"])
                if cpath is not None and not cpath.exists():
                    cpath.mkdir(parents=True, exist_ok=True)
                    if complex_files:
                        try:
                            expanded_comp = expand_uploaded_files(
                                complex_files,
                                allowed_exts=ALLOWED_COMPLEX_EXTENSIONS,
                                max_files=MAX_BATCH_FILES,
                            )
                        except ValueError as exc:
                            return {
                                "ok": False,
                                "returncode": 2,
                                "outcome": "invalid_input",
                                "error": str(exc),
                                "elapsed_sec": 0.0,
                                "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
                            }
                        for rel_p, fbytes in expanded_comp:
                            _write_relative_file(cpath, rel_p, fbytes)
                    else:
                        src_comp = sample_dir / "ache_complex.pdb"
                        if src_comp.exists():
                            shutil.copy2(src_comp, cpath / "ache_complex.pdb")

            icsv = parsed_yaml.get("interactions_csv")
            if isinstance(icsv, dict) and icsv.get("enabled", True) and isinstance(icsv.get("path"), str):
                p = _within_td(icsv["path"])
                if p is not None:
                    p.parent.mkdir(parents=True, exist_ok=True)
                    if interactions_csv_bytes is not None:
                        p.write_bytes(interactions_csv_bytes)
                    else:
                        src_i = sample_dir / "sample_interactions.csv"
                        if src_i.exists():
                            shutil.copy2(src_i, p)
                        else:
                            p.write_text("identifier,pose,interaction_type\n", encoding="utf-8")

                    sum_p = p.with_suffix(".summary.csv")
                    if summary_csv_bytes is not None:
                        sum_p.write_bytes(summary_csv_bytes)
                    else:
                        src_s = sample_dir / "sample_interactions.summary.csv"
                        if src_s.exists():
                            shutil.copy2(src_s, sum_p)
                        else:
                            sum_p.write_text("identifier,pose,status\n", encoding="utf-8")

                    if coordinates_csv_bytes is not None:
                        p.with_suffix(".coordinates.csv").write_bytes(coordinates_csv_bytes)

            scores_val = parsed_yaml.get("scores_input")
            if isinstance(scores_val, str) and scores_val.strip():
                sp = _within_td(scores_val)
                if sp is not None and not sp.exists():
                    sp.parent.mkdir(parents=True, exist_ok=True)
                    if scores_input_bytes is not None:
                        sp.write_bytes(scores_input_bytes)
                    else:
                        sp.write_text("identifier,docking_file,pose,score_value\n", encoding="utf-8")

            # Materialize curated profile_csv or reference pose/ligand if referenced in YAML
            ranking_blk = parsed_yaml.get("ranking")
            if isinstance(ranking_blk, dict) and isinstance(ranking_blk.get("metrics"), dict):
                sim_blk = ranking_blk["metrics"].get("interaction_similarity") or ranking_blk["metrics"].get(
                    "fingerprint_similarity"
                )
                if isinstance(sim_blk, dict) and isinstance(sim_blk.get("reference_compound"), dict):
                    rc_blk = sim_blk["reference_compound"]
                    pc = rc_blk.get("profile_csv")
                    if isinstance(pc, str):
                        pp = _within_td(pc)
                        if pp is not None and not pp.exists():
                            pp.parent.mkdir(parents=True, exist_ok=True)
                            if profile_csv_bytes is not None:
                                pp.write_bytes(profile_csv_bytes)
                            else:
                                pp.write_text(
                                    "chain,residue,interaction_type,distance,angle,comment\n"
                                    "A,PHE295,hydrogen_bond,<=3.8,,backbone NH\n",
                                    encoding="utf-8",
                                )
                    rpose = rc_blk.get("pose")
                    if isinstance(rpose, str):
                        rpp = _within_td(rpose)
                        if rpp is not None and not rpp.exists():
                            rpp.parent.mkdir(parents=True, exist_ok=True)
                            if reference_pose_bytes is not None:
                                rpp.write_bytes(reference_pose_bytes)
                            else:
                                src_comp = sample_dir / "ache_complex.pdb"
                                if src_comp.exists():
                                    shutil.copy2(src_comp, rpp)
                    rlig = rc_blk.get("ligand_reference")
                    if isinstance(rlig, str):
                        rlp = _within_td(rlig)
                        if rlp is not None and not rlp.exists():
                            rlp.parent.mkdir(parents=True, exist_ok=True)
                            if reference_ligand_bytes is not None:
                                rlp.write_bytes(reference_ligand_bytes)
                            else:
                                src_ref = sample_dir / "ache_donepezil_ref.sdf"
                                if src_ref.exists():
                                    shutil.copy2(src_ref, rlp)

        cfg_path = td / "workflow.yaml"
        cfg_path.write_text(yaml_text, encoding="utf-8")

        args = ["validate-config", "--kind", kind, cfg_path.name]
        rc, stdout, stderr, elapsed = _run_cli(args, cwd=td, timeout=25)
        parsed = _parse_outcome(rc, stdout, stderr)
        return {
            **parsed,
            "elapsed_sec": elapsed,
            "cli_command": f"dock2md validate-config --kind {kind} workflow.yaml",
            "stdout": stdout.strip(),
            "stderr": stderr.strip(),
        }
