import type {
  AnnotationDocument,
  BenchmarkRun,
  MarkerEventType,
  PredictedEvent,
  VideoRecord,
} from '../types/lab';

export interface MatchedBoundary {
  groundTruthSec: number;
  predictedSec: number;
  signedErrorMs: number;
  absErrorMs: number;
}

export interface BoundaryMatchResult {
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
  matched: MatchedBoundary[];
  unmatchedPredictionsSec: number[];
  unmatchedGroundTruthSec: number[];
  meanAbsErrorMs: number | null;
  medianAbsErrorMs: number | null;
  p95AbsErrorMs: number | null;
}

export interface ErrorEvidenceItem {
  id: string;
  videoId: string;
  videoTitle: string;
  kind: 'false_positive' | 'false_negative';
  timeSec: number;
  nearestOtherSec: number | null;
  deltaMs: number | null;
  eventType: MarkerEventType;
  confidence?: number;
}

export interface DatasetEvaluationResult {
  videosEvaluated: number;
  totalGroundTruth: number;
  totalPredicted: number;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  precision: number;
  recall: number;
  f1: number;
  meanAbsErrorMs: number | null;
  medianAbsErrorMs: number | null;
  p95AbsErrorMs: number | null;
  avgInferenceTimeMs: number | null;
  peakRamMb: number | null;
  errors: ErrorEvidenceItem[];
  perVideo: Record<string, BoundaryMatchResult>;
}

export interface ConfusionMatrixResult {
  labels: string[];
  matrix: number[][];
  total: number;
  accuracy: number;
}

export interface LeakageIssue {
  kind: 'source_group' | 'sha256';
  key: string;
  splits: string[];
  videoIds: string[];
}

export interface ThresholdSweepPoint {
  threshold: number;
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  fn: number;
}

const DEFAULT_BOUNDARY_TYPES: MarkerEventType[] = [
  'hard_cut',
  'fade',
  'dissolve',
  'transition',
];

function percentile(sortedValues: number[], p: number): number | null {
  if (sortedValues.length === 0) return null;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1),
  );
  return sortedValues[idx];
}

/**
 * Matches predicted event timestamps against ground-truth timestamps within ±toleranceMs
 * using greedy minimum-distance 1-to-1 assignment (deterministic and order-independent).
 */
export function matchBoundaryEvents(
  groundTruthSec: number[],
  predictedSec: number[],
  toleranceMs: number,
): BoundaryMatchResult {
  const tolSec = Math.max(0, toleranceMs) / 1000;
  const gt = [...groundTruthSec].sort((a, b) => a - b);
  const pred = [...predictedSec].sort((a, b) => a - b);

  const pairs: Array<{ gtIdx: number; predIdx: number; diffSec: number }> = [];
  for (let i = 0; i < gt.length; i++) {
    for (let j = 0; j < pred.length; j++) {
      const diff = Math.abs(pred[j] - gt[i]);
      if (diff <= tolSec + 1e-9) {
        pairs.push({ gtIdx: i, predIdx: j, diffSec: diff });
      }
    }
  }

  pairs.sort((a, b) => {
    if (a.diffSec !== b.diffSec) return a.diffSec - b.diffSec;
    if (a.gtIdx !== b.gtIdx) return a.gtIdx - b.gtIdx;
    return a.predIdx - b.predIdx;
  });

  const usedGt = new Set<number>();
  const usedPred = new Set<number>();
  const matched: MatchedBoundary[] = [];

  for (const pair of pairs) {
    if (usedGt.has(pair.gtIdx) || usedPred.has(pair.predIdx)) continue;
    usedGt.add(pair.gtIdx);
    usedPred.add(pair.predIdx);
    const gtVal = gt[pair.gtIdx];
    const predVal = pred[pair.predIdx];
    const signedErrorMs = (predVal - gtVal) * 1000;
    matched.push({
      groundTruthSec: gtVal,
      predictedSec: predVal,
      signedErrorMs,
      absErrorMs: Math.abs(signedErrorMs),
    });
  }

  matched.sort((a, b) => a.groundTruthSec - b.groundTruthSec);

  const unmatchedGroundTruthSec = gt.filter((_, idx) => !usedGt.has(idx));
  const unmatchedPredictionsSec = pred.filter((_, idx) => !usedPred.has(idx));

  const tp = matched.length;
  const fp = unmatchedPredictionsSec.length;
  const fn = unmatchedGroundTruthSec.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : gt.length === 0 && pred.length === 0 ? 1 : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : gt.length === 0 && pred.length === 0 ? 1 : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const absErrors = matched.map((m) => m.absErrorMs).sort((a, b) => a - b);
  const meanAbsErrorMs =
    absErrors.length > 0
      ? absErrors.reduce((sum, v) => sum + v, 0) / absErrors.length
      : null;
  const medianAbsErrorMs =
    absErrors.length > 0
      ? absErrors.length % 2 === 1
        ? absErrors[(absErrors.length - 1) / 2]
        : (absErrors[absErrors.length / 2 - 1] + absErrors[absErrors.length / 2]) / 2
      : null;
  const p95AbsErrorMs = percentile(absErrors, 95);

  return {
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    precision,
    recall,
    f1,
    matched,
    unmatchedPredictionsSec,
    unmatchedGroundTruthSec,
    meanAbsErrorMs,
    medianAbsErrorMs,
    p95AbsErrorMs,
  };
}

function findNearestTime(target: number, candidates: number[]): number | null {
  if (candidates.length === 0) return null;
  let best = candidates[0];
  let bestDist = Math.abs(best - target);
  for (let i = 1; i < candidates.length; i++) {
    const d = Math.abs(candidates[i] - target);
    if (d < bestDist) {
      bestDist = d;
      best = candidates[i];
    }
  }
  return best;
}

export function evaluateBenchmarkAgainstGroundTruth(
  videos: VideoRecord[],
  annotationsByVideo: Record<string, AnnotationDocument>,
  run: BenchmarkRun,
  toleranceMs: number,
  targetTypes: MarkerEventType[] = DEFAULT_BOUNDARY_TYPES,
  minConfidence = 0,
): DatasetEvaluationResult {
  const typeSet = new Set(targetTypes);
  let videosEvaluated = 0;
  let totalGt = 0;
  let totalPred = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const allAbsErrors: number[] = [];
  const inferenceTimes: number[] = [];
  let peakRamMb: number | null = run.peakRamMb ?? null;
  const errors: ErrorEvidenceItem[] = [];
  const perVideo: Record<string, BoundaryMatchResult> = {};

  for (const video of videos) {
    if (run.splitEvaluated !== 'all' && video.split !== run.splitEvaluated) {
      continue;
    }
    const predSet = run.predictions[video.id];
    const ann = annotationsByVideo[video.id];
    if (!predSet && !ann) continue;
    if (!predSet) continue;

    videosEvaluated++;

    const gtMarkers = (ann?.markers ?? []).filter(
      (m) =>
        (m.provenance === 'human_verified' || m.provenance === 'human_draft') &&
        typeSet.has(m.type),
    );
    const predEvents = (predSet.events ?? []).filter(
      (e) =>
        typeSet.has(e.type) &&
        (e.confidence === undefined || e.confidence >= minConfidence),
    );

    const gtTimes = gtMarkers.map((m) => m.timeSec);
    const predTimes = predEvents.map((e) => e.timeSec);

    const res = matchBoundaryEvents(gtTimes, predTimes, toleranceMs);
    perVideo[video.id] = res;

    totalGt += gtTimes.length;
    totalPred += predTimes.length;
    tp += res.truePositives;
    fp += res.falsePositives;
    fn += res.falseNegatives;

    for (const m of res.matched) {
      allAbsErrors.push(m.absErrorMs);
    }

    if (typeof predSet.inferenceTimeMs === 'number') {
      inferenceTimes.push(predSet.inferenceTimeMs);
    }
    if (typeof predSet.ramMb === 'number') {
      peakRamMb = peakRamMb === null ? predSet.ramMb : Math.max(peakRamMb, predSet.ramMb);
    }

    res.unmatchedPredictionsSec.forEach((t, idx) => {
      const matchingEvent = predEvents.find((e) => Math.abs(e.timeSec - t) < 1e-6);
      const nearest = findNearestTime(t, gtTimes);
      errors.push({
        id: `${run.id}_${video.id}_fp_${idx}`,
        videoId: video.id,
        videoTitle: video.title,
        kind: 'false_positive',
        timeSec: t,
        nearestOtherSec: nearest,
        deltaMs: nearest !== null ? (t - nearest) * 1000 : null,
        eventType: matchingEvent?.type ?? 'hard_cut',
        confidence: matchingEvent?.confidence,
      });
    });

    res.unmatchedGroundTruthSec.forEach((t, idx) => {
      const matchingMarker = gtMarkers.find((m) => Math.abs(m.timeSec - t) < 1e-6);
      const nearest = findNearestTime(t, predTimes);
      errors.push({
        id: `${run.id}_${video.id}_fn_${idx}`,
        videoId: video.id,
        videoTitle: video.title,
        kind: 'false_negative',
        timeSec: t,
        nearestOtherSec: nearest,
        deltaMs: nearest !== null ? (nearest - t) * 1000 : null,
        eventType: matchingMarker?.type ?? 'hard_cut',
      });
    });
  }

  allAbsErrors.sort((a, b) => a - b);
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const meanAbsErrorMs =
    allAbsErrors.length > 0
      ? allAbsErrors.reduce((s, v) => s + v, 0) / allAbsErrors.length
      : null;
  const medianAbsErrorMs =
    allAbsErrors.length > 0
      ? allAbsErrors.length % 2 === 1
        ? allAbsErrors[(allAbsErrors.length - 1) / 2]
        : (allAbsErrors[allAbsErrors.length / 2 - 1] +
            allAbsErrors[allAbsErrors.length / 2]) /
          2
      : null;
  const p95AbsErrorMs = percentile(allAbsErrors, 95);
  const avgInferenceTimeMs =
    inferenceTimes.length > 0
      ? inferenceTimes.reduce((s, v) => s + v, 0) / inferenceTimes.length
      : run.avgInferenceTimeMs ?? null;

  return {
    videosEvaluated,
    totalGroundTruth: totalGt,
    totalPredicted: totalPred,
    truePositives: tp,
    falsePositives: fp,
    falseNegatives: fn,
    precision,
    recall,
    f1,
    meanAbsErrorMs,
    medianAbsErrorMs,
    p95AbsErrorMs,
    avgInferenceTimeMs,
    peakRamMb,
    errors,
    perVideo,
  };
}

export function computeConfusionMatrix(
  pairs: Array<{ groundTruth: string; predicted: string }>,
): ConfusionMatrixResult {
  const labelSet = new Set<string>();
  for (const p of pairs) {
    labelSet.add(p.groundTruth);
    labelSet.add(p.predicted);
  }
  const labels = Array.from(labelSet).sort();
  const idxMap = new Map<string, number>();
  labels.forEach((l, i) => idxMap.set(l, i));

  const matrix = labels.map(() => labels.map(() => 0));
  let correct = 0;

  for (const p of pairs) {
    const r = idxMap.get(p.groundTruth)!;
    const c = idxMap.get(p.predicted)!;
    matrix[r][c] += 1;
    if (r === c) correct += 1;
  }

  return {
    labels,
    matrix,
    total: pairs.length,
    accuracy: pairs.length > 0 ? correct / pairs.length : 0,
  };
}

export function evaluateSegmentConfusion(
  videos: VideoRecord[],
  annotationsByVideo: Record<string, AnnotationDocument>,
  run: BenchmarkRun,
): ConfusionMatrixResult {
  const pairs: Array<{ groundTruth: string; predicted: string }> = [];
  for (const video of videos) {
    const ann = annotationsByVideo[video.id];
    const predSet = run.predictions[video.id];
    if (!ann || !predSet?.segmentPredictions?.length) continue;

    for (const gtSeg of ann.segments) {
      if (gtSeg.provenance !== 'human_verified' && gtSeg.provenance !== 'human_draft') continue;
      let bestOverlap = 0;
      let bestLabel: string | null = null;
      for (const predSeg of predSet.segmentPredictions) {
        const overlap = Math.max(
          0,
          Math.min(gtSeg.endSec, predSeg.endSec) - Math.max(gtSeg.startSec, predSeg.startSec),
        );
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestLabel = predSeg.label;
        }
      }
      if (bestLabel) {
        pairs.push({ groundTruth: gtSeg.label, predicted: bestLabel });
      }
    }
  }
  return computeConfusionMatrix(pairs);
}

/**
 * Verifies leakage-free dataset splitting: variants sharing sourceGroupId or sha256
 * must never appear across different splits (train vs val/test).
 */
export function detectDatasetLeakage(videos: VideoRecord[]): LeakageIssue[] {
  const issues: LeakageIssue[] = [];
  const byGroup = new Map<string, VideoRecord[]>();
  const byHash = new Map<string, VideoRecord[]>();

  for (const v of videos) {
    if (v.split === 'unassigned') continue;
    const gKey = v.sourceGroupId.trim().toLowerCase();
    if (gKey) {
      const arr = byGroup.get(gKey) ?? [];
      arr.push(v);
      byGroup.set(gKey, arr);
    }
    const hKey = v.sha256.trim().toLowerCase();
    if (hKey) {
      const arr = byHash.get(hKey) ?? [];
      arr.push(v);
      byHash.set(hKey, arr);
    }
  }

  for (const [key, list] of byGroup.entries()) {
    const splits = Array.from(new Set(list.map((v) => v.split))).sort();
    if (splits.length > 1) {
      issues.push({
        kind: 'source_group',
        key,
        splits,
        videoIds: list.map((v) => v.id),
      });
    }
  }

  for (const [key, list] of byHash.entries()) {
    const splits = Array.from(new Set(list.map((v) => v.split))).sort();
    if (splits.length > 1) {
      issues.push({
        kind: 'sha256',
        key,
        splits,
        videoIds: list.map((v) => v.id),
      });
    }
  }

  return issues;
}

export function findDuplicateVideoHashes(videos: VideoRecord[]): Record<string, string[]> {
  const map = new Map<string, string[]>();
  for (const v of videos) {
    if (!v.sha256) continue;
    const arr = map.get(v.sha256) ?? [];
    arr.push(v.id);
    map.set(v.sha256, arr);
  }
  const duplicates: Record<string, string[]> = {};
  for (const [hash, ids] of map.entries()) {
    if (ids.length > 1) {
      duplicates[hash] = ids;
    }
  }
  return duplicates;
}

export function computeThresholdSweep(
  groundTruthByVideo: Record<string, number[]>,
  scoredPredictionsByVideo: Record<string, PredictedEvent[]>,
  toleranceMs: number,
  thresholds: number[] = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9],
): ThresholdSweepPoint[] {
  return thresholds.map((threshold) => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const [videoId, gtTimes] of Object.entries(groundTruthByVideo)) {
      const preds = (scoredPredictionsByVideo[videoId] ?? [])
        .filter((e) => (e.confidence ?? 1) >= threshold)
        .map((e) => e.timeSec);
      const res = matchBoundaryEvents(gtTimes, preds, toleranceMs);
      tp += res.truePositives;
      fp += res.falsePositives;
      fn += res.falseNegatives;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    return { threshold, precision, recall, f1, tp, fp, fn };
  });
}
