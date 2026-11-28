import JSZip from 'jszip';
import { parseDatasetCsv, serializeDatasetCsv } from './annotationUtils';
import { WORKER_SOURCE_FILES } from './workerBundle';
import type {
  AnnotationDocument,
  BenchmarkRun,
  FailureCase,
  ModelRegistryEntry,
  VideoRecord,
} from '../types/lab';
import type { DatasetEvaluationResult } from './evaluation';

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerFileDownload(blob, filename);
}

export function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  triggerFileDownload(blob, filename);
}

export async function exportLocalWorkerZip(): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder('framelens-local-worker');
  if (!folder) return;
  for (const file of WORKER_SOURCE_FILES) {
    folder.file(file.path, file.content);
  }
  folder.file('workspace/videos/.gitkeep', '# Place authorized short-form videos here. Never commit large or private videos.\n');
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerFileDownload(blob, 'framelens-local-worker-windows.zip');
}

export interface WorkspaceBundlePayload {
  schemaVersion: string;
  exportedAt: string;
  datasetVersionTag: string;
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  benchmarks: BenchmarkRun[];
  failures: FailureCase[];
  models: ModelRegistryEntry[];
}

export async function exportWorkspaceZip(payload: WorkspaceBundlePayload, filename: string): Promise<void> {
  const zip = new JSZip();
  zip.file('dataset_annotations.json', JSON.stringify(payload, null, 2));
  zip.file('dataset.csv', serializeDatasetCsv(payload.videos, payload.annotations));
  if (payload.benchmarks.length > 0) {
    zip.file('benchmarks.json', JSON.stringify(payload.benchmarks, null, 2));
  }
  if (payload.models.length > 0) {
    zip.file('model_registry.json', JSON.stringify(payload.models, null, 2));
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerFileDownload(blob, filename);
}

export function exportEvaluationCsv(
  runName: string,
  toleranceMs: number,
  videos: VideoRecord[],
  evalResult: DatasetEvaluationResult,
): void {
  const headers = [
    'runName',
    'toleranceMs',
    'videoId',
    'videoTitle',
    'split',
    'tp',
    'fp',
    'fn',
    'precision',
    'recall',
    'f1',
    'meanAbsErrorMs',
    'p95AbsErrorMs',
  ];
  const rows = videos
    .filter((v) => evalResult.perVideo[v.id])
    .map((v) => {
      const m = evalResult.perVideo[v.id];
      return [
        `"${runName.replace(/"/g, '""')}"`,
        toleranceMs,
        v.id,
        `"${v.title.replace(/"/g, '""')}"`,
        v.split,
        m.truePositives,
        m.falsePositives,
        m.falseNegatives,
        m.precision.toFixed(4),
        m.recall.toFixed(4),
        m.f1.toFixed(4),
        m.meanAbsErrorMs !== null ? m.meanAbsErrorMs.toFixed(2) : '',
        m.p95AbsErrorMs !== null ? m.p95AbsErrorMs.toFixed(2) : '',
      ].join(',');
    });
  downloadText([headers.join(','), ...rows].join('\n'), `evaluation_${Date.now()}.csv`, 'text/csv;charset=utf-8');
}

export interface ImportedDataResult {
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  benchmarks: BenchmarkRun[];
  failures: FailureCase[];
  models: ModelRegistryEntry[];
  summaryMessage: string;
}

export async function parseImportedFile(file: File): Promise<ImportedDataResult> {
  const lower = file.name.toLowerCase();
  const result: ImportedDataResult = {
    videos: [],
    annotations: {},
    benchmarks: [],
    failures: [],
    models: [],
    summaryMessage: '',
  };

  if (lower.endsWith('.csv')) {
    const text = await file.text();
    result.videos = parseDatasetCsv(text);
    result.summaryMessage = `Imported ${result.videos.length} video metadata rows from CSV.`;
    return result;
  }

  if (lower.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file);
    const jsonEntry =
      zip.file('dataset_annotations.json') ??
      Object.values(zip.files).find((f) => !f.dir && f.name.endsWith('.json'));
    if (jsonEntry) {
      const raw = JSON.parse(await jsonEntry.async('text')) as Partial<WorkspaceBundlePayload>;
      mergeParsedJsonObject(raw, result);
    } else {
      const csvEntry = Object.values(zip.files).find((f) => !f.dir && f.name.endsWith('.csv'));
      if (csvEntry) {
        result.videos = parseDatasetCsv(await csvEntry.async('text'));
      }
    }
    result.summaryMessage = `Imported ZIP: ${result.videos.length} videos, ${Object.keys(result.annotations).length} annotations, ${result.benchmarks.length} benchmarks, ${result.models.length} models.`;
    return result;
  }

  // Default: JSON file (supports full workspace bundle, single annotation doc, benchmark run, or model manifest)
  const raw = JSON.parse(await file.text()) as Record<string, unknown>;
  mergeParsedJsonObject(raw, result);
  result.summaryMessage = `Imported JSON: ${result.videos.length} videos, ${Object.keys(result.annotations).length} annotations, ${result.benchmarks.length} benchmarks, ${result.models.length} models.`;
  return result;
}

function mergeParsedJsonObject(raw: Record<string, unknown>, target: ImportedDataResult): void {
  if (Array.isArray(raw.videos)) {
    target.videos.push(...(raw.videos as VideoRecord[]));
  }
  if (raw.annotations && typeof raw.annotations === 'object' && !Array.isArray(raw.annotations)) {
    Object.assign(target.annotations, raw.annotations as Record<string, AnnotationDocument>);
  }
  // Single AnnotationDocument import
  if (typeof raw.videoId === 'string' && (Array.isArray(raw.markers) || Array.isArray(raw.segments))) {
    target.annotations[raw.videoId] = raw as unknown as AnnotationDocument;
  }
  if (Array.isArray(raw.benchmarks)) {
    target.benchmarks.push(...(raw.benchmarks as BenchmarkRun[]));
  }
  // Single BenchmarkRun import
  if (typeof raw.engineKind === 'string' && raw.predictions && typeof raw.predictions === 'object') {
    target.benchmarks.push(raw as unknown as BenchmarkRun);
  }
  if (Array.isArray(raw.failures)) {
    target.failures.push(...(raw.failures as FailureCase[]));
  }
  if (Array.isArray(raw.models)) {
    target.models.push(...(raw.models as ModelRegistryEntry[]));
  }
  // Single ModelRegistryEntry or worker ModelManifest import
  if (typeof raw.modelName === 'string' && typeof raw.schemaVersion === 'string' && raw.inputSchema) {
    const now = new Date().toISOString();
    const evalObj = (raw.evaluation as Record<string, unknown> | undefined) ?? {};
    target.models.push({
      id: `mdl_${Date.now().toString(36)}`,
      name: raw.modelName,
      task: (raw.task as ModelRegistryEntry['task']) || 'cutnet',
      version: String(raw.version || '0.1.0'),
      datasetVersion: String(raw.datasetVersion || 'imported'),
      status: 'experimental',
      trainingConfig: (raw.trainingConfig as Record<string, unknown>) || {},
      evaluationSummary: {
        split: String(evalObj.split || 'val'),
        toleranceMs: Number(evalObj.toleranceMs ?? 150),
        precision: Number(evalObj.precision ?? 0),
        recall: Number(evalObj.recall ?? 0),
        f1: Number(evalObj.f1 ?? 0),
        meanTimestampErrorMs:
          typeof evalObj.meanTimestampErrorMs === 'number' ? evalObj.meanTimestampErrorMs : null,
      },
      modelFileName: `${raw.modelName}_${raw.version || '0.1.0'}.${raw.format === 'onnx' ? 'onnx' : 'joblib'}`,
      onnxFileName: raw.format === 'onnx' ? `${raw.modelName}_${raw.version || '0.1.0'}.onnx` : undefined,
      modelSizeBytes: Number(raw.modelSizeBytes ?? 0),
      sha256: typeof raw.sha256 === 'string' ? raw.sha256 : undefined,
      dependencies: Array.isArray(raw.dependencies)
        ? (raw.dependencies as string[])
        : ['onnxruntime==1.20.1', 'opencv-python==4.10.0.84', 'numpy==2.1.3'],
      license: String(raw.license || 'Internal Proprietary — FrameLens Research'),
      manifest: raw as unknown as ModelRegistryEntry['manifest'],
      integrationNotes: 'Imported from Local Training Worker manifest. Verify ONNX parity before approval.',
      verified: Boolean((raw.onnxParity as Record<string, unknown> | undefined)?.verified),
      createdAt: now,
      updatedAt: now,
    });
  }
}

export function generateCodexIntegrationGuide(model: ModelRegistryEntry): string {
  return `# FrameLens Integration Instructions (Codex)

Model: ${model.name} v${model.version}
Task: ${model.task}
Status: ${model.status.toUpperCase()} (${model.verified ? 'VERIFIED' : 'NOT VERIFIED'})
Dataset Version: ${model.datasetVersion}
Artifact File: ${model.onnxFileName || model.modelFileName}
SHA-256: ${model.sha256 || 'N/A — compute from local artifact'}

## 1. Input Schema
- Dtype: ${model.manifest.inputSchema.dtype}
- Shape: ${JSON.stringify(model.manifest.inputSchema.shape)}
- Ordered Features:
${model.manifest.inputSchema.featureNames.map((f, i) => `  ${i + 1}. ${f}`).join('\n')}

## 2. Preprocessing Contract
- Target FPS: ${model.manifest.preprocessing.targetFps}
- Frame Resize: ${model.manifest.preprocessing.resizeWidth}x${model.manifest.preprocessing.resizeHeight}
- Color Space: ${model.manifest.preprocessing.colorSpace}
- Normalization: ${model.manifest.preprocessing.normalization}
- Window Frames: ${model.manifest.preprocessing.windowFrames}

## 3. Output & Thresholding
- Output Type: ${model.manifest.outputSchema.type}
- Operating Threshold: ${model.manifest.outputSchema.threshold}
- Classes: ${model.manifest.outputSchema.classes.join(', ')}

## 4. Safety & Rollback Checklist
- Verify artifact SHA-256 before loading into FrameLens runtime.
- Never load untrusted pickle files; prefer ONNX Runtime (${model.manifest.onnxParity?.runtime || 'CPUExecutionProvider'}).
- ONNX Numerical Parity: ${model.manifest.onnxParity ? `verified=${model.manifest.onnxParity.verified}, maxAbsDiff=${model.manifest.onnxParity.maxAbsDiff}` : 'NOT VERIFIED'}
- Keep previous approved version available for instant rollback in FrameLens configuration.
`;
}
