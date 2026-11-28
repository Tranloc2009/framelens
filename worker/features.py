"""
FrameLens CutNet Visual Feature Extractor (OpenCV + NumPy)
Optimized for Windows local hardware (Intel i5-12400F, 16GB RAM):
- Frame sampling & downscaling (160x284 for 9:16 short-form video)
- Streaming frame pair decoding (low RAM footprint)
- Disk-based .npz feature caching keyed by video SHA-256 + sampling config
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np

FEATURE_NAMES: List[str] = [
    "histogram_diff",
    "edge_diff",
    "frame_diff",
    "ssim_inv",
    "optical_flow_mag",
    "optical_flow_consistency",
    "orb_mismatch_ratio",
    "luma_delta",
]


def _compute_ssim_simple(gray_a: np.ndarray, gray_b: np.ndarray) -> float:
    a = gray_a.astype(np.float32)
    b = gray_b.astype(np.float32)
    c1 = (0.01 * 255.0) ** 2
    c2 = (0.03 * 255.0) ** 2
    mu_a = float(a.mean())
    mu_b = float(b.mean())
    var_a = float(a.var())
    var_b = float(b.var())
    cov = float(((a - mu_a) * (b - mu_b)).mean())
    num = (2 * mu_a * mu_b + c1) * (2 * cov + c2)
    den = (mu_a ** 2 + mu_b ** 2 + c1) * (var_a + var_b + c2)
    return float(np.clip(num / (den + 1e-8), -1.0, 1.0))


def extract_video_cut_features(
    video_path: Path,
    cache_dir: Path,
    video_hash: str,
    target_fps: float = 15.0,
    resize_width: int = 160,
    resize_height: int = 284,
) -> Tuple[np.ndarray, np.ndarray, float]:
    """
    Returns (timestamps_sec, feature_matrix [N, 8], effective_fps).
    Uses .npz disk cache so repeated experiments avoid re-decoding video.
    """
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_key = f"{video_hash[:16]}_{int(target_fps)}fps_{resize_width}x{resize_height}.npz"
    cache_file = cache_dir / cache_key
    if cache_file.exists():
        data = np.load(cache_file)
        return data["timestamps"], data["features"], float(data["fps"][0])

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"OpenCV could not open video: {video_path.name}")

    native_fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
    if native_fps <= 0:
        native_fps = 30.0
    stride = max(1, int(round(native_fps / max(1.0, target_fps))))
    effective_fps = native_fps / stride

    orb = cv2.ORB_create(nfeatures=120)
    bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)

    timestamps: List[float] = []
    features: List[List[float]] = []

    prev_bgr = None
    prev_gray = None
    prev_edges = None
    prev_hist = None
    prev_des = None
    prev_flow_angle = None

    frame_idx = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame_idx % stride != 0:
                frame_idx += 1
                continue

            resized = cv2.resize(frame, (resize_width, resize_height), interpolation=cv2.INTER_AREA)
            gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
            edges = cv2.Canny(gray, 60, 150)

            hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
            hist = cv2.calcHist([hsv], [0, 1], None, [16, 16], [0, 180, 0, 256])
            cv2.normalize(hist, hist)

            _, des = orb.detectAndCompute(gray, None)

            if prev_gray is not None and prev_bgr is not None and prev_hist is not None and prev_edges is not None:
                t_sec = frame_idx / native_fps

                # 1. Color histogram distance (Bhattacharyya)
                hist_diff = float(cv2.compareHist(prev_hist, hist, cv2.HISTCMP_BHATTACHARYYA))

                # 2. Edge difference
                edge_diff = float(np.mean(np.abs(edges.astype(np.float32) - prev_edges.astype(np.float32))) / 255.0)

                # 3. Mean absolute frame pixel difference
                frame_diff = float(np.mean(np.abs(resized.astype(np.float32) - prev_bgr.astype(np.float32))) / 255.0)

                # 4. Inverted SSIM (1 - SSIM)
                ssim_inv = float(1.0 - _compute_ssim_simple(prev_gray, gray))

                # 5 & 6. Farneback optical flow magnitude & temporal direction consistency
                flow = cv2.calcOpticalFlowFarneback(
                    prev_gray, gray, None, 0.5, 2, 11, 2, 5, 1.1, 0
                )
                mag, ang = cv2.cartToPolar(flow[..., 0], flow[..., 1])
                flow_mag = float(np.mean(mag))
                mean_angle = float(np.mean(ang))
                if prev_flow_angle is None:
                    flow_consistency = 0.0
                else:
                    flow_consistency = float(abs(np.sin(mean_angle - prev_flow_angle)))
                prev_flow_angle = mean_angle

                # 7. ORB local feature mismatch ratio
                if prev_des is not None and des is not None and len(prev_des) > 0 and len(des) > 0:
                    matches = bf.match(prev_des, des)
                    good = [m for m in matches if m.distance < 48]
                    ratio = len(good) / max(1, min(len(prev_des), len(des)))
                    orb_mismatch = float(1.0 - min(1.0, ratio))
                else:
                    orb_mismatch = 1.0

                # 8. Luma delta
                luma_delta = float(abs(float(gray.mean()) - float(prev_gray.mean())) / 255.0)

                timestamps.append(t_sec)
                features.append([
                    hist_diff,
                    edge_diff,
                    frame_diff,
                    ssim_inv,
                    flow_mag,
                    flow_consistency,
                    orb_mismatch,
                    luma_delta,
                ])

            prev_bgr = resized
            prev_gray = gray
            prev_edges = edges
            prev_hist = hist
            prev_des = des
            frame_idx += 1
    finally:
        cap.release()

    ts_arr = np.asarray(timestamps, dtype=np.float32)
    feat_arr = np.asarray(features, dtype=np.float32) if features else np.zeros((0, len(FEATURE_NAMES)), dtype=np.float32)
    np.savez_compressed(cache_file, timestamps=ts_arr, features=feat_arr, fps=np.asarray([effective_fps], dtype=np.float32))
    return ts_arr, feat_arr, effective_fps
