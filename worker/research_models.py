"""
P2 Research Scaffolds:
- Model 02 — FrameLens MotionNet (optical flow & camera motion taxonomy)
- Model 03 — FrameLens HookNet (opening 0-3s technique taxonomy — no viral/retention claims)
- Model 04 — FrameLens SceneNet (transfer learning on commercially licensed visual backbones)

All P2 tracks remain gated until sufficient human-verified labeled data exists.
"""

from __future__ import annotations

from typing import Any, Dict, Tuple

MIN_VERIFIED_SEGMENTS_BY_TASK = {
    "motionnet": 30,
    "hooknet": 25,
    "scenenet": 40,
}


def validate_p2_training_gate(task: str, dataset_export: Dict[str, Any]) -> Tuple[bool, str]:
    min_required = MIN_VERIFIED_SEGMENTS_BY_TASK.get(task, 30)
    annotations = dataset_export.get("annotations", {})
    verified_count = 0

    for ann in annotations.values():
        for seg in ann.get("segments", []):
            if seg.get("provenance") != "human_verified":
                continue
            if task == "motionnet" and seg.get("motionClass") and seg.get("motionClass") != "unknown":
                verified_count += 1
            elif task == "hooknet" and seg.get("label") == "hook" and seg.get("hookTechnique"):
                verified_count += 1
            elif task == "scenenet" and seg.get("label") not in {"unknown", "uncertain"}:
                verified_count += 1

    if verified_count < min_required:
        return (
            False,
            f"P2 Gate blocked for {task}: found {verified_count}/{min_required} human-verified labeled segments. "
            f"Annotate and verify more samples before training.",
        )

    return True, f"Dataset meets minimum verified sample gate ({verified_count} >= {min_required})."
