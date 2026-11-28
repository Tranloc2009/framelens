export type Language = 'vi' | 'en';

export type NavSection =
  | 'overview'
  | 'dataset'
  | 'annotation'
  | 'training'
  | 'evaluation'
  | 'registry'
  | 'failures'
  | 'settings';

export type VideoCategory =
  | 'ugc_product_ads'
  | 'talking_head'
  | 'cinematic'
  | 'affiliate'
  | 'educational'
  | 'lifestyle'
  | 'product_demo'
  | 'motion_graphics'
  | 'ai_generated'
  | 'mixed_media';

export type AnnotationStatus = 'unlabeled' | 'in_progress' | 'labeled' | 'verified';

export type DatasetSplit = 'train' | 'val' | 'test' | 'unassigned';

export interface VideoRecord {
  id: string;
  title: string;
  fileName: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  aspectRatio: string;
  category: VideoCategory;
  annotationStatus: AnnotationStatus;
  source: string;
  license: string;
  split: DatasetSplit;
  sourceGroupId: string;
  notes: string;
  sha256: string;
  fileSizeBytes: number;
  mimeType: string;
  thumbnailDataUrl?: string;
  hasLocalBlob: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MarkerEventType =
  | 'hard_cut'
  | 'fade'
  | 'dissolve'
  | 'transition'
  | 'camera_movement'
  | 'object_movement'
  | 'text_overlay'
  | 'subtitle'
  | 'audio_event';

export type LabelProvenance =
  | 'human_verified'
  | 'human_draft'
  | 'baseline_rea'
  | 'model_prediction';

export interface EventMarker {
  id: string;
  videoId: string;
  timeSec: number;
  type: MarkerEventType;
  provenance: LabelProvenance;
  confidence?: number;
  modelVersion?: string;
  uncertain?: boolean;
  notes?: string;
}

export type ContentSegmentLabel =
  | 'hook'
  | 'introduction'
  | 'product_demo'
  | 'problem'
  | 'solution'
  | 'benefit'
  | 'body'
  | 'cta'
  | 'outro'
  | 'unknown'
  | 'uncertain';

export type HookTechniqueLabel =
  | 'text_first'
  | 'motion_first'
  | 'product_first'
  | 'question'
  | 'problem'
  | 'benefit_statement'
  | 'visual_demo'
  | 'unknown';

export type MotionClassLabel =
  | 'static'
  | 'pan'
  | 'tilt'
  | 'zoom'
  | 'tracking'
  | 'handheld'
  | 'object_movement'
  | 'camera_shake'
  | 'transition'
  | 'unknown';

export interface ContentSegment {
  id: string;
  videoId: string;
  startSec: number;
  endSec: number;
  label: ContentSegmentLabel;
  hookTechnique?: HookTechniqueLabel;
  motionClass?: MotionClassLabel;
  provenance: LabelProvenance;
  confidence?: number;
  notes?: string;
}

export interface AnnotationDocument {
  videoId: string;
  markers: EventMarker[];
  segments: ContentSegment[];
  updatedAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export type ModelTask = 'cutnet' | 'motionnet' | 'hooknet' | 'scenenet';

export type CutNetArchitecture =
  | 'logistic_regression'
  | 'random_forest'
  | 'gradient_boosting';

export type TrainingJobStatus =
  | 'queued'
  | 'preparing_dataset'
  | 'training'
  | 'validating'
  | 'evaluating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TrainingConfig {
  datasetVersion: string;
  task: ModelTask;
  architecture: CutNetArchitecture | string;
  features: string[];
  batchSize?: number;
  epochs?: number;
  learningRate?: number;
  randomSeed: number;
  device: 'cpu' | 'cuda';
  outputDir: string;
  toleranceMs: number;
  thresholdTuning: boolean;
}

export interface TrainingJob {
  id: string;
  name: string;
  config: TrainingConfig;
  status: TrainingJobStatus;
  progressPercent?: number;
  currentEpoch?: number;
  totalEpochs?: number;
  metricsHistory: Array<{
    step: number;
    trainLoss?: number;
    valLoss?: number;
    valF1?: number;
    valPrecision?: number;
    valRecall?: number;
  }>;
  logs: string[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  errorMessage?: string;
  resultModelId?: string;
}

export interface PredictedEvent {
  timeSec: number;
  type: MarkerEventType;
  confidence?: number;
}

export interface VideoPredictionSet {
  videoId: string;
  events: PredictedEvent[];
  segmentPredictions?: Array<{
    startSec: number;
    endSec: number;
    label: string;
    confidence?: number;
  }>;
  inferenceTimeMs?: number;
  ramMb?: number;
}

export interface BenchmarkRun {
  id: string;
  name: string;
  engineKind: 'baseline_rea' | 'cutnet' | 'motionnet' | 'hooknet' | 'scenenet';
  engineVersion: string;
  repoUrl?: string;
  gitCommit?: string;
  dependenciesSnapshot?: string[];
  config: Record<string, unknown>;
  splitEvaluated: DatasetSplit | 'all';
  toleranceMs: number;
  modelSizeBytes?: number;
  avgInferenceTimeMs?: number;
  peakRamMb?: number;
  predictions: Record<string, VideoPredictionSet>;
  verified: boolean;
  createdAt: string;
  notes?: string;
}

export type FailureCategory =
  | 'false_cut_camera_motion'
  | 'false_cut_lighting'
  | 'missed_cut'
  | 'wrong_scene_class'
  | 'wrong_ocr'
  | 'wrong_transition'
  | 'wrong_hook_class'
  | 'timestamp_error';

export interface FailureCase {
  id: string;
  videoId: string;
  timeSec: number;
  endSec?: number;
  category: FailureCategory;
  predictedLabel: string;
  groundTruthLabel: string;
  sourceRunId?: string;
  notes: string;
  queuedForNextDataset: boolean;
  createdAt: string;
}

export type ModelLifecycleStatus =
  | 'experimental'
  | 'candidate'
  | 'validated'
  | 'approved'
  | 'rejected'
  | 'archived';

export interface ModelManifest {
  schemaVersion: string;
  modelName: string;
  task: ModelTask;
  version: string;
  format: 'onnx' | 'sklearn_skops' | 'sklearn_joblib';
  inputSchema: {
    featureNames: string[];
    dtype: string;
    shape: (number | string)[];
  };
  preprocessing: {
    targetFps: number;
    resizeWidth: number;
    resizeHeight: number;
    colorSpace: string;
    normalization: string;
    windowFrames: number;
  };
  outputSchema: {
    type: string;
    threshold: number;
    classes: string[];
  };
  onnxParity?: {
    verified: boolean;
    maxAbsDiff: number;
    meanAbsDiff: number;
    runtime: string;
  };
}

export interface ModelRegistryEntry {
  id: string;
  name: string;
  task: ModelTask;
  version: string;
  datasetVersion: string;
  status: ModelLifecycleStatus;
  trainingConfig: Record<string, unknown>;
  evaluationSummary: {
    split: string;
    toleranceMs: number;
    precision: number;
    recall: number;
    f1: number;
    meanTimestampErrorMs: number | null;
    avgInferenceTimeMs?: number;
    peakRamMb?: number;
    baselineDeltaF1?: number;
  };
  modelFileName: string;
  onnxFileName?: string;
  modelSizeBytes: number;
  sha256?: string;
  dependencies: string[];
  license: string;
  manifest: ModelManifest;
  integrationNotes: string;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
  rolledBackFromVersion?: string;
}

export interface WorkerHardwareTelemetry {
  cpuModel?: string;
  cpuPercent?: number;
  ramUsedGb?: number;
  ramTotalGb?: number;
  gpuName?: string;
  gpuVramUsedMb?: number;
  gpuVramTotalMb?: number;
  cudaAvailable?: boolean;
  ffmpegAvailable?: boolean;
  pythonVersion?: string;
}

export interface WorkerConnectionState {
  connected: boolean;
  checking: boolean;
  baseUrl: string;
  workerVersion?: string;
  reaVideoEngine?: {
    available: boolean;
    version?: string;
    commit?: string;
  };
  hardware?: WorkerHardwareTelemetry;
  lastCheckedAt?: string;
  error?: string;
}

export interface LabSettings {
  language: Language;
  workerUrl: string;
  defaultToleranceMs: number;
  defaultFps: number;
  datasetVersionTag: string;
}
