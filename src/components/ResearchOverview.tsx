import React from 'react';
import {
  ArrowRight,
  Cpu,
  Download,
  FileUp,
  FolderPlus,
  HardDrive,
  ServerOff,
  Sliders,
} from 'lucide-react';
import type {
  AnnotationDocument,
  BenchmarkRun,
  FailureCase,
  ModelRegistryEntry,
  NavSection,
  TrainingJob,
  VideoRecord,
  WorkerConnectionState,
} from '../types/lab';
import type { Translations } from '../i18n/translations';
import { evaluateBenchmarkAgainstGroundTruth } from '../lib/evaluation';
import { exportLocalWorkerZip } from '../lib/exportImport';

interface ResearchOverviewProps {
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  benchmarks: BenchmarkRun[];
  failures: FailureCase[];
  models: ModelRegistryEntry[];
  trainingJobs: TrainingJob[];
  workerState: WorkerConnectionState;
  defaultToleranceMs: number;
  t: Translations;
  onNavigate: (section: NavSection) => void;
  onTriggerVideoImport: () => void;
  onTriggerBundleImport: () => void;
}

export const ResearchOverview: React.FC<ResearchOverviewProps> = ({
  videos,
  annotations,
  benchmarks,
  failures,
  models,
  trainingJobs,
  workerState,
  defaultToleranceMs,
  t,
  onNavigate,
  onTriggerVideoImport,
  onTriggerBundleImport,
}) => {
  const totalVideos = videos.length;
  const labeledVideos = videos.filter(
    (v) => v.annotationStatus === 'labeled' || v.annotationStatus === 'verified',
  ).length;
  const verifiedVideos = videos.filter((v) => v.annotationStatus === 'verified').length;

  const latestBenchmark = benchmarks[0];
  const latestBenchmarkEval = latestBenchmark
    ? evaluateBenchmarkAgainstGroundTruth(
        videos,
        annotations,
        latestBenchmark,
        latestBenchmark.toleranceMs || defaultToleranceMs,
      )
    : null;

  const baselineEngineVersion = workerState.reaVideoEngine?.available
    ? `rea-video (${workerState.reaVideoEngine.version ?? 'local'})`
    : benchmarks.find((b) => b.engineKind === 'baseline_rea')?.engineVersion
      ? `rea-video (${benchmarks.find((b) => b.engineKind === 'baseline_rea')!.engineVersion})`
      : 'rea-video · NOT CONNECTED';

  // Aggregate real failure frequencies
  const failureCounts = failures.reduce<Record<string, number>>((acc, f) => {
    acc[f.category] = (acc[f.category] ?? 0) + 1;
    return acc;
  }, {});
  const topFailures = Object.entries(failureCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const activeJobsCount = trainingJobs.filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'preparing_dataset' ||
      j.status === 'training' ||
      j.status === 'validating' ||
      j.status === 'evaluating',
  ).length;

  const p0Complete = totalVideos > 0 && labeledVideos > 0 && benchmarks.length > 0;
  const p1Complete = models.some((m) => m.task === 'cutnet' && m.verified);

  return (
    <div className="max-w-[1280px] mx-auto px-8 py-7 space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.overview.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.overview.subtitle}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTriggerBundleImport}
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.overview.importDatasetFile}
          </button>
          <button
            type="button"
            onClick={onTriggerVideoImport}
            className="px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            {t.overview.importFirstVideo}
          </button>
        </div>
      </div>

      {/* Offline Worker Notice */}
      {!workerState.connected && (
        <div className="bg-[#151518] border border-[#29292E] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <ServerOff className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#FBBF24]">
                {t.worker.disconnectedBannerTitle}
              </div>
              <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed max-w-3xl">
                {t.worker.disconnectedBannerBody}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void exportLocalWorkerZip()}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#101012] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#D7F85B]" />
              {t.worker.downloadBundle}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
            >
              {t.overview.openWorkerSetup} →
            </button>
          </div>
        </div>
      )}

      {/* Primary KPI Grid — 100% Real IndexedDB Counts */}
      <section aria-label="Research Metrics" className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: t.overview.totalVideos, value: String(totalVideos), sub: 'IndexedDB' },
          {
            label: t.overview.labeledVideos,
            value: String(labeledVideos),
            sub: totalVideos > 0 ? `${Math.round((labeledVideos / totalVideos) * 100)}%` : '0%',
          },
          {
            label: t.overview.verifiedVideos,
            value: String(verifiedVideos),
            sub: 'Ground truth',
            accent: verifiedVideos > 0 ? 'text-[#34D399]' : undefined,
          },
          { label: t.overview.registeredModels, value: String(models.length), sub: 'Registry' },
          {
            label: t.overview.trainingJobs,
            value: String(trainingJobs.length),
            sub: activeJobsCount > 0 ? `${activeJobsCount} running` : '0 active',
          },
          {
            label: t.overview.commonFailures,
            value: String(failures.length),
            sub: `${failures.filter((f) => f.queuedForNextDataset).length} queued`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-[#151518] border border-[#29292E] rounded-lg px-4 py-3.5 flex flex-col justify-between"
          >
            <div className="text-xs text-[#A1A1AA] truncate">{item.label}</div>
            <div
              className={`mt-2 text-2xl font-mono font-semibold tabular-nums ${
                item.accent ?? 'text-[#F4F4F5]'
              }`}
            >
              {item.value}
            </div>
            <div className="mt-1 text-[11px] font-mono text-[#A1A1AA] truncate">{item.sub}</div>
          </div>
        ))}
      </section>

      {/* Empty State Onboarding when Dataset has 0 videos */}
      {totalVideos === 0 ? (
        <section className="bg-[#151518] border border-[#29292E] rounded-lg p-8">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-[#F4F4F5]">{t.overview.emptyTitle}</h2>
            <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{t.overview.emptyBody}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onTriggerVideoImport}
                className="px-4 py-2.5 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] transition-colors flex items-center gap-2"
              >
                <FolderPlus className="w-4 h-4" />
                {t.overview.importFirstVideo}
              </button>
              <button
                type="button"
                onClick={onTriggerBundleImport}
                className="px-4 py-2.5 rounded-md text-xs font-medium bg-[#101012] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] transition-colors flex items-center gap-2"
              >
                <FileUp className="w-4 h-4 text-[#A1A1AA]" />
                {t.overview.importDatasetFile}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="px-4 py-2.5 rounded-md text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors flex items-center gap-1.5"
              >
                <Sliders className="w-4 h-4" />
                {t.overview.openWorkerSetup}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* Two-Column Research Status Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Latest Benchmark & Baseline Engine */}
        <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.overview.latestBenchmark}</h2>
            <button
              type="button"
              onClick={() => onNavigate('evaluation')}
              className="text-xs text-[#A1A1AA] hover:text-[#D7F85B] transition-colors flex items-center gap-1"
            >
              {t.nav.evaluation}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-xs text-[#A1A1AA] flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[#29292E] pb-3">
            <span>{t.overview.currentEngine}:</span>
            <span className="font-mono text-[#F4F4F5]">{baselineEngineVersion}</span>
          </div>

          {latestBenchmark && latestBenchmarkEval ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#F4F4F5]">{latestBenchmark.name}</span>
                <span className="font-mono text-[#A1A1AA]">
                  ±{latestBenchmark.toleranceMs}ms · {latestBenchmark.splitEvaluated}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-3 pt-1">
                <div>
                  <div className="text-[11px] text-[#A1A1AA]">Precision</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-[#F4F4F5]">
                    {(latestBenchmarkEval.precision * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#A1A1AA]">Recall</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-[#F4F4F5]">
                    {(latestBenchmarkEval.recall * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#A1A1AA]">F1 Score</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-[#D7F85B]">
                    {(latestBenchmarkEval.f1 * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#A1A1AA]">Mean Err</div>
                  <div className="text-lg font-mono font-semibold tabular-nums text-[#F4F4F5]">
                    {latestBenchmarkEval.meanAbsErrorMs !== null
                      ? `${latestBenchmarkEval.meanAbsErrorMs.toFixed(0)}ms`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#A1A1AA] py-3">
              {t.evaluation.emptyBody}
            </p>
          )}
        </section>

        {/* Local Worker Hardware Telemetry */}
        <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.overview.hardwareTelemetry}</h2>
            <span className="font-mono text-[11px] text-[#A1A1AA]">
              Target: i5-12400F · RTX 3050 6GB · 16GB
            </span>
          </div>

          {workerState.connected && workerState.hardware ? (
            <div className="grid grid-cols-3 gap-4 pt-1">
              <div>
                <div className="text-[11px] text-[#A1A1AA] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" /> CPU
                </div>
                <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-[#F4F4F5]">
                  {workerState.hardware.cpuPercent ?? 0}%
                </div>
                <div className="text-[11px] text-[#A1A1AA] truncate">
                  {workerState.hardware.cpuModel || 'Local CPU'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#A1A1AA] flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5" /> RAM
                </div>
                <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-[#F4F4F5]">
                  {workerState.hardware.ramUsedGb ?? 0} / {workerState.hardware.ramTotalGb ?? 0} GB
                </div>
                <div className="text-[11px] text-[#A1A1AA]">
                  FFmpeg: {workerState.hardware.ffmpegAvailable ? 'Ready' : 'Missing'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#A1A1AA]">GPU / CUDA</div>
                <div className="mt-1.5 text-sm font-mono font-semibold text-[#F4F4F5] truncate">
                  {workerState.hardware.gpuName || 'CPU Only'}
                </div>
                <div className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                  {workerState.hardware.gpuVramTotalMb
                    ? `${workerState.hardware.gpuVramUsedMb ?? 0} / ${workerState.hardware.gpuVramTotalMb} MB`
                    : 'No CUDA telemetry'}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-3 space-y-2">
              <p className="text-xs text-[#A1A1AA]">{t.overview.hardwareUnavailable}</p>
              <div className="text-[11px] font-mono text-[#A1A1AA]">
                CPU: — · GPU: — · RAM: — · Status: {t.worker.offlineLabel}
              </div>
            </div>
          )}
        </section>

        {/* Top Recurring Failures */}
        <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.overview.commonFailures}</h2>
            <button
              type="button"
              onClick={() => onNavigate('failures')}
              className="text-xs text-[#A1A1AA] hover:text-[#D7F85B] transition-colors flex items-center gap-1"
            >
              {t.nav.failures}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {topFailures.length > 0 ? (
            <div className="divide-y divide-[#29292E]">
              {topFailures.map(([cat, count]) => (
                <div key={cat} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-[#F4F4F5]">
                    {t.failureCategories[cat as keyof typeof t.failureCategories] ?? cat}
                  </span>
                  <span className="font-mono tabular-nums text-[#FBBF24]">{count}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#A1A1AA] py-2">{t.failures.emptyBody}</p>
          )}
        </section>

        {/* Scientific Execution Roadmap */}
        <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.overview.roadmapTitle}</h2>
          <div className="divide-y divide-[#29292E] text-xs">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#F4F4F5]">
                  P0 · Dataset, Annotation Studio, Local Worker & rea-video Baseline
                </div>
                <div className="text-[#A1A1AA] mt-0.5">
                  Core workflow foundation — import real videos, label cuts, benchmark baseline.
                </div>
              </div>
              <span
                className={`font-mono text-[11px] shrink-0 ${
                  p0Complete ? 'text-[#34D399]' : 'text-[#D7F85B]'
                }`}
              >
                {p0Complete ? 'ACTIVE · DATA READY' : 'IN PROGRESS'}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#F4F4F5]">
                  P1 · Model 01 FrameLens CutNet, Evaluation Lab & Registry
                </div>
                <div className="text-[#A1A1AA] mt-0.5">
                  OpenCV features, Scikit-learn ML, ONNX parity verification, rollback registry.
                </div>
              </div>
              <span
                className={`font-mono text-[11px] shrink-0 ${
                  p1Complete ? 'text-[#34D399]' : 'text-[#A1A1AA]'
                }`}
              >
                {p1Complete ? 'VERIFIED' : 'AWAITING WORKER RUN'}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <div>
                <div className="font-medium text-[#F4F4F5]">
                  P2 · MotionNet, HookNet & SceneNet Research Tracks
                </div>
                <div className="text-[#A1A1AA] mt-0.5">
                  Locked behind verified labeled-segment gates; no viral/retention hallucination.
                </div>
              </div>
              <span className="font-mono text-[11px] text-[#FBBF24] shrink-0">
                {t.common.notVerified}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
