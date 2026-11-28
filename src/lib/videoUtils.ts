import { computeAspectRatioLabel } from './annotationUtils';
import type { VideoRecord } from '../types/lab';

export async function computeFileSha256(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic fingerprint if crypto.subtle is unavailable in non-secure context
  const view = new Uint8Array(buffer);
  let hash = 2166136261;
  for (let i = 0; i < view.length; i += Math.max(1, Math.floor(view.length / 4096))) {
    hash ^= view[i];
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}_${view.length}`;
}

export interface ExtractedVideoInfo {
  durationSec: number;
  width: number;
  height: number;
  thumbnailDataUrl?: string;
}

export function extractVideoMetadataFromFile(file: File): Promise<ExtractedVideoInfo> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Unable to decode video metadata for "${file.name}". Ensure browser supports its codec.`));
    }, 10000);

    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      reject(new Error(`Unsupported or unreadable video format: "${file.name}".`));
    };

    video.onloadedmetadata = () => {
      const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      const seekTarget = durationSec > 0.2 ? Math.min(0.5, durationSec * 0.15) : 0;

      const captureFrame = () => {
        window.clearTimeout(timeout);
        let thumbnailDataUrl: string | undefined;
        try {
          if (width > 0 && height > 0) {
            const maxDim = 320;
            const scale = Math.min(maxDim / width, maxDim / height, 1);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(width * scale));
            canvas.height = Math.max(1, Math.round(height * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              thumbnailDataUrl = canvas.toDataURL('image/jpeg', 0.78);
            }
          }
        } catch {
          thumbnailDataUrl = undefined;
        }
        cleanup();
        resolve({ durationSec, width, height, thumbnailDataUrl });
      };

      if (seekTarget > 0) {
        video.onseeked = captureFrame;
        video.currentTime = seekTarget;
      } else {
        video.onloadeddata = captureFrame;
      }
    };

    video.src = url;
  });
}

export async function buildVideoRecordFromFile(
  file: File,
  defaultFps = 30,
): Promise<VideoRecord> {
  const [sha256, meta] = await Promise.all([
    computeFileSha256(file),
    extractVideoMetadataFromFile(file),
  ]);

  const now = new Date().toISOString();
  const shortId = `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanTitle = file.name.replace(/\.[^.]+$/, '');

  return {
    id: shortId,
    title: cleanTitle,
    fileName: file.name,
    durationSec: Number(meta.durationSec.toFixed(3)),
    width: meta.width,
    height: meta.height,
    fps: defaultFps,
    aspectRatio: computeAspectRatioLabel(meta.width, meta.height),
    category: 'ugc_product_ads',
    annotationStatus: 'unlabeled',
    source: 'Local Import',
    license: 'Internal Research Only',
    split: 'unassigned',
    sourceGroupId: cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32) || shortId,
    notes: '',
    sha256,
    fileSizeBytes: file.size,
    mimeType: file.type || 'video/mp4',
    thumbnailDataUrl: meta.thumbnailDataUrl,
    hasLocalBlob: true,
    createdAt: now,
    updatedAt: now,
  };
}
