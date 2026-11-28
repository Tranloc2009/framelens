import type {
  AnnotationDocument,
  ContentSegment,
  EventMarker,
  VideoCategory,
  VideoRecord,
} from '../types/lab';

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, maxDepth = 60): HistoryStack<T> {
  const nextPast = [...stack.past, stack.present];
  if (nextPast.length > maxDepth) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    present: next,
    future: [],
  };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}

export function formatTimecode(seconds: number, fps = 30): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  const safeMs = ms === 1000 ? 999 : ms;
  const frame = Math.floor((clamped - Math.floor(clamped)) * Math.max(1, fps));
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(safeMs).padStart(3, '0')} [f${String(frame).padStart(2, '0')}]`;
}

export function formatShortTime(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function timeToFrame(seconds: number, fps: number): number {
  return Math.max(0, Math.round(seconds * Math.max(1, fps)));
}

export function frameToTime(frame: number, fps: number): number {
  return Math.max(0, frame / Math.max(1, fps));
}

export function stepFrame(currentSec: number, deltaFrames: number, fps: number, durationSec: number): number {
  const safeFps = Math.max(1, fps);
  const nextFrame = Math.max(0, timeToFrame(currentSec, safeFps) + deltaFrames);
  return Math.min(Math.max(0, durationSec), frameToTime(nextFrame, safeFps));
}

export function splitSegmentAtTime(
  segments: ContentSegment[],
  segmentId: string,
  splitSec: number,
  newId: string,
): ContentSegment[] {
  const target = segments.find((s) => s.id === segmentId);
  if (!target) return segments;
  const minEdge = 0.05;
  if (splitSec <= target.startSec + minEdge || splitSec >= target.endSec - minEdge) {
    return segments;
  }

  const left: ContentSegment = {
    ...target,
    endSec: Number(splitSec.toFixed(4)),
  };
  const right: ContentSegment = {
    ...target,
    id: newId,
    startSec: Number(splitSec.toFixed(4)),
  };

  return segments
    .flatMap((s) => (s.id === segmentId ? [left, right] : [s]))
    .sort((a, b) => a.startSec - b.startSec);
}

export function mergeAdjacentSegments(
  segments: ContentSegment[],
  firstId: string,
  secondId: string,
): ContentSegment[] {
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const idxA = sorted.findIndex((s) => s.id === firstId);
  const idxB = sorted.findIndex((s) => s.id === secondId);
  if (idxA === -1 || idxB === -1 || Math.abs(idxA - idxB) !== 1) {
    return segments;
  }

  const first = sorted[Math.min(idxA, idxB)];
  const second = sorted[Math.max(idxA, idxB)];

  const merged: ContentSegment = {
    ...first,
    startSec: Math.min(first.startSec, second.startSec),
    endSec: Math.max(first.endSec, second.endSec),
    notes: [first.notes, second.notes].filter(Boolean).join(' | ') || undefined,
  };

  return sorted
    .filter((s) => s.id !== first.id && s.id !== second.id)
    .concat(merged)
    .sort((a, b) => a.startSec - b.startSec);
}

export function sortMarkers(markers: EventMarker[]): EventMarker[] {
  return [...markers].sort((a, b) => a.timeSec - b.timeSec);
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return 'Unknown';
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.04) return '9:16';
  if (Math.abs(ratio - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(ratio - 1) < 0.04) return '1:1';
  if (Math.abs(ratio - 4 / 5) < 0.04) return '4:5';
  if (Math.abs(ratio - 3 / 4) < 0.04) return '3:4';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  return `${Math.round(width / d)}:${Math.round(height / d)}`;
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function serializeDatasetCsv(
  videos: VideoRecord[],
  annotationsByVideo: Record<string, AnnotationDocument>,
): string {
  const headers = [
    'id',
    'title',
    'fileName',
    'durationSec',
    'width',
    'height',
    'fps',
    'aspectRatio',
    'category',
    'annotationStatus',
    'source',
    'license',
    'split',
    'sourceGroupId',
    'sha256',
    'humanMarkerCount',
    'segmentCount',
    'notes',
  ];

  const rows = videos.map((v) => {
    const ann = annotationsByVideo[v.id];
    const humanMarkers = (ann?.markers ?? []).filter(
      (m) => m.provenance === 'human_verified' || m.provenance === 'human_draft',
    ).length;
    const segments = ann?.segments.length ?? 0;
    return [
      v.id,
      v.title,
      v.fileName,
      v.durationSec.toFixed(3),
      v.width,
      v.height,
      v.fps,
      v.aspectRatio,
      v.category,
      v.annotationStatus,
      v.source,
      v.license,
      v.split,
      v.sourceGroupId,
      v.sha256,
      humanMarkers,
      segments,
      v.notes,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

const VALID_CATEGORIES = new Set<VideoCategory>([
  'ugc_product_ads',
  'talking_head',
  'cinematic',
  'affiliate',
  'educational',
  'lifestyle',
  'product_demo',
  'motion_graphics',
  'ai_generated',
  'mixed_media',
]);

export function parseDatasetCsv(csvText: string): VideoRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]);
  const indexOf = (name: string) => headers.indexOf(name);
  const now = new Date().toISOString();

  const records: VideoRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const get = (name: string, fallback = '') => {
      const idx = indexOf(name);
      return idx >= 0 && idx < cols.length ? cols[idx].trim() : fallback;
    };
    const id = get('id') || `vid_csv_${i}_${Date.now()}`;
    const width = Number(get('width', '1080')) || 1080;
    const height = Number(get('height', '1920')) || 1920;
    const fps = Number(get('fps', '30')) || 30;
    const durationSec = Number(get('durationSec', '15')) || 15;
    const rawCat = get('category', 'ugc_product_ads') as VideoCategory;
    const category: VideoCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'ugc_product_ads';
    const rawSplit = get('split', 'unassigned');
    const split =
      rawSplit === 'train' || rawSplit === 'val' || rawSplit === 'test'
        ? rawSplit
        : 'unassigned';
    const rawStatus = get('annotationStatus', 'unlabeled');
    const annotationStatus =
      rawStatus === 'in_progress' || rawStatus === 'labeled' || rawStatus === 'verified'
        ? rawStatus
        : 'unlabeled';

    records.push({
      id,
      title: get('title') || get('fileName') || id,
      fileName: get('fileName') || `${id}.mp4`,
      durationSec,
      width,
      height,
      fps,
      aspectRatio: get('aspectRatio') || computeAspectRatioLabel(width, height),
      category,
      annotationStatus,
      source: get('source') || 'Imported CSV',
      license: get('license') || 'Internal Research Only',
      split,
      sourceGroupId: get('sourceGroupId') || id,
      notes: get('notes'),
      sha256: get('sha256'),
      fileSizeBytes: 0,
      mimeType: 'video/mp4',
      hasLocalBlob: false,
      createdAt: now,
      updatedAt: now,
    });
  }
  return records;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, exp);
  return `${val.toFixed(exp === 0 ? 0 : 2)} ${units[exp]}`;
}
