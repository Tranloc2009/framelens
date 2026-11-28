import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Download,
  Play,
  RefreshCw,
  ServerOff,
  Square,
  Terminal,
} from 'lucide-react';
import type {
  AnnotationDocument,
  CutNetArchitecture,
  ModelTask,
  TrainingConfig,
  TrainingJob,
  VideoRecord,
  WorkerConnectionState,
} from '../types/lab';
import type { Translations } from '../i18n/translations';
import { detectDatasetLeakage } from '../lib/evaluation';
import { exportLocalWorkerZip } from '../lib/exportImport';

interface TrainingCenterProps {
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  jobs: TrainingJob[];
  workerState: WorkerConnectionState;
  datasetVersionTag: string;
  defaultToleranceMs: number;
  t: Translations;
  onStartJob: (name: string, config: TrainingConfig) => Promise<void>;
  onCancelJob: (jobId: string) => Promise<void>;
  onRefreshJobs: () => Promise<void>;
  onOpenSettings: () => void;
}

const CUTNET_FEATURES = [
  { id: 'histogram_diff', label: 'Histogram difference (HSV Bhattacharyya)' },
  { id: 'edge_diff', label: 'Edge difference (Canny)' },
  { id: 'frame_diff', label: 'Frame difference (MAE)' },
  { id: 'ssim_inv', label: 'Structural similarity (1 - SSIM)' },
  { id: 'optical_flow_mag', label: 'Optical flow magnitude (Farneback)' },
  { id: 'optical_flow_consistency', label: 'Temporal flow consistency' },
  { id: 'orb_mismatch_ratio', label: 'Local feature matching (ORB mismatch)' },
  { id: 'luma_delta', label: 'Luma changes (ΔY)' },
];

export const TrainingCenter: React.FC<TrainingCenterProps> = ({
  videos,
  annotations,
  jobs,
  workerState,
  datasetVersionTag,
  defaultToleranceMs,
  t,
  onStartJob,
  onCancelJob,
  onRefreshJobs,
  onOpenSettings,
}) => {
  const [task, setTask] = useState<ModelTask>('cutnet');
  const [architecture, setArchitecture] = useState<CutNetArchitecture>('logistic_regression');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(
    CUTNET_FEATURES.map((f) => f.id),
  );
  const [jobName, setJobName] = useState('CutNet-v0.1-baseline-exp');
  const [datasetVersion, setDatasetVersion] = useState(datasetVersionTag);
  const [randomSeed, setRandomSeed] = useState(42);
  const [device, setDevice] = useState<'cpu' | 'cuda'>('cpu');
  const [outputDir, setOutputDir] = useState('outputs/cutnet_exp_01');
  const [toleranceMs, setToleranceMs] = useState(defaultToleranceMs);
  const [thresholdTuning, setThresholdTuning] = useState(true);
  const [batchSize, setBatchSize] = useState(32);
  const [epochs, setEpochs] = useState(20);
  const [learningRate, setLearningRate] = useState(0.001);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(jobs[0]?.id ?? null);

  const leakageIssues = useMemo(() => detectDatasetLeakage(videos), [videos]);
  const trainCount = videos.filter((v) => v.split === 'train').length;
  const valCount = videos.filter((v) => v.split === 'val').length;
  const testCount = videos.filter((v) => v.split === 'test').length;

  const verifiedSegmentsCount = useMemo(() => {
    let count = 0;
    for (const doc of Object.values(annotations)) {
      count += doc.segments.filter((s) => s.provenance === 'human_verified').length;
    }
    return count;
  }, [annotations]);

  const isP2Task = task !== 'cutnet';
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null;

  const toggleFeature = (id: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!workerState.connected) {
      setErrorMsg(t.training.workerRequiredError);
      return;
    }
    if (leakageIssues.length > 0) {
      setErrorMsg(t.dataset.leakageWarning);
      return;
    }
    if (task === 'cutnet' && selectedFeatures.length === 0) {
      setErrorMsg('Select at least one visual feature for CutNet.');
      return;
    }

    setSubmitting(true);
    try {
      const config: TrainingConfig = {
        datasetVersion,
        task,
        architecture,
        features: selectedFeatures,
        batchSize: isP2Task ? batchSize : undefined,
        epochs: isP2Task ? epochs : undefined,
        learningRate: isP2Task ? learningRate : undefined,
        randomSeed,
        device,
        outputDir,
        toleranceMs,
        thresholdTuning,
      };
      await onStartJob(jobName.trim() || `CutNet_${Date.now()}`, config);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to start training job.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.training.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.training.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void exportLocalWorkerZip()}
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#D7F85B]" />
            {t.worker.downloadBundle}
          </button>
          <button
            type="button"
            onClick={() => void onRefreshJobs()}
            disabled={!workerState.connected}
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Worker
          </button>
        </div>
      </div>

      {/* Offline Worker Guardrail */}
      {!workerState.connected && (
        <div className="bg-[#151518] border border-[#29292E] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ServerOff className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-[#FBBF24]">
                {t.worker.disconnectedBannerTitle}
              </div>
              <p className="text-xs text-[#A1A1AA] mt-0.5">{t.training.noFakeTrainingNotice}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#D7F85B]"
          >
            {t.overview.openWorkerSetup}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Configuration Form */}
        <section className="xl:col-span-5 bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.training.newJobTitle}</h2>
            <p className="text-xs text-[#A1A1AA] mt-1 font-mono tabular-nums">
              Dataset splits: Train {trainCount} · Val {valCount} · Test {testCount}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
            {/* Model Track Selector */}
            <div className="space-y-1.5">
              <label className="block text-[#A1A1AA]">{t.training.targetTask}</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'cutnet', title: '01 · CutNet', tag: 'P1 Priority' },
                    { id: 'motionnet', title: '02 · MotionNet', tag: 'P2 · NOT VERIFIED' },
                    { id: 'hooknet', title: '03 · HookNet', tag: 'P2 · NOT VERIFIED' },
                    { id: 'scenenet', title: '04 · SceneNet', tag: 'P2 · NOT VERIFIED' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTask(item.id)}
                    className={`p-2.5 rounded-md border text-left transition-colors ${
                      task === item.id
                        ? 'bg-[#101012] border-[#D7F85B] text-[#F4F4F5]'
                        : 'bg-[#09090B] border-[#29292E] text-[#A1A1AA] hover:border-[#3F3F46]'
                    }`}
                  >
                    <div className="font-semibold text-xs text-[#F4F4F5]">{item.title}</div>
                    <div
                      className={`mt-0.5 font-mono text-[10px] ${
                        item.id === 'cutnet' ? 'text-[#D7F85B]' : 'text-[#FBBF24]'
                      }`}
                    >
                      {item.tag}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {isP2Task && (
              <div className="p-3 rounded bg-[#FBBF24]/10 border border-[#FBBF24]/30 text-[#FBBF24] space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t.common.notVerified} · P2 Research Track
                </div>
                <p className="text-[11px] leading-relaxed">
                  {t.training.p2GateNotice} (Current verified segments: {verifiedSegmentsCount})
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 col-span-2">
                <span className="text-[#A1A1AA]">Experiment Name</span>
                <input
                  type="text"
                  required
                  value={jobName}
                  onChange={(e) => setJobName(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.datasetVersion}</span>
                <input
                  type="text"
                  required
                  value={datasetVersion}
                  onChange={(e) => setDatasetVersion(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.architecture}</span>
                <select
                  value={architecture}
                  onChange={(e) => setArchitecture(e.target.value as CutNetArchitecture)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                >
                  <option value="logistic_regression">Logistic Regression (CPU-fast)</option>
                  <option value="random_forest">Random Forest (160 trees)</option>
                  <option value="gradient_boosting">Hist Gradient Boosting</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.randomSeed}</span>
                <input
                  type="number"
                  value={randomSeed}
                  onChange={(e) => setRandomSeed(Number(e.target.value) || 42)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.device}</span>
                <select
                  value={device}
                  onChange={(e) => setDevice(e.target.value as 'cpu' | 'cuda')}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                >
                  <option value="cpu">CPU (Intel i5-12400F Priority)</option>
                  <option value="cuda">CUDA GPU (RTX 3050 6GB if supported)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.toleranceMs}</span>
                <input
                  type="number"
                  min={20}
                  max={2000}
                  value={toleranceMs}
                  onChange={(e) => setToleranceMs(Number(e.target.value) || 150)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.training.outputDir}</span>
                <input
                  type="text"
                  required
                  value={outputDir}
                  onChange={(e) => setOutputDir(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                />
              </label>

              {isP2Task && (
                <>
                  <label className="block space-y-1">
                    <span className="text-[#A1A1AA]">{t.training.batchSize}</span>
                    <input
                      type="number"
                      min={4}
                      max={256}
                      value={batchSize}
                      onChange={(e) => setBatchSize(Number(e.target.value) || 32)}
                      className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[#A1A1AA]">{t.training.epochs}</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={epochs}
                      onChange={(e) => setEpochs(Number(e.target.value) || 20)}
                      className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                    />
                  </label>
                  <label className="block space-y-1 col-span-2">
                    <span className="text-[#A1A1AA]">{t.training.learningRate}</span>
                    <input
                      type="number"
                      step="0.0001"
                      value={learningRate}
                      onChange={(e) => setLearningRate(Number(e.target.value) || 0.001)}
                      className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                    />
                  </label>
                </>
              )}
            </div>

            {task === 'cutnet' && (
              <div className="space-y-2 border-t border-[#29292E] pt-3">
                <div className="text-[#A1A1AA]">{t.training.features}</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {CUTNET_FEATURES.map((feat) => (
                    <label
                      key={feat.id}
                      className="flex items-center gap-2 text-[#F4F4F5] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFeatures.includes(feat.id)}
                        onChange={() => toggleFeature(feat.id)}
                        className="accent-[#D7F85B]"
                      />
                      <span>{feat.label}</span>
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-[#F4F4F5] pt-2">
                  <input
                    type="checkbox"
                    checked={thresholdTuning}
                    onChange={(e) => setThresholdTuning(e.target.checked)}
                    className="accent-[#D7F85B]"
                  />
                  <span>{t.training.thresholdTuning}</span>
                </label>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#EF4444]"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-[#D7F85B] text-[#09090B] font-semibold hover:bg-[#c8eb4c] disabled:opacity-45 transition-colors flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5" />
              {submitting ? 'Dispatching...' : t.training.startJob}
            </button>
          </form>
        </section>

        {/* Right: Real Worker Jobs & Log Console */}
        <section className="xl:col-span-7 space-y-4">
          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-5">
            <h2 className="text-sm font-semibold text-[#F4F4F5] mb-3">
              {t.training.jobsListTitle} ({jobs.length})
            </h2>

            {jobs.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Cpu className="w-7 h-7 text-[#A1A1AA] mx-auto" />
                <div className="text-sm font-medium text-[#F4F4F5]">{t.training.noJobsTitle}</div>
                <p className="text-xs text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
                  {t.training.noJobsBody}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#29292E] text-xs">
                {jobs.map((job) => {
                  const isRunning =
                    job.status === 'queued' ||
                    job.status === 'preparing_dataset' ||
                    job.status === 'training' ||
                    job.status === 'validating' ||
                    job.status === 'evaluating';
                  return (
                    <div
                      key={job.id}
                      className={`py-3 flex items-center justify-between gap-3 cursor-pointer ${
                        selectedJob?.id === job.id ? 'bg-[#101012] -mx-3 px-3 rounded' : ''
                      }`}
                      onClick={() => setSelectedJobId(job.id)}
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#F4F4F5] truncate">{job.name}</div>
                        <div className="font-mono text-[11px] text-[#A1A1AA] mt-0.5">
                          {job.config.task} · {job.config.architecture} · seed {job.config.randomSeed}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-mono text-[11px] ${
                            job.status === 'completed'
                              ? 'text-[#34D399]'
                              : job.status === 'failed'
                                ? 'text-[#EF4444]'
                                : job.status === 'cancelled'
                                  ? 'text-[#A1A1AA]'
                                  : 'text-[#D7F85B]'
                          }`}
                        >
                          {t.jobStatuses[job.status]}
                          {typeof job.progressPercent === 'number' ? ` (${job.progressPercent}%)` : ''}
                        </span>
                        {isRunning && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void onCancelJob(job.id);
                            }}
                            className="px-2 py-1 rounded border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 flex items-center gap-1 text-[11px]"
                          >
                            <Square className="w-3 h-3" />
                            {t.training.cancelJob}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Worker Logs Panel */}
          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[#F4F4F5] flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#A1A1AA]" />
                {t.training.liveLogs}
                {selectedJob && (
                  <span className="font-mono text-[#A1A1AA]">· {selectedJob.id}</span>
                )}
              </div>
            </div>
            <pre className="bg-[#09090B] border border-[#29292E] rounded p-3.5 font-mono text-[11px] text-[#A1A1AA] max-h-64 overflow-y-auto whitespace-pre-wrap leading-relaxed">
              {selectedJob && selectedJob.logs.length > 0
                ? selectedJob.logs.join('\n')
                : '# Waiting for real Local Training Worker execution logs (no simulated output).'}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
};
