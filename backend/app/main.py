"""FastAPI service exposing Dock2MD's core interactive workflows.

Endpoints:
  GET  /health                         -> Container readiness + pinned tool versions + pose/batch limits
  GET  /api/samples                    -> Built-in sample presets metadata
  POST /api/reconstruct                -> Real `dock2md reconstruct-ligand`
  POST /api/build                      -> Real `dock2md build` (single complex generation + gates)
  POST /api/batch-build/jobs           -> Async bulk `dock2md batch` (up to 60 files / 100 complexes)
  POST /api/existing-docking           -> Sync `dock2md interactions --config` (small runs / compat)
  POST /api/existing-docking/jobs      -> Async background job (up to 150 poses, multi-file/ZIP, full ranking)
  GET  /api/jobs/{job_id}              -> Poll live progress + fetch structured result
  GET  /api/jobs/{job_id}/complex/{k}  -> Fetch any reconstructed complex PDB on demand for 3Dmol.js
  GET  /api/jobs/{job_id}/download.zip -> Download full Dock2MD output bundle (.zip)
  POST /api/validate-config            -> Real `dock2md validate-config` (load-time YAML linter)
"""

from __future__ import annotations

import asyncio
import gc
import os
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .dock2md_runner import (
    JOB_TIMEOUT_SEC,
    MAX_BATCH_BUILD_COMPLEXES,
    MAX_BATCH_BUILD_FILES,
    MAX_LIVE_POSES,
    execute_batch_build_in_dir,
    execute_existing_docking_in_dir,
    probe_runtime_versions,
    run_build_complex,
    run_existing_docking,
    run_reconstruct_ligand,
    run_validate_config,
)
from .job_store import JobRecord, JobStore
from .samples import (
    BATCH_BUILD_SAMPLES,
    BUILD_SAMPLES,
    EXISTING_DOCKING_SAMPLES,
    RECONSTRUCT_SAMPLES,
    list_all_samples,
    sample_path,
)

MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "4"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
MAX_BATCH_UPLOAD_MB = int(os.environ.get("MAX_BATCH_UPLOAD_MB", "25"))
MAX_BATCH_UPLOAD_BYTES = MAX_BATCH_UPLOAD_MB * 1024 * 1024

raw_origins = os.environ.get("CORS_ORIGINS", "*").strip()
allow_origins = ["*"] if raw_origins == "*" else [o.strip() for o in raw_origins.split(",") if o.strip()]

app = FastAPI(
    title="Dock2MD Live Playground API",
    version="0.5.1",
    description=(
        "Stateless live API invoking the real Dock2MD CLI for ligand reconstruction, "
        "complex generation, live PLIP 3.0.0 existing-docking analysis (up to 150 poses via async jobs), "
        "full ranking/requirements support, and YAML contract validation."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Serialize heavy compute subprocesses so concurrent visitors never exceed 512 MB RAM on Render Free.
_COMPUTE_SEMAPHORE = asyncio.Semaphore(1)
_JOB_STORE = JobStore(_COMPUTE_SEMAPHORE)
_CACHED_VERSIONS: dict[str, Any] | None = None


async def _read_upload(upload: UploadFile | None, label: str, max_bytes: int = MAX_UPLOAD_BYTES) -> tuple[str, bytes] | None:
    if upload is None or not upload.filename:
        return None
    data = await upload.read()
    if len(data) > max_bytes:
        mb = max_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=413,
            detail=f"Uploaded {label} exceeds the {mb} MB web playground limit.",
        )
    if len(data) == 0:
        raise HTTPException(status_code=400, detail=f"Uploaded {label} is empty.")
    return upload.filename, data


async def _read_upload_list(
    uploads: list[UploadFile] | None, label: str, max_total_bytes: int = MAX_BATCH_UPLOAD_BYTES
) -> list[tuple[str, bytes]]:
    if not uploads:
        return []
    out: list[tuple[str, bytes]] = []
    total = 0
    for up in uploads:
        if not up or not up.filename:
            continue
        data = await up.read()
        if not data:
            continue
        total += len(data)
        if total > max_total_bytes:
            mb = max_total_bytes // (1024 * 1024)
            raise HTTPException(
                status_code=413,
                detail=f"Total uploaded {label} exceeds the {mb} MB batch limit.",
            )
        out.append((up.filename, data))
    return out


@app.get("/health")
async def health() -> dict[str, Any]:
    global _CACHED_VERSIONS
    if _CACHED_VERSIONS is None:
        _CACHED_VERSIONS = await asyncio.to_thread(probe_runtime_versions)
    return {
        "status": "ok",
        "max_upload_mb": MAX_UPLOAD_MB,
        "max_batch_upload_mb": MAX_BATCH_UPLOAD_MB,
        "max_live_poses": MAX_LIVE_POSES,
        "max_batch_build_files": MAX_BATCH_BUILD_FILES,
        "max_batch_build_complexes": MAX_BATCH_BUILD_COMPLEXES,
        "versions": _CACHED_VERSIONS,
    }


@app.get("/api/samples")
async def get_samples() -> dict[str, Any]:
    return list_all_samples()


@app.post("/api/reconstruct")
async def api_reconstruct(
    sample_id: str | None = Form(default=None),
    pose_kind: str = Form(default="complex"),
    pose_index: int = Form(default=1),
    ligand_resname: str | None = Form(default=None),
    reference_smiles: str | None = Form(default=None),
    pose_file: UploadFile | None = File(default=None),
    reference_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    pose_upload = await _read_upload(pose_file, "pose file")
    ref_upload = await _read_upload(reference_file, "reference ligand")

    if sample_id and sample_id in RECONSTRUCT_SAMPLES:
        spec = RECONSTRUCT_SAMPLES[sample_id]
        if pose_upload:
            pose_filename, pose_bytes = pose_upload
        else:
            pose_filename = spec["pose_file"]
            pose_bytes = sample_path(pose_filename).read_bytes()
            pose_kind = spec["pose_kind"]
        if ref_upload:
            ref_filename, ref_bytes = ref_upload
            reference_smiles = None
        elif reference_smiles and reference_smiles.strip():
            ref_filename, ref_bytes = None, None
        else:
            ref_filename = spec["reference_file"]
            ref_bytes = sample_path(ref_filename).read_bytes()
    else:
        if pose_upload is None:
            raise HTTPException(status_code=400, detail="Provide a sample_id or upload pose_file.")
        pose_filename, pose_bytes = pose_upload
        ref_filename, ref_bytes = ref_upload if ref_upload else (None, None)

    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(
            run_reconstruct_ligand,
            pose_bytes=pose_bytes,
            pose_filename=pose_filename,
            pose_kind=pose_kind,
            reference_bytes=ref_bytes,
            reference_filename=ref_filename,
            reference_smiles=reference_smiles,
            pose_index=pose_index,
            ligand_resname=ligand_resname,
        )
        gc.collect()
    return result


@app.post("/api/build")
async def api_build(
    sample_id: str | None = Form(default=None),
    mode: str = Form(default="md"),
    engine: str = Form(default="vina"),
    pose: str = Form(default="1"),
    include_hetatm: bool = Form(default=False),
    omit_sample_reference: bool = Form(default=False),
    reference_smiles: str | None = Form(default=None),
    receptor_file: UploadFile | None = File(default=None),
    docking_file: UploadFile | None = File(default=None),
    reference_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    rec_upload = await _read_upload(receptor_file, "receptor file")
    dock_upload = await _read_upload(docking_file, "docking pose file")
    ref_upload = await _read_upload(reference_file, "reference ligand")

    if sample_id and sample_id in BUILD_SAMPLES:
        spec = BUILD_SAMPLES[sample_id]
        rec_filename, rec_bytes = (
            rec_upload if rec_upload else (spec["receptor_file"], sample_path(spec["receptor_file"]).read_bytes())
        )
        dock_filename, dock_bytes = (
            dock_upload if dock_upload else (spec["docking_file"], sample_path(spec["docking_file"]).read_bytes())
        )
        if ref_upload:
            ref_filename, ref_bytes = ref_upload
            reference_smiles = None
        elif reference_smiles and reference_smiles.strip():
            ref_filename, ref_bytes = None, None
        elif spec["reference_file"] and not omit_sample_reference:
            ref_filename = spec["reference_file"]
            ref_bytes = sample_path(ref_filename).read_bytes()
        else:
            ref_filename, ref_bytes = None, None
        mode = mode or spec["mode"]
        engine = engine or spec["engine"]
        pose = pose or spec["pose"]
    else:
        if rec_upload is None or dock_upload is None:
            raise HTTPException(
                status_code=400,
                detail="Provide a sample_id or upload both receptor_file and docking_file.",
            )
        rec_filename, rec_bytes = rec_upload
        dock_filename, dock_bytes = dock_upload
        ref_filename, ref_bytes = ref_upload if ref_upload else (None, None)

    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(
            run_build_complex,
            receptor_bytes=rec_bytes,
            receptor_filename=rec_filename,
            docking_bytes=dock_bytes,
            docking_filename=dock_filename,
            reference_bytes=ref_bytes,
            reference_filename=ref_filename,
            reference_smiles=reference_smiles,
            mode=mode,
            engine=engine,
            pose=pose,
            include_hetatm=include_hetatm,
        )
        gc.collect()
    return result


@app.post("/api/batch-build/jobs")
async def api_create_batch_build_job(
    sample_id: str | None = Form(default=None),
    engine: str = Form(default="vina"),
    mode: str = Form(default="md"),
    pose: str = Form(default="1"),
    include_hetatm: bool = Form(default=False),
    omit_sample_reference: bool = Form(default=False),
    receptor_file: UploadFile | None = File(default=None),
    docking_files: list[UploadFile] | None = File(default=None),
    ligand_files: list[UploadFile] | None = File(default=None),
) -> dict[str, Any]:
    """Queue an async `dock2md batch` job supporting up to 60 docking files and 100 complexes."""
    rec_upload = await _read_upload(receptor_file, "receptor file", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    all_dock = await _read_upload_list(docking_files, "docking files", max_total_bytes=MAX_BATCH_UPLOAD_BYTES)
    all_lig = await _read_upload_list(ligand_files, "ligand reference files", max_total_bytes=MAX_BATCH_UPLOAD_BYTES)

    total_upload_bytes = (
        (len(rec_upload[1]) if rec_upload else 0)
        + sum(len(b) for _, b in all_dock)
        + sum(len(b) for _, b in all_lig)
    )
    if total_upload_bytes > MAX_BATCH_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Total uploaded batch files exceed the {MAX_BATCH_UPLOAD_MB} MB batch limit.",
        )

    if sample_id and sample_id in BATCH_BUILD_SAMPLES:
        spec = BATCH_BUILD_SAMPLES[sample_id]
        rec_filename, rec_bytes = (
            rec_upload
            if rec_upload
            else (spec["receptor_file"], sample_path(spec["receptor_file"]).read_bytes())
        )
        if not all_dock:
            all_dock = [
                (dest_name, sample_path(src_file).read_bytes())
                for dest_name, src_file in spec["docking_entries"]
            ]
            if not all_lig and not omit_sample_reference and spec.get("ligand_entries"):
                all_lig = [
                    (dest_name, sample_path(src_file).read_bytes())
                    for dest_name, src_file in spec["ligand_entries"]
                ]
        engine = engine or spec["engine"]
        mode = mode or spec["mode"]
        pose = pose or spec["pose"]
    elif sample_id:
        raise HTTPException(status_code=400, detail=f"Unknown batch-build sample_id '{sample_id}'.")
    else:
        if rec_upload is None or not all_dock:
            raise HTTPException(
                status_code=400,
                detail="Provide sample_id='ache_bulk_demo' or upload both receptor_file and docking_files.",
            )
        rec_filename, rec_bytes = rec_upload

    rec = _JOB_STORE.create_job(total_files=len(all_dock))

    def _worker(job: JobRecord) -> dict[str, Any]:
        assert job.work_dir is not None
        res = execute_batch_build_in_dir(
            job.work_dir,
            receptor_bytes=rec_bytes,
            receptor_filename=rec_filename,
            docking_items=all_dock,
            ligand_items=all_lig or None,
            engine=engine,
            mode=mode,
            pose=pose,
            include_hetatm=include_hetatm,
            on_progress=lambda poses_done, line: _JOB_STORE.update_progress(
                job.job_id, poses_completed=poses_done, last_log=line
            ),
            timeout_sec=JOB_TIMEOUT_SEC,
        )
        res["job_id"] = job.job_id
        res["has_zip"] = bool(res.get("ok") or res.get("built_count", 0) > 0)
        return res

    _JOB_STORE.launch(rec, _worker)
    return {
        "job_id": rec.job_id,
        "status": rec.status,
        "max_batch_build_files": MAX_BATCH_BUILD_FILES,
        "max_batch_build_complexes": MAX_BATCH_BUILD_COMPLEXES,
    }


async def _prepare_existing_docking_kwargs(
    *,
    sample_id: str | None,
    mode: str,
    yaml_text: str,
    keep_complexes: bool,
    profile_csv_text: str | None,
    receptor_file: UploadFile | None,
    docking_file: UploadFile | None,
    docking_files: list[UploadFile] | None,
    reference_file: UploadFile | None,
    ligand_files: list[UploadFile] | None,
    complex_files: list[UploadFile] | None,
    interactions_csv_file: UploadFile | None,
    summary_csv_file: UploadFile | None,
    coordinates_csv_file: UploadFile | None,
    scores_input_file: UploadFile | None,
    reference_pose_file: UploadFile | None,
    reference_ligand_file: UploadFile | None,
    profile_csv_file: UploadFile | None,
) -> dict[str, Any]:
    rec_upload = await _read_upload(receptor_file, "receptor file", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    single_dock = await _read_upload(docking_file, "docking pose file", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    multi_dock = await _read_upload_list(docking_files, "docking files")
    all_dock: list[tuple[str, bytes]] = ([single_dock] if single_dock else []) + multi_dock

    single_ref = await _read_upload(reference_file, "reference ligand", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    multi_lig = await _read_upload_list(ligand_files, "ligand reference files")
    all_lig: list[tuple[str, bytes]] = ([single_ref] if single_ref else []) + multi_lig

    all_comp = await _read_upload_list(complex_files, "complex PDB files")
    icsv_upload = await _read_upload(interactions_csv_file, "interactions.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    scsv_upload = await _read_upload(summary_csv_file, "interactions.summary.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    ccsv_upload = await _read_upload(
        coordinates_csv_file, "interactions.coordinates.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES
    )
    scores_upload = await _read_upload(scores_input_file, "scores_input CSV", max_bytes=MAX_UPLOAD_BYTES)
    ref_pose_upload = await _read_upload(reference_pose_file, "reference pose", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    ref_lig_upload = await _read_upload(reference_ligand_file, "reference ligand", max_bytes=MAX_UPLOAD_BYTES)
    prof_upload = await _read_upload(profile_csv_file, "interaction_profile.csv", max_bytes=MAX_UPLOAD_BYTES)

    profile_csv_bytes = (
        prof_upload[1]
        if prof_upload
        else (profile_csv_text.encode("utf-8") if profile_csv_text and profile_csv_text.strip() else None)
    )

    receptor_bytes = rec_upload[1] if rec_upload else None
    receptor_filename = rec_upload[0] if rec_upload else None
    interactions_csv_bytes = icsv_upload[1] if icsv_upload else None
    summary_csv_bytes = scsv_upload[1] if scsv_upload else None
    coordinates_csv_bytes = ccsv_upload[1] if ccsv_upload else None

    if sample_id and sample_id in EXISTING_DOCKING_SAMPLES:
        spec = EXISTING_DOCKING_SAMPLES[sample_id]
        mode = spec["mode"]
        yaml_provided = bool(yaml_text.strip())
        if not yaml_provided:
            yaml_text = spec["yaml_template"]
        if mode == "docking":
            used_sample_dock = False
            if receptor_bytes is None:
                receptor_filename = spec["receptor_file"]
                receptor_bytes = sample_path(receptor_filename).read_bytes()
            if not all_dock:
                all_dock = [("donepezil.pdbqt", sample_path(spec["docking_file"]).read_bytes())]
                used_sample_dock = True
            wants_sample_lig = not yaml_provided or any(
                line.lstrip().startswith("ligand_dir:") for line in yaml_text.splitlines()
            )
            if not all_lig and used_sample_dock and wants_sample_lig and spec.get("reference_file"):
                stem = os.path.splitext(all_dock[0][0])[0]
                all_lig = [(f"{stem}.sdf", sample_path(spec["reference_file"]).read_bytes())]
            elif (
                len(all_dock) == 1
                and len(all_lig) == 1
                and not all_dock[0][0].lower().endswith(".zip")
                and not all_lig[0][0].lower().endswith(".zip")
            ):
                # Convenience stem-pairing when a single docking file + single reference ligand are uploaded
                stem = os.path.splitext(all_dock[0][0])[0]
                ext = os.path.splitext(all_lig[0][0])[1] or ".sdf"
                all_lig = [(f"{stem}{ext}", all_lig[0][1])]
        elif mode == "complexes":
            if not all_comp:
                comp_file = spec["complex_file"]
                all_comp = [(comp_file, sample_path(comp_file).read_bytes())]
        elif mode == "interactions_csv":
            used_sample_icsv = False
            if interactions_csv_bytes is None:
                interactions_csv_bytes = sample_path(spec["interactions_csv"]).read_bytes()
                used_sample_icsv = True
            if summary_csv_bytes is None:
                summary_csv_bytes = sample_path(spec["summary_csv"]).read_bytes()
            if coordinates_csv_bytes is None and used_sample_icsv and spec.get("coordinates_csv"):
                coordinates_csv_bytes = sample_path(spec["coordinates_csv"]).read_bytes()
            wants_sample_rec = not yaml_provided or any(
                line.lstrip().startswith("receptor:") for line in yaml_text.splitlines()
            )
            if receptor_bytes is None and wants_sample_rec and spec.get("receptor_file"):
                receptor_filename = spec["receptor_file"]
                receptor_bytes = sample_path(receptor_filename).read_bytes()
            if profile_csv_bytes is None and spec.get("profile_csv_text"):
                profile_csv_bytes = str(spec["profile_csv_text"]).encode("utf-8")
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported sample mode '{mode}'.")
    else:
        if not yaml_text.strip():
            raise HTTPException(status_code=400, detail="Provide workflow YAML text or choose a sample_id.")
        if mode == "docking":
            if receptor_bytes is None or not all_dock:
                raise HTTPException(
                    status_code=400,
                    detail="Upload both a receptor PDB/PDBQT and at least one docking file (or ZIP) for docking mode.",
                )
            if (
                len(all_dock) == 1
                and len(all_lig) == 1
                and not all_dock[0][0].lower().endswith(".zip")
                and not all_lig[0][0].lower().endswith(".zip")
            ):
                stem = os.path.splitext(all_dock[0][0])[0]
                ext = os.path.splitext(all_lig[0][0])[1] or ".sdf"
                all_lig = [(f"{stem}{ext}", all_lig[0][1])]
        elif mode == "complexes":
            if not all_comp:
                raise HTTPException(status_code=400, detail="Upload at least one complex PDB (or ZIP) for complexes mode.")
        elif mode == "interactions_csv":
            if interactions_csv_bytes is None or summary_csv_bytes is None:
                raise HTTPException(
                    status_code=400,
                    detail="Upload both interactions.csv and interactions.summary.csv for interactions_csv mode.",
                )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid mode '{mode}'. Expected 'docking', 'complexes', or 'interactions_csv'.",
            )

    return {
        "yaml_text": yaml_text,
        "mode": mode,
        "receptor_bytes": receptor_bytes,
        "receptor_filename": receptor_filename,
        "docking_files": all_dock,
        "ligand_files": all_lig,
        "complex_files": all_comp,
        "interactions_csv_bytes": interactions_csv_bytes,
        "summary_csv_bytes": summary_csv_bytes,
        "coordinates_csv_bytes": coordinates_csv_bytes,
        "scores_input_bytes": scores_upload[1] if (scores_upload and mode == "docking") else None,
        "reference_pose_bytes": ref_pose_upload[1] if ref_pose_upload else None,
        "reference_pose_filename": ref_pose_upload[0] if ref_pose_upload else None,
        "reference_ligand_bytes": ref_lig_upload[1] if ref_lig_upload else None,
        "reference_ligand_filename": ref_lig_upload[0] if ref_lig_upload else None,
        "profile_csv_bytes": profile_csv_bytes,
        "keep_complexes": keep_complexes,
    }


@app.post("/api/existing-docking")
async def api_existing_docking(
    sample_id: str | None = Form(default=None),
    mode: str = Form(default="docking"),
    yaml_text: str = Form(default=""),
    keep_complexes: bool = Form(default=True),
    profile_csv_text: str | None = Form(default=None),
    receptor_file: UploadFile | None = File(default=None),
    docking_file: UploadFile | None = File(default=None),
    docking_files: list[UploadFile] | None = File(default=None),
    reference_file: UploadFile | None = File(default=None),
    ligand_files: list[UploadFile] | None = File(default=None),
    complex_files: list[UploadFile] | None = File(default=None),
    interactions_csv_file: UploadFile | None = File(default=None),
    summary_csv_file: UploadFile | None = File(default=None),
    coordinates_csv_file: UploadFile | None = File(default=None),
    scores_input_file: UploadFile | None = File(default=None),
    reference_pose_file: UploadFile | None = File(default=None),
    reference_ligand_file: UploadFile | None = File(default=None),
    profile_csv_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    kwargs = await _prepare_existing_docking_kwargs(
        sample_id=sample_id,
        mode=mode,
        yaml_text=yaml_text,
        keep_complexes=keep_complexes,
        profile_csv_text=profile_csv_text,
        receptor_file=receptor_file,
        docking_file=docking_file,
        docking_files=docking_files,
        reference_file=reference_file,
        ligand_files=ligand_files,
        complex_files=complex_files,
        interactions_csv_file=interactions_csv_file,
        summary_csv_file=summary_csv_file,
        coordinates_csv_file=coordinates_csv_file,
        scores_input_file=scores_input_file,
        reference_pose_file=reference_pose_file,
        reference_ligand_file=reference_ligand_file,
        profile_csv_file=profile_csv_file,
    )
    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(run_existing_docking, **kwargs)
        gc.collect()
    return result


@app.post("/api/existing-docking/jobs")
async def api_create_existing_docking_job(
    sample_id: str | None = Form(default=None),
    mode: str = Form(default="docking"),
    yaml_text: str = Form(default=""),
    keep_complexes: bool = Form(default=True),
    profile_csv_text: str | None = Form(default=None),
    receptor_file: UploadFile | None = File(default=None),
    docking_file: UploadFile | None = File(default=None),
    docking_files: list[UploadFile] | None = File(default=None),
    reference_file: UploadFile | None = File(default=None),
    ligand_files: list[UploadFile] | None = File(default=None),
    complex_files: list[UploadFile] | None = File(default=None),
    interactions_csv_file: UploadFile | None = File(default=None),
    summary_csv_file: UploadFile | None = File(default=None),
    coordinates_csv_file: UploadFile | None = File(default=None),
    scores_input_file: UploadFile | None = File(default=None),
    reference_pose_file: UploadFile | None = File(default=None),
    reference_ligand_file: UploadFile | None = File(default=None),
    profile_csv_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    """Queue an async PLIP/ranking workflow job supporting up to 150 poses cleanly."""
    kwargs = await _prepare_existing_docking_kwargs(
        sample_id=sample_id,
        mode=mode,
        yaml_text=yaml_text,
        keep_complexes=keep_complexes,
        profile_csv_text=profile_csv_text,
        receptor_file=receptor_file,
        docking_file=docking_file,
        docking_files=docking_files,
        reference_file=reference_file,
        ligand_files=ligand_files,
        complex_files=complex_files,
        interactions_csv_file=interactions_csv_file,
        summary_csv_file=summary_csv_file,
        coordinates_csv_file=coordinates_csv_file,
        scores_input_file=scores_input_file,
        reference_pose_file=reference_pose_file,
        reference_ligand_file=reference_ligand_file,
        profile_csv_file=profile_csv_file,
    )
    total_files = len(kwargs.get("docking_files") or []) or len(kwargs.get("complex_files") or []) or 1
    rec = _JOB_STORE.create_job(total_files=total_files)

    def _worker(job: JobRecord) -> dict[str, Any]:
        assert job.work_dir is not None
        res = execute_existing_docking_in_dir(
            job.work_dir,
            **kwargs,
            inline_complex_limit=3,
            timeout=JOB_TIMEOUT_SEC,
            on_progress=lambda poses_done, line: _JOB_STORE.update_progress(
                job.job_id, poses_completed=poses_done, last_log=line
            ),
        )
        res["job_id"] = job.job_id
        res["has_zip"] = bool(res.get("ok"))
        return res

    _JOB_STORE.launch(rec, _worker)
    return {
        "job_id": rec.job_id,
        "status": rec.status,
        "max_live_poses": MAX_LIVE_POSES,
    }


@app.get("/api/jobs/{job_id}")
async def api_get_job(job_id: str) -> dict[str, Any]:
    rec = _JOB_STORE.get(job_id)
    if rec is None:
        raise HTTPException(
            status_code=404,
            detail="Job not found or expired (jobs stay available for 25 minutes on ephemeral containers).",
        )
    return rec.to_status_dict()


@app.get("/api/jobs/{job_id}/complex/{stem}")
async def api_get_job_complex(job_id: str, stem: str) -> dict[str, str]:
    pdb = _JOB_STORE.get_complex_pdb(job_id, stem)
    if pdb is None:
        raise HTTPException(status_code=404, detail=f"Complex '{stem}' not found for job '{job_id}'.")
    return {"key": stem, "pdb": pdb}


@app.get("/api/jobs/{job_id}/download.zip")
async def api_download_job_zip(job_id: str) -> Response:
    zbytes = _JOB_STORE.build_results_zip(job_id)
    if zbytes is None:
        raise HTTPException(status_code=404, detail="Job results archive not available or expired.")
    return Response(
        content=zbytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="dock2md_results_{job_id}.zip"'},
    )


@app.post("/api/validate-config")
async def api_validate_config(
    yaml_text: str = Form(...),
    kind: str = Form(default="interactions"),
    mode: str | None = Form(default=None),
    sample_id: str | None = Form(default=None),
    profile_csv_text: str | None = Form(default=None),
    receptor: UploadFile | None = File(default=None),
    receptor_file: UploadFile | None = File(default=None),
    docking_files: list[UploadFile] | None = File(default=None),
    ligand_files: list[UploadFile] | None = File(default=None),
    complex_files: list[UploadFile] | None = File(default=None),
    interactions_csv: UploadFile | None = File(default=None),
    interactions_csv_file: UploadFile | None = File(default=None),
    summary_csv: UploadFile | None = File(default=None),
    summary_csv_file: UploadFile | None = File(default=None),
    coordinates_csv: UploadFile | None = File(default=None),
    coordinates_csv_file: UploadFile | None = File(default=None),
    scores_input: UploadFile | None = File(default=None),
    scores_input_file: UploadFile | None = File(default=None),
    reference_pose: UploadFile | None = File(default=None),
    reference_pose_file: UploadFile | None = File(default=None),
    reference_ligand: UploadFile | None = File(default=None),
    reference_ligand_file: UploadFile | None = File(default=None),
    profile_csv: UploadFile | None = File(default=None),
    profile_csv_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    rec_up = await _read_upload(receptor or receptor_file, "receptor file", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    dock_ups = await _read_upload_list(docking_files, "docking files")
    lig_ups = await _read_upload_list(ligand_files, "ligand files")
    comp_ups = await _read_upload_list(complex_files, "complex PDB files")
    icsv_up = await _read_upload(interactions_csv or interactions_csv_file, "interactions.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    scsv_up = await _read_upload(summary_csv or summary_csv_file, "interactions.summary.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    ccsv_up = await _read_upload(coordinates_csv or coordinates_csv_file, "interactions.coordinates.csv", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    scores_up = await _read_upload(scores_input or scores_input_file, "scores_input CSV", max_bytes=MAX_UPLOAD_BYTES)
    ref_pose_up = await _read_upload(reference_pose or reference_pose_file, "reference pose", max_bytes=MAX_BATCH_UPLOAD_BYTES)
    ref_lig_up = await _read_upload(reference_ligand or reference_ligand_file, "reference ligand", max_bytes=MAX_UPLOAD_BYTES)
    prof_up = await _read_upload(profile_csv or profile_csv_file, "interaction_profile.csv", max_bytes=MAX_UPLOAD_BYTES)

    prof_bytes = (
        prof_up[1]
        if prof_up
        else (profile_csv_text.encode("utf-8") if profile_csv_text and profile_csv_text.strip() else None)
    )

    rec_bytes = rec_up[1] if rec_up else None
    rec_name = rec_up[0] if rec_up else None
    icsv_bytes = icsv_up[1] if icsv_up else None
    scsv_bytes = scsv_up[1] if scsv_up else None
    ccsv_bytes = ccsv_up[1] if ccsv_up else None

    if sample_id and sample_id in EXISTING_DOCKING_SAMPLES:
        spec = EXISTING_DOCKING_SAMPLES[sample_id]
        if rec_bytes is None and spec.get("receptor_file"):
            rec_name = spec["receptor_file"]
            rec_bytes = sample_path(rec_name).read_bytes()
        if not dock_ups and spec.get("docking_file"):
            dock_ups = [("donepezil.pdbqt", sample_path(spec["docking_file"]).read_bytes())]
        if not lig_ups and spec.get("reference_file"):
            lig_ups = [("donepezil.sdf", sample_path(spec["reference_file"]).read_bytes())]
        if not comp_ups and spec.get("complex_file"):
            comp_ups = [(spec["complex_file"], sample_path(spec["complex_file"]).read_bytes())]
        if icsv_bytes is None and spec.get("interactions_csv"):
            icsv_bytes = sample_path(spec["interactions_csv"]).read_bytes()
        if scsv_bytes is None and spec.get("summary_csv"):
            scsv_bytes = sample_path(spec["summary_csv"]).read_bytes()
        if ccsv_bytes is None and spec.get("coordinates_csv"):
            ccsv_bytes = sample_path(spec["coordinates_csv"]).read_bytes()
        if prof_bytes is None and spec.get("profile_csv_text"):
            prof_bytes = str(spec["profile_csv_text"]).encode("utf-8")

    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(
            run_validate_config,
            yaml_text=yaml_text,
            kind=kind,
            mode=mode,
            sample_id=sample_id,
            receptor_bytes=rec_bytes,
            receptor_filename=rec_name,
            docking_files=dock_ups or None,
            ligand_files=lig_ups or None,
            complex_files=comp_ups or None,
            interactions_csv_bytes=icsv_bytes,
            summary_csv_bytes=scsv_bytes,
            coordinates_csv_bytes=ccsv_bytes,
            scores_input_bytes=scores_up[1] if scores_up else None,
            reference_pose_bytes=ref_pose_up[1] if ref_pose_up else None,
            reference_pose_filename=ref_pose_up[0] if ref_pose_up else None,
            reference_ligand_bytes=ref_lig_up[1] if ref_lig_up else None,
            reference_ligand_filename=ref_lig_up[0] if ref_lig_up else None,
            profile_csv_bytes=prof_bytes,
        )
    return result
