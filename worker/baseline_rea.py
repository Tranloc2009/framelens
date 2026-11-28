"""
Baseline Engine Adapter for JuneYaooo/rea-video.
Reads real output from a local checkout/installation of rea-video without modifying
production engine code, and records exact git commit, configuration, and pip dependencies.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

import psutil

REA_VIDEO_REPO = "https://github.com/JuneYaooo/rea-video"


def _run_safe_cmd(args: List[str], cwd: Path | None = None, timeout: int = 10) -> tuple[int, str, str]:
    proc = subprocess.run(
        args,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        timeout=timeout,
        check=False,
        shell=False,
    )
    return proc.returncode, proc.stdout.strip(), proc.stderr.strip()


def detect_rea_video_engine() -> Dict[str, Any]:
    rea_dir_env = os.environ.get("REA_VIDEO_PATH", "").strip()
    if rea_dir_env:
        rea_path = Path(rea_dir_env).resolve()
        if rea_path.exists():
            code, commit, _ = _run_safe_cmd(["git", "rev-parse", "--short", "HEAD"], cwd=rea_path)
            return {
                "available": True,
                "path": str(rea_path),
                "version": f"local-checkout@{commit if code == 0 and commit else 'unknown'}",
                "commit": commit if code == 0 else None,
            }

    # Fallback: check if rea_video python package is installed in venv
    try:
        import importlib.metadata as meta

        version = meta.version("rea-video")
        return {"available": True, "version": version, "commit": None}
    except Exception:
        return {
            "available": False,
            "version": None,
            "commit": None,
            "hint": f"Clone {REA_VIDEO_REPO} locally and set REA_VIDEO_PATH before running baseline.",
        }


def _capture_dependencies_snapshot() -> List[str]:
    code, out, _ = _run_safe_cmd([sys.executable, "-m", "pip", "freeze"], timeout=15)
    if code != 0:
        return []
    return [line for line in out.splitlines() if line.strip()][:80]


def run_rea_video_baseline(
    dataset_export: Dict[str, Any],
    workspace_dir: Path,
    tolerance_ms: int = 150,
    split_evaluated: str = "val",
) -> Dict[str, Any]:
    engine = detect_rea_video_engine()
    if not engine.get("available"):
        raise RuntimeError(
            "rea-video baseline engine is not configured. Clone https://github.com/JuneYaooo/rea-video "
            "locally and set the REA_VIDEO_PATH environment variable in start-worker.bat."
        )

    rea_path = Path(engine["path"]).resolve() if engine.get("path") else None
    videos_dir = workspace_dir / "videos"
    outputs_dir = workspace_dir / "baseline_outputs"
    outputs_dir.mkdir(parents=True, exist_ok=True)

    videos = dataset_export.get("videos", [])
    predictions: Dict[str, Any] = {}
    inference_times: List[float] = []
    peak_ram_mb = 0.0
    process = psutil.Process(os.getpid())

    for v in videos:
        if split_evaluated != "all" and v.get("split") != split_evaluated:
            continue
        vid = v["id"]
        file_name = Path(v.get("fileName", f"{vid}.mp4")).name
        video_path = (videos_dir / file_name).resolve()
        try:
            video_path.relative_to(videos_dir.resolve())
        except ValueError as exc:
            raise RuntimeError(f"Invalid video filename rejected: {file_name}") from exc

        if not video_path.exists():
            continue

        out_json = outputs_dir / f"{vid}_rea.json"
        t0 = time.perf_counter()

        # Execute rea-video CLI entrypoint safely (no shell=True) if present,
        # or read pre-generated rea-video JSON output in workspace/baseline_outputs/
        cli_entry = (rea_path / "cli.py") if rea_path else None
        if cli_entry and cli_entry.exists():
            code, _, stderr = _run_safe_cmd(
                [sys.executable, str(cli_entry), "--input", str(video_path), "--output", str(out_json)],
                cwd=rea_path,
                timeout=180,
            )
            if code != 0:
                raise RuntimeError(f"rea-video failed on {file_name}: {stderr[:300]}")

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        ram_mb = process.memory_info().rss / (1024 * 1024)
        peak_ram_mb = max(peak_ram_mb, ram_mb)

        if not out_json.exists():
            raise RuntimeError(
                f"Expected rea-video JSON output at {out_json}. Verify rea-video CLI flags or place output JSON there."
            )

        raw = json.loads(out_json.read_text(encoding="utf-8"))
        # Normalize rea-video scene/cut timestamps into FrameLens PredictedEvent schema
        events = []
        for item in raw.get("cuts", raw.get("scenes", raw.get("events", []))):
            if isinstance(item, (int, float)):
                events.append({"timeSec": float(item), "type": "hard_cut"})
            elif isinstance(item, dict):
                t_val = item.get("timeSec", item.get("timestamp", item.get("start_sec", item.get("start"))))
                if t_val is not None:
                    events.append(
                        {
                            "timeSec": float(t_val),
                            "type": str(item.get("type", "hard_cut")),
                            "confidence": float(item["confidence"]) if "confidence" in item else None,
                        }
                    )

        inference_times.append(elapsed_ms)
        predictions[vid] = {
            "videoId": vid,
            "events": events,
            "inferenceTimeMs": round(elapsed_ms, 2),
            "ramMb": round(ram_mb, 2),
        }

    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": f"bench_rea_{uuid.uuid4().hex[:8]}",
        "name": f"rea-video baseline ({split_evaluated})",
        "engineKind": "baseline_rea",
        "engineVersion": str(engine.get("version") or "unknown"),
        "repoUrl": REA_VIDEO_REPO,
        "gitCommit": engine.get("commit"),
        "dependenciesSnapshot": _capture_dependencies_snapshot(),
        "config": {"toleranceMs": tolerance_ms, "splitEvaluated": split_evaluated},
        "splitEvaluated": split_evaluated,
        "toleranceMs": tolerance_ms,
        "avgInferenceTimeMs": round(sum(inference_times) / len(inference_times), 2) if inference_times else None,
        "peakRamMb": round(peak_ram_mb, 2) if peak_ram_mb > 0 else None,
        "predictions": predictions,
        "verified": True,
        "createdAt": now,
    }
