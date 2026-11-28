"""
FrameLens Local Training Worker — FastAPI Server (Windows-ready)
Binds strictly to 127.0.0.1 (localhost) with Bearer token auth, CORS origin allowlist,
SQLite state persistence, real hardware telemetry, rea-video baseline execution,
and CutNet feature extraction + Scikit-learn + ONNX training.
"""

from __future__ import annotations

import hmac
import json
import os
import platform
import secrets
import shutil
import sqlite3
import subprocess
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from baseline_rea import detect_rea_video_engine, run_rea_video_baseline
from cutnet import run_cutnet_training_job
from research_models import validate_p2_training_gate

WORKER_VERSION = "1.0.0"
BASE_DIR = Path(__file__).resolve().parent
WORKSPACE_DIR = Path(os.environ.get("FRAMELENS_WORKSPACE_DIR", BASE_DIR / "workspace")).resolve()
WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = WORKSPACE_DIR / "worker_state.sqlite3"

WORKER_TOKEN = os.environ.get("FRAMELENS_WORKER_TOKEN") or secrets.token_urlsafe(32)

DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
EXTRA_ORIGINS = [
    o.strip()
    for o in os.environ.get("FRAMELENS_ALLOWED_ORIGINS", "").split(",")
    if o.strip()
]
ALLOWED_ORIGINS = list(dict.fromkeys(DEFAULT_ORIGINS + EXTRA_ORIGINS))

CANCEL_FLAGS: Dict[str, threading.Event] = {}
DB_LOCK = threading.Lock()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS training_jobs (
                    id TEXT PRIMARY KEY,
                    payload_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS benchmark_runs (
                    id TEXT PRIMARY KEY,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def save_job_record(job: Dict[str, Any]) -> None:
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        try:
            conn.execute(
                """
                INSERT INTO training_jobs (id, payload_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at
                """,
                (job["id"], json.dumps(job), job["updatedAt"]),
            )
            conn.commit()
        finally:
            conn.close()


def load_job_record(job_id: str) -> Optional[Dict[str, Any]]:
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        try:
            row = conn.execute(
                "SELECT payload_json FROM training_jobs WHERE id = ?", (job_id,)
            ).fetchone()
            return json.loads(row[0]) if row else None
        finally:
            conn.close()


def list_job_records() -> List[Dict[str, Any]]:
    with DB_LOCK:
        conn = sqlite3.connect(DB_PATH)
        try:
            rows = conn.execute(
                "SELECT payload_json FROM training_jobs ORDER BY updated_at DESC LIMIT 100"
            ).fetchall()
            return [json.loads(r[0]) for r in rows]
        finally:
            conn.close()


def resolve_safe_workspace_path(relative_path: str) -> Path:
    """Strictly confine user-supplied relative paths inside WORKSPACE_DIR."""
    cleaned = relative_path.strip().lstrip("/\\")
    if not cleaned:
        raise HTTPException(status_code=400, detail="Path must not be empty.")
    resolved = (WORKSPACE_DIR / cleaned).resolve()
    try:
        resolved.relative_to(WORKSPACE_DIR)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Path traversal rejected: path must remain inside worker workspace.",
        ) from exc
    return resolved


def verify_bearer_token(authorization: Optional[str] = Header(default=None)) -> None:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer token. Provide FRAMELENS_WORKER_TOKEN.",
        )
    provided = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(provided, WORKER_TOKEN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid worker Bearer token.",
        )


def collect_hardware_telemetry() -> Dict[str, Any]:
    mem = psutil.virtual_memory()
    info: Dict[str, Any] = {
        "cpuModel": platform.processor() or platform.machine(),
        "cpuPercent": round(psutil.cpu_percent(interval=0.1), 1),
        "ramUsedGb": round((mem.total - mem.available) / (1024 ** 3), 2),
        "ramTotalGb": round(mem.total / (1024 ** 3), 2),
        "cudaAvailable": False,
        "ffmpegAvailable": shutil.which("ffmpeg") is not None,
        "pythonVersion": platform.python_version(),
    }

    # Query NVIDIA GPU safely via nvidia-smi without shell=True
    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            proc = subprocess.run(
                [
                    nvidia_smi,
                    "--query-gpu=name,memory.used,memory.total",
                    "--format=csv,noheader,nounits",
                ],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
                shell=False,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                parts = [p.strip() for p in proc.stdout.strip().splitlines()[0].split(",")]
                if len(parts) >= 3:
                    info["gpuName"] = parts[0]
                    info["gpuVramUsedMb"] = int(float(parts[1]))
                    info["gpuVramTotalMb"] = int(float(parts[2]))
                    info["cudaAvailable"] = True
        except Exception:
            pass

    return info


class TrainingStartRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    config: Dict[str, Any]
    datasetExport: Dict[str, Any]


class BaselineRunRequest(BaseModel):
    datasetExport: Dict[str, Any]
    toleranceMs: int = Field(default=150, ge=10, le=5000)
    splitEvaluated: str = Field(default="val")


init_db()

app = FastAPI(title="FrameLens Local Training Worker", version=WORKER_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/api/health", dependencies=[Depends(verify_bearer_token)])
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "worker_version": WORKER_VERSION,
        "workspace_dir": str(WORKSPACE_DIR),
        "rea_video": detect_rea_video_engine(),
        "hardware": collect_hardware_telemetry(),
    }


@app.get("/api/training/jobs", dependencies=[Depends(verify_bearer_token)])
def get_training_jobs() -> Dict[str, Any]:
    return {"jobs": list_job_records()}


@app.post("/api/training/start", dependencies=[Depends(verify_bearer_token)])
def start_training_job(req: TrainingStartRequest) -> Dict[str, Any]:
    task = str(req.config.get("task", "cutnet"))
    if task in {"motionnet", "hooknet", "scenenet"}:
        ok, message = validate_p2_training_gate(task, req.datasetExport)
        if not ok:
            raise HTTPException(status_code=400, detail=message)
        raise HTTPException(
            status_code=501,
            detail=f"Task '{task}' is marked NOT VERIFIED (P2 research track). Complete P1 CutNet first.",
        )

    if task != "cutnet":
        raise HTTPException(status_code=400, detail=f"Unsupported training task: {task}")

    output_rel = str(req.config.get("outputDir", "outputs/cutnet"))
    output_dir = resolve_safe_workspace_path(output_rel)
    output_dir.mkdir(parents=True, exist_ok=True)

    job_id = f"job_{uuid.uuid4().hex[:10]}"
    now = utc_now()
    job: Dict[str, Any] = {
        "id": job_id,
        "name": req.name,
        "config": req.config,
        "status": "queued",
        "progressPercent": 0,
        "metricsHistory": [],
        "logs": [f"[{now}] Job queued in Local Training Worker ({output_dir.name})."],
        "createdAt": now,
        "updatedAt": now,
    }
    save_job_record(job)

    cancel_event = threading.Event()
    CANCEL_FLAGS[job_id] = cancel_event

    def worker_thread() -> None:
        run_cutnet_training_job(
            job_id=job_id,
            job_record=job,
            dataset_export=req.datasetExport,
            workspace_dir=WORKSPACE_DIR,
            output_dir=output_dir,
            cancel_event=cancel_event,
            persist_callback=save_job_record,
        )

    thread = threading.Thread(target=worker_thread, daemon=True)
    thread.start()
    return job


@app.post("/api/training/jobs/{job_id}/cancel", dependencies=[Depends(verify_bearer_token)])
def cancel_training_job(job_id: str) -> Dict[str, Any]:
    job = load_job_record(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Training job not found.")
    flag = CANCEL_FLAGS.get(job_id)
    if flag:
        flag.set()
    if job["status"] not in {"completed", "failed", "cancelled"}:
        job["status"] = "cancelled"
        job["updatedAt"] = utc_now()
        job["logs"].append(f"[{job['updatedAt']}] Cancellation requested by researcher.")
        save_job_record(job)
    return job


@app.post("/api/baseline/rea-video/run", dependencies=[Depends(verify_bearer_token)])
def execute_baseline(req: BaselineRunRequest) -> Dict[str, Any]:
    try:
        return run_rea_video_baseline(
            dataset_export=req.datasetExport,
            workspace_dir=WORKSPACE_DIR,
            tolerance_ms=req.toleranceMs,
            split_evaluated=req.splitEvaluated,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


if __name__ == "__main__":
    import uvicorn

    print("=" * 72)
    print("FrameLens Local Training Worker v" + WORKER_VERSION)
    print("Bind address   : http://127.0.0.1:8765 (localhost only)")
    print("Workspace dir  :", WORKSPACE_DIR)
    print("Bearer Token   :", WORKER_TOKEN)
    print("Allowed Origins:", ", ".join(ALLOWED_ORIGINS))
    print("=" * 72)
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="info")
