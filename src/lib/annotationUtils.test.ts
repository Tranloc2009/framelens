import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAspectRatioLabel,
  createHistory,
  formatTimecode,
  mergeAdjacentSegments,
  parseDatasetCsv,
  pushHistory,
  redoHistory,
  serializeDatasetCsv,
  splitSegmentAtTime,
  stepFrame,
  undoHistory,
} from './annotationUtils';
import type { ContentSegment, VideoRecord } from '../types/lab';

test('undoHistory and redoHistory maintain state transitions cleanly', () => {
  let stack = createHistory<number[]>([1]);
  stack = pushHistory(stack, [1, 2]);
  stack = pushHistory(stack, [1, 2, 3]);
  assert.deepEqual(stack.present, [1, 2, 3]);

  stack = undoHistory(stack);
  assert.deepEqual(stack.present, [1, 2]);

  stack = redoHistory(stack);
  assert.deepEqual(stack.present, [1, 2, 3]);

  stack = undoHistory(stack);
  stack = pushHistory(stack, [1, 9]);
  assert.deepEqual(stack.future, []);
  assert.deepEqual(stack.present, [1, 9]);
});

test('splitSegmentAtTime and mergeAdjacentSegments preserve timeline boundaries', () => {
  const initial: ContentSegment[] = [
    {
      id: 's1',
      videoId: 'v1',
      startSec: 0,
      endSec: 6,
      label: 'hook',
      provenance: 'human_draft',
      notes: 'Opening',
    },
  ];

  const split = splitSegmentAtTime(initial, 's1', 2.5, 's2');
  assert.equal(split.length, 2);
  assert.equal(split[0].endSec, 2.5);
  assert.equal(split[1].startSec, 2.5);
  assert.equal(split[1].endSec, 6);

  const merged = mergeAdjacentSegments(split, 's1', 's2');
  assert.equal(merged.length, 1);
  assert.equal(merged[0].startSec, 0);
  assert.equal(merged[0].endSec, 6);
});

test('stepFrame and formatTimecode compute exact frame steps', () => {
  const next = stepFrame(1.0, 1, 30, 10);
  assert.ok(Math.abs(next - 31 / 30) < 1e-6);
  const clamped = stepFrame(0, -5, 30, 10);
  assert.equal(clamped, 0);
  assert.equal(formatTimecode(65.5, 30), '01:05.500 [f15]');
  assert.equal(computeAspectRatioLabel(1080, 1920), '9:16');
});

test('serializeDatasetCsv and parseDatasetCsv round-trip metadata safely', () => {
  const videos: VideoRecord[] = [
    {
      id: 'vid_001',
      title: 'Serum Demo, "9:16"',
      fileName: 'serum_demo.mp4',
      durationSec: 18.4,
      width: 1080,
      height: 1920,
      fps: 30,
      aspectRatio: '9:16',
      category: 'product_demo',
      annotationStatus: 'verified',
      source: 'In-house Studio',
      license: 'Commercial Owned',
      split: 'train',
      sourceGroupId: 'grp_serum',
      notes: 'Fast cut at 00:02.1',
      sha256: 'deadbeef',
      fileSizeBytes: 123456,
      mimeType: 'video/mp4',
      hasLocalBlob: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const csv = serializeDatasetCsv(videos, {});
  const parsed = parseDatasetCsv(csv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'vid_001');
  assert.equal(parsed[0].title, 'Serum Demo, "9:16"');
  assert.equal(parsed[0].split, 'train');
  assert.equal(parsed[0].category, 'product_demo');
});
