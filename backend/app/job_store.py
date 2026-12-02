"""Ephemeral background job queue for long-running (up to 150-pose) PLIP workflows.

Bypasses Render Free's ~100 s synchronous HTTP proxy timeout while keeping RAM
flat (~140-200 MB) by running one `python -m dock2md` subprocess at a time and
evicting finished job directories on an LRU + TTL schedule.
"""

from __future__ import annotations

import asyncio
import gc
import io
import shutil
import tempfile
import threading
import time
import uuid
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

from .dock2md_runner import MAX_BATCH_BUILD_COMPLEXES

MAX_RETAINED_JOBS = 4
JOB_TTL_SECONDS = 25 * 60


@dataclass
class JobRecord:
    job_id: str
    status: str = "queued"  # queued | running | done | error
    created_at: float = field(default_factory=time.time)
    started_at: float | None = None
    finished_at: float | None = None
    poses_completed: int = 0
    total_files: int = 0
    last_log: str = "Queued for Dock2MD compute worker..."
    work_dir: Path | None = None
    result: dict[str, Any] | None = None
    error: str | None = None

    def to_status_dict(self) -> dict[str, Any]:
        now = time.time()
        elapsed = (
            round((self.finished_at or now) - self.started_at, 2)
            if self.started_at is not None
            else 0.0
        )
        payload: dict[str, Any] = {
            "job_id": self.job_id,
            "status": self.status,
            "poses_completed": self.poses_completed,
            "total_files": self.total_files,
            "last_log": self.last_log,
            "elapsed_sec": elapsed,
            "error": self.error,
        }
        if self.status == "done" and self.result is not None:
            payload["result"] = self.result
        return payload


class JobStore:
    def __init__(self, semaphore: asyncio.Semaphore) -> None:
        self._semaphore = semaphore
        self._jobs: dict[str, JobRecord] = {}
        self._lock = threading.Lock()

    def _evict_stale(self) -> None:
        now = time.time()
        to_remove: list[str] = []
        finished: list[tuple[float, str]] = []
        for jid, rec in self._jobs.items():
            if rec.status in ("done", "error"):
                age = now - (rec.finished_at or rec.created_at)
                if age > JOB_TTL_SECONDS:
                    to_remove.append(jid)
                else:
                    finished.append((rec.finished_at or rec.created_at, jid))
        finished.sort()
        while len(finished) > MAX_RETAINED_JOBS:
            _, oldest_id = finished.pop(0)
            to_remove.append(oldest_id)
        for jid in set(to_remove):
            rec = self._jobs.pop(jid, None)
            if rec and rec.work_dir and rec.work_dir.exists():
                shutil.rmtree(rec.work_dir, ignore_errors=True)

    def create_job(self, total_files: int = 0) -> JobRecord:
        with self._lock:
            self._evict_stale()
            jid = uuid.uuid4().hex[:12]
            work_dir = Path(tempfile.mkdtemp(prefix=f"d2m_job_{jid}_"))
            rec = JobRecord(job_id=jid, total_files=total_files, work_dir=work_dir)
            self._jobs[jid] = rec
            return rec

    def get(self, job_id: str) -> JobRecord | None:
        with self._lock:
            self._evict_stale()
            return self._jobs.get(job_id)

    def update_progress(self, job_id: str, *, poses_completed: int | None = None, last_log: str | None = None) -> None:
        with self._lock:
            rec = self._jobs.get(job_id)
            if not rec:
                return
            if poses_completed is not None:
                rec.poses_completed = poses_completed
            if last_log:
                rec.last_log = last_log[:220]

    def launch(self, rec: JobRecord, worker_fn: Callable[[JobRecord], dict[str, Any]]) -> None:
        async def _runner() -> None:
            async with self._semaphore:
                with self._lock:
                    rec.status = "running"
                    rec.started_at = time.time()
                    rec.last_log = "Starting Dock2MD workflow..."
                try:
                    result = await asyncio.to_thread(worker_fn, rec)
                    with self._lock:
                        rec.result = result
                        rec.status = "done"
                        rec.finished_at = time.time()
                        rec.last_log = "Completed." if result.get("ok") else (result.get("error") or "Refused.")
                except Exception as exc:
                    with self._lock:
                        rec.error = str(exc)
                        rec.status = "error"
                        rec.finished_at = time.time()
                        rec.last_log = f"Internal error: {exc}"
                finally:
                    gc.collect()

        asyncio.create_task(_runner())

    def get_complex_pdb(self, job_id: str, stem: str) -> str | None:
        rec = self.get(job_id)
        if not rec or not rec.work_dir:
            return None
        safe_name = Path(stem).name
        if not safe_name.endswith(".pdb"):
            safe_name = f"{safe_name}.pdb"
        for rel_dir in (Path("output") / "complexes", Path("complexes_in")):
            comp_dir = (rec.work_dir / rel_dir).resolve()
            if not comp_dir.exists():
                continue
            target = (comp_dir / safe_name).resolve()
            if target.parent == comp_dir and target.exists():
                return target.read_text(encoding="utf-8", errors="replace")
            if rel_dir == Path("complexes_in"):
                for cand in sorted(comp_dir.rglob(safe_name)):
                    resolved = cand.resolve()
                    if resolved.is_relative_to(comp_dir) and resolved.is_file():
                        return resolved.read_text(encoding="utf-8", errors="replace")
        return None

    def build_results_zip(self, job_id: str) -> bytes | None:
        rec = self.get(job_id)
        if not rec or not rec.work_dir:
            return None
        out_dir = rec.work_dir / "output"
        cfg_file = rec.work_dir / "workflow_existing_docking.yaml"
        if not out_dir.exists() and not cfg_file.exists():
            return None

        is_batch_build = (out_dir / "batch_manifest.csv").exists()
        max_complex_pdbs = MAX_BATCH_BUILD_COMPLEXES if is_batch_build else 25

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            if cfg_file.exists():
                zf.write(cfg_file, arcname="workflow_existing_docking.yaml")
            if out_dir.exists():
                for f in sorted(out_dir.rglob("*")):
                    if f.is_file():
                        rel = f.relative_to(out_dir)
                        # Include all tabular/provenance artifacts (incl. batch_manifest.csv) + complexes
                        if rel.parts and rel.parts[0] == "complexes":
                            continue
                        zf.write(f, arcname=str(rel))
                comp_dir = out_dir / "complexes"
                if comp_dir.exists():
                    for pdb in sorted(comp_dir.glob("*.pdb"))[:max_complex_pdbs]:
                        zf.write(pdb, arcname=f"complexes/{pdb.name}")
        return buf.getvalue()
