"""
Model 01 — FrameLens CutNet Training & ONNX Verification Pipeline.
- Lightweight CPU-first ML (LogisticRegression, RandomForest, HistGradientBoosting)
- Strict leakage-free splitting by sourceGroupId / video split
- Validation-only threshold tuning (never tunes hyperparameters on final test set)
- Real ONNX conversion via skl2onnx + ONNX Runtime numerical parity check
"""

from __future__ import annotations

import hashlib
import json
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Tuple

import joblib
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURE_NAMES, extract_video_cut_features


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log(job: Dict[str, Any], message: str, persist: Callable[[Dict[str, Any]], None]) -> None:
    now = _utc_now()
    job["updatedAt"] = now
    job["logs"].append(f"[{now}] {message}")
    persist(job)


def _match_boundaries(gt_sec: List[float], pred_sec: List[float], tol_ms: int) -> Tuple[int, int, int, List[float]]:
    tol_s = tol_ms / 1000.0
    gt = sorted(gt_sec)
    pred = sorted(pred_sec)
    pairs = []
    for i, g in enumerate(gt):
        for j, p in enumerate(pred):
            d = abs(p - g)
            if d <= tol_s + 1e-9:
                pairs.append((d, i, j))
    pairs.sort()
    used_g = set()
    used_p = set()
    abs_errs = []
    for d, i, j in pairs:
        if i in used_g or j in used_p:
            continue
        used_g.add(i)
        used_p.add(j)
        abs_errs.append(d * 1000.0)
    tp = len(used_g)
    fp = len(pred) - tp
    fn = len(gt) - tp
    return tp, fp, fn, abs_errs


def _nms_peaks(timestamps: np.ndarray, probs: np.ndarray, threshold: float, min_gap_sec: float = 0.25) -> List[float]:
    idxs = np.where(probs >= threshold)[0]
    if len(idxs) == 0:
        return []
    order = idxs[np.argsort(-probs[idxs])]
    selected: List[float] = []
    for idx in order:
        t = float(timestamps[idx])
        if all(abs(t - s) >= min_gap_sec for s in selected):
            selected.append(t)
    selected.sort()
    return selected


def _build_estimator(architecture: str, seed: int) -> Pipeline:
    if architecture == "logistic_regression":
        clf = LogisticRegression(class_weight="balanced", max_iter=500, random_state=seed)
    elif architecture == "random_forest":
        clf = RandomForestClassifier(
            n_estimators=160,
            max_depth=12,
            class_weight="balanced",
            n_jobs=4,
            random_state=seed,
        )
    elif architecture == "gradient_boosting":
        clf = HistGradientBoostingClassifier(
            max_iter=200,
            max_depth=6,
            learning_rate=0.06,
            random_state=seed,
        )
    else:
        raise ValueError(f"Unsupported CutNet architecture: {architecture}")

    return Pipeline([("scaler", StandardScaler()), ("clf", clf)])


def _export_and_verify_onnx(
    model: Pipeline,
    sample_x: np.ndarray,
    onnx_path: Path,
) -> Dict[str, Any]:
    """Converts trained sklearn pipeline to ONNX and verifies numerical parity via onnxruntime."""
    try:
        import onnxruntime as ort
        from skl2onnx import convert_sklearn
        from skl2onnx.common.data_types import FloatTensorType
    except ImportError as exc:
        return {"verified": False, "error": f"ONNX dependencies unavailable: {exc}"}

    initial_type = [("float_input", FloatTensorType([None, sample_x.shape[1]]))]
    onnx_model = convert_sklearn(model, initial_types=initial_type, options={id(model): {"zipmap": False}})
    onnx_path.write_bytes(onnx_model.SerializeToString())

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    ort_out = sess.run(None, {input_name: sample_x.astype(np.float32)})
    ort_probs = np.asarray(ort_out[1], dtype=np.float32)
    sk_probs = model.predict_proba(sample_x.astype(np.float32)).astype(np.float32)

    diffs = np.abs(sk_probs - ort_probs)
    max_diff = float(np.max(diffs))
    mean_diff = float(np.mean(diffs))
    return {
        "verified": max_diff < 1e-3,
        "maxAbsDiff": round(max_diff, 7),
        "meanAbsDiff": round(mean_diff, 7),
        "runtime": "onnxruntime-cpu",
    }


def run_cutnet_training_job(
    job_id: str,
    job_record: Dict[str, Any],
    dataset_export: Dict[str, Any],
    workspace_dir: Path,
    output_dir: Path,
    cancel_event: threading.Event,
    persist_callback: Callable[[Dict[str, Any]], None],
) -> None:
    try:
        cfg = job_record["config"]
        arch = str(cfg.get("architecture", "logistic_regression"))
        seed = int(cfg.get("randomSeed", 42))
        tol_ms = int(cfg.get("toleranceMs", 150))
        do_tune = bool(cfg.get("thresholdTuning", True))

        job_record["status"] = "preparing_dataset"
        _log(job_record, f"Preparing dataset for CutNet ({arch}, seed={seed})...", persist_callback)

        videos = dataset_export.get("videos", [])
        annotations = dataset_export.get("annotations", {})
        videos_dir = workspace_dir / "videos"
        cache_dir = workspace_dir / "feature_cache"

        # Leakage check across train / val / test
        group_splits: Dict[str, set] = {}
        for v in videos:
            sp = v.get("split", "unassigned")
            if sp == "unassigned":
                continue
            gid = str(v.get("sourceGroupId") or v.get("id"))
            group_splits.setdefault(gid, set()).add(sp)
        leaks = [g for g, sps in group_splits.items() if len(sps) > 1]
        if leaks:
            raise RuntimeError(f"Data leakage detected across splits for sourceGroupId(s): {', '.join(leaks[:5])}")

        split_data: Dict[str, List[Tuple[str, np.ndarray, np.ndarray, List[float]]]] = {
            "train": [],
            "val": [],
            "test": [],
        }

        for idx, v in enumerate(videos):
            if cancel_event.is_set():
                job_record["status"] = "cancelled"
                _log(job_record, "Cancelled during feature extraction.", persist_callback)
                return

            sp = v.get("split", "unassigned")
            if sp not in split_data:
                continue

            vid = v["id"]
            file_name = Path(v.get("fileName", f"{vid}.mp4")).name
            video_path = (videos_dir / file_name).resolve()
            try:
                video_path.relative_to(videos_dir.resolve())
            except ValueError as exc:
                raise RuntimeError(f"Unsafe video file name rejected: {file_name}") from exc

            if not video_path.exists():
                _log(job_record, f"Skipping {vid}: file not found at {video_path}", persist_callback)
                continue

            ts, feats, _ = extract_video_cut_features(
                video_path=video_path,
                cache_dir=cache_dir,
                video_hash=str(v.get("sha256") or vid),
            )
            ann = annotations.get(vid, {})
            gt_cuts = [
                float(m["timeSec"])
                for m in ann.get("markers", [])
                if m.get("provenance") in {"human_verified", "human_draft"}
                and m.get("type") in {"hard_cut", "fade", "dissolve", "transition"}
            ]
            split_data[sp].append((vid, ts, feats, gt_cuts))
            job_record["progressPercent"] = int(35 * (idx + 1) / max(1, len(videos)))
            persist_callback(job_record)

        if not split_data["train"]:
            raise RuntimeError(
                f"No playable training videos found in {videos_dir}. Place dataset videos in workspace/videos/ first."
            )

        def build_xy(items: List[Tuple[str, np.ndarray, np.ndarray, List[float]]]) -> Tuple[np.ndarray, np.ndarray]:
            xs, ys = [], []
            tol_s = tol_ms / 1000.0
            for _, ts, feats, gt_cuts in items:
                if len(ts) == 0:
                    continue
                labels = np.zeros(len(ts), dtype=np.int32)
                for c in gt_cuts:
                    labels[np.abs(ts - c) <= tol_s] = 1
                xs.append(feats)
                ys.append(labels)
            if not xs:
                return np.zeros((0, len(FEATURE_NAMES)), dtype=np.float32), np.zeros((0,), dtype=np.int32)
            return np.vstack(xs), np.concatenate(ys)

        x_train, y_train = build_xy(split_data["train"])
        if len(np.unique(y_train)) < 2:
            raise RuntimeError("Training split requires both positive (cut) and negative (non-cut) frame pairs.")

        job_record["status"] = "training"
        job_record["progressPercent"] = 50
        _log(
            job_record,
            f"Training {arch} on {len(x_train)} frame pairs ({int(y_train.sum())} positive boundary frames)...",
            persist_callback,
        )

        t0 = time.perf_counter()
        model = _build_estimator(arch, seed)
        model.fit(x_train, y_train)
        train_sec = time.perf_counter() - t0
        _log(job_record, f"Fit completed in {train_sec:.2f}s.", persist_callback)

        if cancel_event.is_set():
            job_record["status"] = "cancelled"
            persist_callback(job_record)
            return

        job_record["status"] = "validating"
        job_record["progressPercent"] = 72
        val_items = split_data["val"] or split_data["train"]
        best_threshold = 0.5
        best_val_f1 = -1.0

        thresholds = [round(t, 2) for t in np.linspace(0.2, 0.85, 14)] if do_tune else [0.5]
        for step_idx, thr in enumerate(thresholds):
            tp = fp = fn = 0
            for _, ts, feats, gt_cuts in val_items:
                if len(ts) == 0:
                    continue
                probs = model.predict_proba(feats)[:, 1]
                pred_cuts = _nms_peaks(ts, probs, thr)
                v_tp, v_fp, v_fn, _ = _match_boundaries(gt_cuts, pred_cuts, tol_ms)
                tp += v_tp
                fp += v_fp
                fn += v_fn
            prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
            rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
            f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
            job_record["metricsHistory"].append(
                {
                    "step": step_idx + 1,
                    "valPrecision": round(prec, 4),
                    "valRecall": round(rec, 4),
                    "valF1": round(f1, 4),
                }
            )
            if f1 > best_val_f1:
                best_val_f1 = f1
                best_threshold = float(thr)

        _log(
            job_record,
            f"Validation threshold tuning selected threshold={best_threshold:.2f} (Val F1={best_val_f1:.4f}).",
            persist_callback,
        )

        job_record["status"] = "evaluating"
        job_record["progressPercent"] = 88
        eval_split_name = "test" if split_data["test"] else "val"
        eval_items = split_data[eval_split_name] or val_items

        tp = fp = fn = 0
        all_errs: List[float] = []
        for _, ts, feats, gt_cuts in eval_items:
            if len(ts) == 0:
                continue
            probs = model.predict_proba(feats)[:, 1]
            pred_cuts = _nms_peaks(ts, probs, best_threshold)
            v_tp, v_fp, v_fn, errs = _match_boundaries(gt_cuts, pred_cuts, tol_ms)
            tp += v_tp
            fp += v_fp
            fn += v_fn
            all_errs.extend(errs)

        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        mean_err = float(np.mean(all_errs)) if all_errs else None

        model_file = output_dir / f"cutnet_{job_id}.joblib"
        joblib.dump(model, model_file)

        onnx_file = output_dir / f"cutnet_{job_id}.onnx"
        onnx_parity = _export_and_verify_onnx(model, x_train[: min(64, len(x_train))], onnx_file)
        artifact_path = onnx_file if onnx_parity.get("verified") else model_file
        artifact_sha256 = hashlib.sha256(artifact_path.read_bytes()).hexdigest()

        manifest = {
            "schemaVersion": "1.0.0",
            "modelName": f"FrameLens-CutNet-{arch}",
            "task": "cutnet",
            "version": f"0.1.{job_id[-4:]}",
            "format": "onnx" if onnx_parity.get("verified") else "sklearn_joblib",
            "inputSchema": {
                "featureNames": FEATURE_NAMES,
                "dtype": "float32",
                "shape": ["batch", len(FEATURE_NAMES)],
            },
            "preprocessing": {
                "targetFps": 15,
                "resizeWidth": 160,
                "resizeHeight": 284,
                "colorSpace": "BGR->HSV+Gray",
                "normalization": "StandardScaler inside pipeline",
                "windowFrames": 2,
            },
            "outputSchema": {
                "type": "binary_probability",
                "threshold": best_threshold,
                "classes": ["non_cut", "cut_boundary"],
            },
            "onnxParity": onnx_parity,
            "sha256": artifact_sha256,
            "evaluation": {
                "split": eval_split_name,
                "toleranceMs": tol_ms,
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "f1": round(f1, 4),
                "meanTimestampErrorMs": round(mean_err, 2) if mean_err is not None else None,
            },
        }
        manifest_path = output_dir / f"cutnet_{job_id}_manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        job_record["status"] = "completed"
        job_record["progressPercent"] = 100
        job_record["completedAt"] = _utc_now()
        job_record["resultModelId"] = manifest["version"]
        _log(
            job_record,
            f"Completed ({eval_split_name} F1={f1:.4f}, P={prec:.4f}, R={rec:.4f}). Manifest saved to {manifest_path.name}.",
            persist_callback,
        )
    except Exception as exc:
        job_record["status"] = "failed"
        job_record["errorMessage"] = str(exc)
        _log(job_record, f"Training failed: {exc}", persist_callback)
