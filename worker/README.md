# FrameLens Local Training Worker (Windows)

Local Python FastAPI execution service for **FrameLens Training Lab 1.0**.

## Hardware Optimization Profile
- **CPU**: Intel Core i5-12400F (CPU-first training for CutNet Logistic Regression / Random Forest / Gradient Boosting)
- **GPU**: NVIDIA RTX 3050 6GB (detected via `nvidia-smi`; reserved for optional P2 PyTorch vision backbones)
- **RAM**: 16GB (streaming OpenCV decoding, 160x284 9:16 downsampling, `.npz` feature cache)

## Quick Start (Windows)
1. Install **Python 3.10–3.12** and **FFmpeg** (ensure both are on your Windows `PATH`).
2. Place your authorized research videos inside `worker/workspace/videos/` (never commit large or private videos to Git).
3. Optional baseline integration: clone `https://github.com/JuneYaooo/rea-video` into a local folder (e.g. `C:\dev\rea-video`) and set `REA_VIDEO_PATH=C:\dev\rea-video` inside `start-worker.bat`.
4. Double-click or run `start-worker.bat`.
5. Copy the printed **Bearer Token** from the terminal and paste it into **FrameLens Training Lab → Settings & Worker** (token stays in browser session memory only).

## Security Safeguards
- Binds strictly to `127.0.0.1:8765` (never exposed to LAN/Internet).
- Enforces `Authorization: Bearer <token>` and an explicit localhost CORS allowlist.
- Confines all output and video paths inside `worker/workspace/` via `Path.resolve()` checks.
- Executes zero arbitrary shell commands (`shell=False`).
- Verifies ONNX Runtime output parity (`max_abs_diff < 1e-3`) before marking an ONNX export verified.

## Integrating Approved CutNet Models into FrameLens via Codex
1. Approve the validated model version in **Model Registry**.
2. Export `cutnet_<id>.onnx` and `cutnet_<id>_manifest.json`.
3. Provide the manifest + ONNX artifact to Codex to wire `onnxruntime` inference into FrameLens using the exact `inputSchema`, `preprocessing`, and `outputSchema.threshold` recorded in the manifest.
