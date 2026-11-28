import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeConfusionMatrix,
  computeThresholdSweep,
  detectDatasetLeakage,
  evaluateBenchmarkAgainstGroundTruth,
  findDuplicateVideoHashes,
  matchBoundaryEvents,
} from './evaluation';
import type { AnnotationDocument, BenchmarkRun, VideoRecord } from '../types/lab';

test('matchBoundaryEvents matches within tolerance and computes exact timestamp error', () => {
  const gt = [1.0, 3.5, 7.2];
  const pred = [1.08, 3.45, 5.0]; // 1.08 matches 1.0 (+80ms), 3.45 matches 3.5 (-50ms), 5.0 is FP, 7.2 is FN
  const res = matchBoundaryEvents(gt, pred, 150);

  assert.equal(res.truePositives, 2);
  assert.equal(res.falsePositives, 1);
  assert.equal(res.falseNegatives, 1);
  assert.ok(Math.abs(res.precision - 2 / 3) < 1e-6);
  assert.ok(Math.abs(res.recall - 2 / 3) < 1e-6);
  assert.ok(Math.abs(res.f1 - 2 / 3) < 1e-6);
  assert.ok(res.meanAbsErrorMs !== null && Math.abs(res.meanAbsErrorMs - 65) < 1e-6);
  assert.deepEqual(res.unmatchedPredictionsSec, [5.0]);
  assert.deepEqual(res.unmatchedGroundTruthSec, [7.2]);
});

test('matchBoundaryEvents resolves competing nearby predictions greedily by minimum distance', () => {
  const gt = [2.0];
  const pred = [1.85, 2.02]; // 2.02 is closer (20ms vs 150ms)
  const res = matchBoundaryEvents(gt, pred, 200);

  assert.equal(res.truePositives, 1);
  assert.equal(res.falsePositives, 1);
  assert.equal(res.matched[0].predictedSec, 2.02);
  assert.deepEqual(res.unmatchedPredictionsSec, [1.85]);
});

test('detectDatasetLeakage flags shared sourceGroupId or sha256 across splits', () => {
  const baseVideo: Omit<VideoRecord, 'id' | 'split' | 'sourceGroupId' | 'sha256'> = {
    title: 'Sample',
    fileName: 'sample.mp4',
    durationSec: 15,
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: '9:16',
    category: 'ugc_product_ads',
    annotationStatus: 'verified',
    source: 'Internal Shoot',
    license: 'Owned',
    notes: '',
    fileSizeBytes: 1000,
    mimeType: 'video/mp4',
    hasLocalBlob: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const videos: VideoRecord[] = [
    { ...baseVideo, id: 'v1', split: 'train', sourceGroupId: 'shoot_01', sha256: 'hash_a' },
    { ...baseVideo, id: 'v2', split: 'test', sourceGroupId: 'shoot_01', sha256: 'hash_b' },
    { ...baseVideo, id: 'v3', split: 'val', sourceGroupId: 'shoot_02', sha256: 'hash_a' },
    { ...baseVideo, id: 'v4', split: 'train', sourceGroupId: 'shoot_03', sha256: 'hash_c' },
  ];

  const issues = detectDatasetLeakage(videos);
  assert.equal(issues.length, 2);
  assert.ok(issues.some((i) => i.kind === 'source_group' && i.key === 'shoot_01'));
  assert.ok(issues.some((i) => i.kind === 'sha256' && i.key === 'hash_a'));

  const dupes = findDuplicateVideoHashes(videos);
  assert.deepEqual(dupes['hash_a'], ['v1', 'v3']);
});

test('evaluateBenchmarkAgainstGroundTruth computes dataset metrics and error evidence', () => {
  const video: VideoRecord = {
    id: 'vid_1',
    title: 'Skincare UGC 01',
    fileName: 'skincare_01.mp4',
    durationSec: 20,
    width: 1080,
    height: 1920,
    fps: 30,
    aspectRatio: '9:16',
    category: 'ugc_product_ads',
    annotationStatus: 'verified',
    source: 'Studio',
    license: 'Internal',
    split: 'val',
    sourceGroupId: 'g1',
    notes: '',
    sha256: 'abc123',
    fileSizeBytes: 5000,
    mimeType: 'video/mp4',
    hasLocalBlob: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const ann: AnnotationDocument = {
    videoId: 'vid_1',
    markers: [
      { id: 'm1', videoId: 'vid_1', timeSec: 2.0, type: 'hard_cut', provenance: 'human_verified' },
      { id: 'm2', videoId: 'vid_1', timeSec: 6.0, type: 'hard_cut', provenance: 'human_verified' },
      // Algorithm prediction stored in doc should NOT count as ground truth
      { id: 'm3', videoId: 'vid_1', timeSec: 9.0, type: 'hard_cut', provenance: 'baseline_rea' },
    ],
    segments: [],
    updatedAt: '2026-01-01T00:00:00Z',
  };

  const run: BenchmarkRun = {
    id: 'run_1',
    name: 'rea-video baseline',
    engineKind: 'baseline_rea',
    engineVersion: '0.1.0',
    config: {},
    splitEvaluated: 'val',
    toleranceMs: 150,
    predictions: {
      vid_1: {
        videoId: 'vid_1',
        events: [
          { timeSec: 2.04, type: 'hard_cut', confidence: 0.91 },
          { timeSec: 11.2, type: 'hard_cut', confidence: 0.55 },
        ],
        inferenceTimeMs: 420,
        ramMb: 310,
      },
    },
    verified: true,
    createdAt: '2026-01-01T00:00:00Z',
  };

  const result = evaluateBenchmarkAgainstGroundTruth([video], { vid_1: ann }, run, 150);
  assert.equal(result.videosEvaluated, 1);
  assert.equal(result.truePositives, 1);
  assert.equal(result.falsePositives, 1);
  assert.equal(result.falseNegatives, 1);
  assert.equal(result.avgInferenceTimeMs, 420);
  assert.equal(result.peakRamMb, 310);
  assert.equal(result.errors.length, 2);
});

test('computeConfusionMatrix and computeThresholdSweep calculate expected values', () => {
  const cm = computeConfusionMatrix([
    { groundTruth: 'hook', predicted: 'hook' },
    { groundTruth: 'hook', predicted: 'body' },
    { groundTruth: 'cta', predicted: 'cta' },
  ]);
  assert.equal(cm.total, 3);
  assert.ok(Math.abs(cm.accuracy - 2 / 3) < 1e-6);

  const sweep = computeThresholdSweep(
    { v1: [1.0, 5.0] },
    {
      v1: [
        { timeSec: 1.01, type: 'hard_cut', confidence: 0.9 },
        { timeSec: 3.0, type: 'hard_cut', confidence: 0.4 },
        { timeSec: 5.02, type: 'hard_cut', confidence: 0.7 },
      ],
    },
    150,
    [0.3, 0.6],
  );
  assert.equal(sweep[0].fp, 1);
  assert.equal(sweep[1].fp, 0);
  assert.equal(sweep[1].f1, 1);
});
