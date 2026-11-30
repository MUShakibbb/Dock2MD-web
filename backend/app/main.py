"""FastAPI service exposing Dock2MD's 3 core interactive workflows.

Endpoints:
  GET  /health               -> Container readiness + pinned tool versions
  GET  /api/samples          -> Built-in sample presets metadata
  POST /api/reconstruct      -> Real `dock2md reconstruct-ligand`
  POST /api/build            -> Real `dock2md build` (complex generation + gates)
  POST /api/existing-docking -> Real `dock2md interactions --config` (live PLIP + ranking)
  POST /api/validate-config  -> Real `dock2md validate-config` (load-time YAML linter)
"""

from __future__ import annotations

import asyncio
import gc
import os
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .dock2md_runner import (
    probe_runtime_versions,
    run_build_complex,
    run_existing_docking,
    run_reconstruct_ligand,
    run_validate_config,
)
from .samples import (
    BUILD_SAMPLES,
    EXISTING_DOCKING_SAMPLES,
    RECONSTRUCT_SAMPLES,
    list_all_samples,
    sample_path,
)

MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "4"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

raw_origins = os.environ.get("CORS_ORIGINS", "*").strip()
allow_origins = ["*"] if raw_origins == "*" else [o.strip() for o in raw_origins.split(",") if o.strip()]

app = FastAPI(
    title="Dock2MD Live Playground API",
    version="0.5.1",
    description=(
        "Stateless live API invoking the real Dock2MD CLI for ligand reconstruction, "
        "complex generation, live PLIP existing-docking analysis, and YAML contract validation."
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
_CACHED_VERSIONS: dict[str, Any] | None = None


async def _read_upload(upload: UploadFile | None, label: str) -> tuple[str, bytes] | None:
    if upload is None or not upload.filename:
        return None
    data = await upload.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Uploaded {label} exceeds the {MAX_UPLOAD_MB} MB web playground limit.",
        )
    if len(data) == 0:
        raise HTTPException(status_code=400, detail=f"Uploaded {label} is empty.")
    return upload.filename, data


@app.get("/health")
async def health() -> dict[str, Any]:
    global _CACHED_VERSIONS
    if _CACHED_VERSIONS is None:
        _CACHED_VERSIONS = await asyncio.to_thread(probe_runtime_versions)
    return {
        "status": "ok",
        "max_upload_mb": MAX_UPLOAD_MB,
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
        elif spec["reference_file"]:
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


@app.post("/api/existing-docking")
async def api_existing_docking(
    sample_id: str | None = Form(default=None),
    mode: str = Form(default="docking"),
    yaml_text: str = Form(default=""),
    receptor_file: UploadFile | None = File(default=None),
    docking_file: UploadFile | None = File(default=None),
    reference_file: UploadFile | None = File(default=None),
    interactions_csv_file: UploadFile | None = File(default=None),
    summary_csv_file: UploadFile | None = File(default=None),
    coordinates_csv_file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    rec_upload = await _read_upload(receptor_file, "receptor file")
    dock_upload = await _read_upload(docking_file, "docking pose file")
    ref_upload = await _read_upload(reference_file, "reference ligand")
    icsv_upload = await _read_upload(interactions_csv_file, "interactions.csv")
    scsv_upload = await _read_upload(summary_csv_file, "interactions.summary.csv")
    ccsv_upload = await _read_upload(coordinates_csv_file, "interactions.coordinates.csv")

    receptor_bytes = None
    receptor_filename = None
    docking_files: list[tuple[str, bytes]] = []
    ligand_files: list[tuple[str, bytes]] = []
    interactions_csv_bytes = None
    summary_csv_bytes = None
    coordinates_csv_bytes = None

    if sample_id and sample_id in EXISTING_DOCKING_SAMPLES:
        spec = EXISTING_DOCKING_SAMPLES[sample_id]
        mode = spec["mode"]
        if not yaml_text.strip():
            yaml_text = spec["yaml_template"]
        if mode == "docking":
            if rec_upload:
                receptor_filename, receptor_bytes = rec_upload
            else:
                receptor_filename = spec["receptor_file"]
                receptor_bytes = sample_path(receptor_filename).read_bytes()
            if dock_upload:
                docking_files = [dock_upload]
            else:
                docking_files = [("donepezil.pdbqt", sample_path(spec["docking_file"]).read_bytes())]
            if ref_upload:
                # Match the docking filename stem so Dock2MD auto-pairs reference chemistry
                stem = os.path.splitext(docking_files[0][0])[0]
                ext = os.path.splitext(ref_upload[0])[1] or ".sdf"
                ligand_files = [(f"{stem}{ext}", ref_upload[1])]
            elif spec.get("reference_file"):
                stem = os.path.splitext(docking_files[0][0])[0]
                ligand_files = [(f"{stem}.sdf", sample_path(spec["reference_file"]).read_bytes())]
        else:
            interactions_csv_bytes = (
                icsv_upload[1] if icsv_upload else sample_path(spec["interactions_csv"]).read_bytes()
            )
            summary_csv_bytes = scsv_upload[1] if scsv_upload else sample_path(spec["summary_csv"]).read_bytes()
            coordinates_csv_bytes = (
                ccsv_upload[1]
                if ccsv_upload
                else sample_path(spec["coordinates_csv"]).read_bytes()
            )
            if rec_upload:
                receptor_filename, receptor_bytes = rec_upload
            elif spec.get("receptor_file"):
                receptor_filename = spec["receptor_file"]
                receptor_bytes = sample_path(receptor_filename).read_bytes()
    else:
        if not yaml_text.strip():
            raise HTTPException(status_code=400, detail="Provide workflow YAML text or choose a sample_id.")
        if mode == "docking":
            if rec_upload is None or dock_upload is None:
                raise HTTPException(
                    status_code=400,
                    detail="Upload both receptor_file and docking_file for live PLIP docking mode.",
                )
            receptor_filename, receptor_bytes = rec_upload
            docking_files = [dock_upload]
            if ref_upload:
                stem = os.path.splitext(dock_upload[0])[0]
                ext = os.path.splitext(ref_upload[0])[1] or ".sdf"
                ligand_files = [(f"{stem}{ext}", ref_upload[1])]
        else:
            if icsv_upload is None or scsv_upload is None:
                raise HTTPException(
                    status_code=400,
                    detail="Upload both interactions.csv and interactions.summary.csv for interactions_csv mode.",
                )
            interactions_csv_bytes = icsv_upload[1]
            summary_csv_bytes = scsv_upload[1]
            coordinates_csv_bytes = ccsv_upload[1] if ccsv_upload else None

    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(
            run_existing_docking,
            yaml_text=yaml_text,
            mode=mode,
            receptor_bytes=receptor_bytes,
            receptor_filename=receptor_filename,
            docking_files=docking_files,
            ligand_files=ligand_files,
            interactions_csv_bytes=interactions_csv_bytes,
            summary_csv_bytes=summary_csv_bytes,
            coordinates_csv_bytes=coordinates_csv_bytes,
        )
        gc.collect()
    return result


@app.post("/api/validate-config")
async def api_validate_config(
    yaml_text: str = Form(...),
    kind: str = Form(default="interactions"),
) -> dict[str, Any]:
    async with _COMPUTE_SEMAPHORE:
        result = await asyncio.to_thread(run_validate_config, yaml_text=yaml_text, kind=kind)
    return result
