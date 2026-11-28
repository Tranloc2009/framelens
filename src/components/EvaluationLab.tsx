import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Flag,
  FlaskConical,
  Play,
} from 'lucide-react';
import type {
  AnnotationDocument,
  BenchmarkRun,
  FailureCase,
  VideoRecord,
  WorkerConnectionState,
} from '../types/lab';
import type { Translations } from '../i18n/translations';
import {
  computeThresholdSweep,
  detectDatasetLeakage,
  evaluateBenchmarkAgainstGroundTruth,
  evaluateSegmentConfusion,
  type ErrorEvidenceItem,
} from '../lib/evaluation';
import { formatBytes, formatShortTime, formatTimecode } from '../lib/annotationUtils';
import { downloadJson, exportEvaluationCsv } from '../lib/exportImport';

interface EvaluationLabProps {
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  benchmarks: BenchmarkRun[];
  workerState: WorkerConnectionState;
  defaultToleranceMs: number;
  t: Translations;
  onImportBenchmarkFile: (file: File) => Promise<void>;
  onRunReaBaseline: (toleranceMs: number, split: string) => Promise<void>;
  onJumpToVideoTime: (videoId: string, timeSec: number) => void;
  onLogFailureFromError: (item: ErrorEvidenceItem, runId: string) => Promise<void>;
}

export const EvaluationLab: React.FC<EvaluationLabProps> = ({
  videos,
  annotations,
  benchmarks,
  workerState,
  defaultToleranceMs,
  t,
  onImportBenchmarkFile,
  onRunReaBaseline,
  onJumpToVideoTime,
  onLogFailureFromError,
}) => {
  const [toleranceMs, setToleranceMs] = useState(defaultToleranceMs);
  const [baselineId, setBaselineId] = useState<string>(
    () => benchmarks.find((b) => b.engineKind === 'baseline_rea')?.id ?? benchmarks[0]?.id ?? '',
  );
  const [candidateId, setCandidateId] = useState<string>(
    () => benchmarks.find((b) => b.engineKind !== 'baseline_rea')?.id ?? '',
  );
  const [runningBaseline, setRunningBaseline] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loggedErrorIds, setLoggedErrorIds] = useState<Set<string>>(new Set());
  const [errorSource, setErrorSource] = useState<'baseline' | 'candidate'>('baseline');

  const activeBaseline = useMemo(
    () =>
      benchmarks.find((b) => b.id === baselineId) ??
      benchmarks.find((b) => b.engineKind === 'baseline_rea') ??
      benchmarks[0] ??
      null,
    [benchmarks, baselineId],
  );

  const activeCandidate = useMemo(
    () =>
      benchmarks.find((b) => b.id === candidateId) ??
      benchmarks.find((b) => b.id !== activeBaseline?.id) ??
      null,
    [benchmarks, candidateId, activeBaseline],
  );

  const baselineEval = useMemo(
    () =>
      activeBaseline
        ? evaluateBenchmarkAgainstGroundTruth(videos, annotations, activeBaseline, toleranceMs)
        : null,
    [videos, annotations, activeBaseline, toleranceMs],
  );

  const candidateEval = useMemo(
    () =>
      activeCandidate
        ? evaluateBenchmarkAgainstGroundTruth(videos, annotations, activeCandidate, toleranceMs)
        : null,
    [videos, annotations, activeCandidate, toleranceMs],
  );

  const confusionRun = activeCandidate ?? activeBaseline;
  const confusionMatrix = useMemo(
    () =>
      confusionRun ? evaluateSegmentConfusion(videos, annotations, confusionRun) : null,
    [videos, annotations, confusionRun],
  );

  const leakageIssues = useMemo(() => detectDatasetLeakage(videos), [videos]);

  // Threshold sweep on validation split if candidate has confidence scores
  const thresholdSweep = useMemo(() => {
    const targetRun = activeCandidate ?? activeBaseline;
    if (!targetRun) return [];
    const hasConfidence = Object.values(targetRun.predictions).some((p) =>
      p.events.some((e) => typeof e.confidence === 'number'),
    );
    if (!hasConfidence) return [];

    const gtMap: Record<string, number[]> = {};
    const predMap: Record<string, typeof targetRun.predictions[string]['events']> = {};
    for (const v of videos) {
      if (v.split === 'test') continue; // Never tune threshold on final test split!
      const predSet = targetRun.predictions[v.id];
      if (!predSet) continue;
      gtMap[v.id] = (annotations[v.id]?.markers ?? [])
        .filter(
          (m) =>
            (m.provenance === 'human_verified' || m.provenance === 'human_draft') &&
            ['hard_cut', 'fade', 'dissolve', 'transition'].includes(m.type),
        )
        .map((m) => m.timeSec);
      predMap[v.id] = predSet.events;
    }
    if (Object.keys(gtMap).length === 0) return [];
    return computeThresholdSweep(gtMap, predMap, toleranceMs);
  }, [activeCandidate, activeBaseline, videos, annotations, toleranceMs]);

  const primaryEval = candidateEval ?? baselineEval;
  const primaryRun = activeCandidate ?? activeBaseline;
  const inspectedEval =
    errorSource === 'candidate' && candidateEval ? candidateEval : baselineEval ?? candidateEval;
  const inspectedRun =
    errorSource === 'candidate' && activeCandidate ? activeCandidate : activeBaseline ?? activeCandidate;

  const handleRunBaseline = async () => {
    setErrorMsg(null);
    if (!workerState.connected) {
      setErrorMsg(t.training.workerRequiredError);
      return;
    }
    setRunningBaseline(true);
    try {
      await onRunReaBaseline(toleranceMs, 'val');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Baseline run failed.');
    } finally {
      setRunningBaseline(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.evaluation.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.evaluation.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRunBaseline()}
            disabled={runningBaseline}
            className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {runningBaseline ? 'Running rea-video...' : t.evaluation.runBaselineWorker}
          </button>

          <label className="cursor-pointer px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5 whitespace-nowrap">
            <FileUp className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.evaluation.importPredictionJson}
            <input
              type="file"
              accept=".json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setErrorMsg(null);
                  void onImportBenchmarkFile(file).catch((err) =>
                    setErrorMsg(err instanceof Error ? err.message : 'Failed to parse JSON.'),
                  );
                }
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            disabled={!primaryRun || !primaryEval}
            onClick={() => {
              if (!primaryRun || !primaryEval) return;
              downloadJson(
                {
                  generatedAt: new Date().toISOString(),
                  toleranceMs,
                  baseline: activeBaseline ? { run: activeBaseline, metrics: baselineEval } : null,
                  candidate: activeCandidate ? { run: activeCandidate, metrics: candidateEval } : null,
                },
                `benchmark_report_${Date.now()}.json`,
              );
            }}
            className="px-3 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.evaluation.exportReportJson}
          </button>

          <button
            type="button"
            disabled={!primaryRun || !primaryEval}
            onClick={() => {
              if (!primaryRun || !primaryEval) return;
              exportEvaluationCsv(primaryRun.name, toleranceMs, videos, primaryEval);
            }}
            className="px-3 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.evaluation.exportReportCsv}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-md px-4 py-2.5"
        >
          {errorMsg}
        </div>
      )}

      {/* Leakage Audit Ribbon */}
      <div
        className={`rounded-md border px-4 py-2.5 text-xs flex items-center justify-between gap-4 ${
          leakageIssues.length > 0
            ? 'bg-[#EF4444]/10 border-[#EF4444]/30 text-[#EF4444]'
            : 'bg-[#151518] border-[#29292E] text-[#A1A1AA]'
        }`}
      >
        <div className="flex items-center gap-2">
          {leakageIssues.length > 0 ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />
          )}
          <span className="font-medium text-[#F4F4F5]">{t.evaluation.leakageAuditTitle}:</span>
          <span>
            {leakageIssues.length > 0
              ? `${leakageIssues.length} leakage violation(s) detected across splits.`
              : t.evaluation.leakageClean}
          </span>
        </div>
      </div>

      {benchmarks.length === 0 ? (
        <div className="bg-[#151518] border border-[#29292E] rounded-lg p-12 text-center space-y-3">
          <FlaskConical className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <h2 className="text-base font-semibold text-[#F4F4F5]">{t.evaluation.emptyTitle}</h2>
          <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto leading-relaxed">
            {t.evaluation.emptyBody}
          </p>
        </div>
      ) : (
        <>
          {/* Evaluation Controls */}
          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-4 flex flex-wrap items-end gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-[#A1A1AA] block">{t.evaluation.baselineSelect}</span>
              <select
                value={activeBaseline?.id ?? ''}
                onChange={(e) => setBaselineId(e.target.value)}
                className="px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5] min-w-[220px]"
              >
                {benchmarks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.engineVersion})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#A1A1AA] block">{t.evaluation.candidateSelect}</span>
              <select
                value={activeCandidate?.id ?? ''}
                onChange={(e) => setCandidateId(e.target.value)}
                className="px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5] min-w-[220px]"
              >
                <option value="">— None —</option>
                {benchmarks
                  .filter((b) => b.id !== activeBaseline?.id)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.engineVersion})
                    </option>
                  ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#A1A1AA] block">
                {t.evaluation.toleranceLabel}:{' '}
                <strong className="font-mono text-[#D7F85B]">±{toleranceMs} ms</strong>
              </span>
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={toleranceMs}
                onChange={(e) => setToleranceMs(Number(e.target.value))}
                className="w-48 accent-[#D7F85B]"
              />
            </label>
          </div>

          {/* Side-by-Side Comparison Metrics Table */}
          <section className="bg-[#151518] border border-[#29292E] rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#29292E] bg-[#101012]/60 font-mono text-[11px] text-[#A1A1AA]">
                  <th className="py-3 px-4 font-medium">Metric</th>
                  <th className="py-3 px-4 font-medium">
                    {activeBaseline ? `${activeBaseline.name} (${activeBaseline.engineVersion})` : 'Baseline'}
                  </th>
                  {activeCandidate && (
                    <th className="py-3 px-4 font-medium">
                      {activeCandidate.name} ({activeCandidate.engineVersion})
                    </th>
                  )}
                  {activeCandidate && <th className="py-3 px-4 font-medium">Delta (New vs Base)</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#29292E] font-mono tabular-nums">
                {[
                  {
                    label: t.evaluation.precision,
                    b: baselineEval ? `${(baselineEval.precision * 100).toFixed(2)}%` : '—',
                    c: candidateEval ? `${(candidateEval.precision * 100).toFixed(2)}%` : '—',
                    delta:
                      baselineEval && candidateEval
                        ? (candidateEval.precision - baselineEval.precision) * 100
                        : null,
                    unit: '%',
                    higherBetter: true,
                  },
                  {
                    label: t.evaluation.recall,
                    b: baselineEval ? `${(baselineEval.recall * 100).toFixed(2)}%` : '—',
                    c: candidateEval ? `${(candidateEval.recall * 100).toFixed(2)}%` : '—',
                    delta:
                      baselineEval && candidateEval
                        ? (candidateEval.recall - baselineEval.recall) * 100
                        : null,
                    unit: '%',
                    higherBetter: true,
                  },
                  {
                    label: t.evaluation.f1Score,
                    b: baselineEval ? `${(baselineEval.f1 * 100).toFixed(2)}%` : '—',
                    c: candidateEval ? `${(candidateEval.f1 * 100).toFixed(2)}%` : '—',
                    delta:
                      baselineEval && candidateEval
                        ? (candidateEval.f1 - baselineEval.f1) * 100
                        : null,
                    unit: '%',
                    higherBetter: true,
                  },
                  {
                    label: `${t.evaluation.falsePositives} / ${t.evaluation.falseNegatives}`,
                    b: baselineEval
                      ? `${baselineEval.falsePositives} FP / ${baselineEval.falseNegatives} FN`
                      : '—',
                    c: candidateEval
                      ? `${candidateEval.falsePositives} FP / ${candidateEval.falseNegatives} FN`
                      : '—',
                    delta: null,
                    unit: '',
                    higherBetter: false,
                  },
                  {
                    label: t.evaluation.timestampError,
                    b:
                      baselineEval?.meanAbsErrorMs !== null && baselineEval
                        ? `${baselineEval.meanAbsErrorMs.toFixed(1)}ms / ${baselineEval.p95AbsErrorMs?.toFixed(1) ?? '—'}ms`
                        : '—',
                    c:
                      candidateEval?.meanAbsErrorMs !== null && candidateEval
                        ? `${candidateEval.meanAbsErrorMs.toFixed(1)}ms / ${candidateEval.p95AbsErrorMs?.toFixed(1) ?? '—'}ms`
                        : '—',
                    delta:
                      baselineEval?.meanAbsErrorMs != null && candidateEval?.meanAbsErrorMs != null
                        ? candidateEval.meanAbsErrorMs - baselineEval.meanAbsErrorMs
                        : null,
                    unit: 'ms',
                    higherBetter: false,
                  },
                  {
                    label: t.evaluation.inferenceTime,
                    b:
                      baselineEval?.avgInferenceTimeMs != null
                        ? `${baselineEval.avgInferenceTimeMs.toFixed(1)} ms/vid`
                        : '—',
                    c:
                      candidateEval?.avgInferenceTimeMs != null
                        ? `${candidateEval.avgInferenceTimeMs.toFixed(1)} ms/vid`
                        : '—',
                    delta: null,
                    unit: '',
                    higherBetter: false,
                  },
                  {
                    label: t.evaluation.ramUsage,
                    b: baselineEval?.peakRamMb != null ? `${baselineEval.peakRamMb.toFixed(0)} MB` : '—',
                    c: candidateEval?.peakRamMb != null ? `${candidateEval.peakRamMb.toFixed(0)} MB` : '—',
                    delta: null,
                    unit: '',
                    higherBetter: false,
                  },
                  {
                    label: t.evaluation.modelSize,
                    b: activeBaseline?.modelSizeBytes ? formatBytes(activeBaseline.modelSizeBytes) : '—',
                    c: activeCandidate?.modelSizeBytes ? formatBytes(activeCandidate.modelSizeBytes) : '—',
                    delta: null,
                    unit: '',
                    higherBetter: false,
                  },
                ].map((row) => {
                  const good =
                    row.delta !== null &&
                    (row.higherBetter ? row.delta > 0 : row.delta < 0);
                  const bad =
                    row.delta !== null &&
                    (row.higherBetter ? row.delta < 0 : row.delta > 0);
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 px-4 font-sans text-[#A1A1AA]">{row.label}</td>
                      <td className="py-2.5 px-4 text-[#F4F4F5]">{row.b}</td>
                      {activeCandidate && (
                        <td className="py-2.5 px-4 text-[#F4F4F5] font-semibold">{row.c}</td>
                      )}
                      {activeCandidate && (
                        <td
                          className={`py-2.5 px-4 ${
                            good
                              ? 'text-[#34D399]'
                              : bad
                                ? 'text-[#EF4444]'
                                : 'text-[#A1A1AA]'
                          }`}
                        >
                          {row.delta !== null
                            ? `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(2)}${row.unit}`
                            : '—'}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Simultaneous Ground Truth vs Baseline vs Candidate Timeline Comparison */}
          <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Ground Truth vs Baseline vs Candidate Alignment
              </h2>
              <div className="flex items-center gap-4 text-[11px] font-mono">
                <span className="text-[#34D399]">■ {t.evaluation.groundTruth}</span>
                <span className="text-[#FBBF24]">■ {t.evaluation.baselinePred}</span>
                {activeCandidate && (
                  <span className="text-[#38BDF8]">■ {t.evaluation.candidatePred}</span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              {videos
                .filter(
                  (v) =>
                    (activeBaseline && activeBaseline.predictions[v.id]) ||
                    (activeCandidate && activeCandidate.predictions[v.id]),
                )
                .map((v) => {
                  const dur = Math.max(0.5, v.durationSec);
                  const gtCuts = (annotations[v.id]?.markers ?? []).filter(
                    (m) =>
                      (m.provenance === 'human_verified' || m.provenance === 'human_draft') &&
                      ['hard_cut', 'fade', 'dissolve', 'transition'].includes(m.type),
                  );
                  const baseEv = activeBaseline?.predictions[v.id]?.events ?? [];
                  const candEv = activeCandidate?.predictions[v.id]?.events ?? [];
                  return (
                    <div
                      key={v.id}
                      className="bg-[#09090B] border border-[#29292E] rounded p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F4F4F5]">
                          {v.title}{' '}
                          <span className="font-mono text-[11px] text-[#A1A1AA]">
                            ({v.id} · {v.split} · {formatShortTime(dur)})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onJumpToVideoTime(v.id, 0)}
                          className="text-[11px] text-[#D7F85B] hover:underline flex items-center gap-1"
                        >
                          {t.common.openInStudio}
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {/* GT Strip */}
                        <div className="relative h-3 bg-[#151518] rounded-xs">
                          {gtCuts.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onJumpToVideoTime(v.id, m.timeSec)}
                              style={{ left: `${(m.timeSec / dur) * 100}%` }}
                              title={`GT: ${m.type} @ ${formatTimecode(m.timeSec, v.fps)}`}
                              className="absolute top-0 bottom-0 w-1 -ml-0.5 bg-[#34D399]"
                            />
                          ))}
                        </div>
                        {/* Baseline Strip */}
                        <div className="relative h-3 bg-[#151518] rounded-xs">
                          {baseEv.map((ev, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => onJumpToVideoTime(v.id, ev.timeSec)}
                              style={{ left: `${(ev.timeSec / dur) * 100}%` }}
                              title={`Baseline: ${ev.type} @ ${formatTimecode(ev.timeSec, v.fps)}`}
                              className="absolute top-0 bottom-0 w-1 -ml-0.5 bg-[#FBBF24]"
                            />
                          ))}
                        </div>
                        {/* Candidate Strip */}
                        {activeCandidate && (
                          <div className="relative h-3 bg-[#151518] rounded-xs">
                            {candEv.map((ev, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => onJumpToVideoTime(v.id, ev.timeSec)}
                                style={{ left: `${(ev.timeSec / dur) * 100}%` }}
                                title={`Model: ${ev.type} @ ${formatTimecode(ev.timeSec, v.fps)}`}
                                className="absolute top-0 bottom-0 w-1 -ml-0.5 bg-[#38BDF8]"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Threshold Sweep (Validation Only) & Confusion Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {thresholdSweep.length > 0 && (
              <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#F4F4F5]">
                  Threshold Tuning Curve (Non-Test Splits)
                </h2>
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[#29292E] text-[#A1A1AA]">
                      <th className="py-1.5">Threshold</th>
                      <th className="py-1.5">Precision</th>
                      <th className="py-1.5">Recall</th>
                      <th className="py-1.5">F1</th>
                      <th className="py-1.5">TP/FP/FN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#29292E]">
                    {thresholdSweep.map((pt) => (
                      <tr key={pt.threshold}>
                        <td className="py-1.5 text-[#F4F4F5]">{pt.threshold.toFixed(1)}</td>
                        <td className="py-1.5 text-[#A1A1AA]">{(pt.precision * 100).toFixed(1)}%</td>
                        <td className="py-1.5 text-[#A1A1AA]">{(pt.recall * 100).toFixed(1)}%</td>
                        <td className="py-1.5 text-[#D7F85B] font-semibold">
                          {(pt.f1 * 100).toFixed(1)}%
                        </td>
                        <td className="py-1.5 text-[#A1A1AA]">
                          {pt.tp}/{pt.fp}/{pt.fn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {confusionMatrix && confusionMatrix.total > 0 && (
              <section className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    {t.evaluation.confusionMatrix}
                  </h2>
                  <span className="font-mono text-xs text-[#34D399]">
                    Acc: {(confusionMatrix.accuracy * 100).toFixed(1)}% (n={confusionMatrix.total})
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full font-mono text-[11px] tabular-nums border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1.5 text-left text-[#A1A1AA]">GT \ Pred</th>
                        {confusionMatrix.labels.map((l) => (
                          <th key={l} className="p-1.5 text-center text-[#A1A1AA]">
                            {l}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {confusionMatrix.labels.map((rowLabel, rIdx) => (
                        <tr key={rowLabel} className="border-t border-[#29292E]">
                          <td className="p-1.5 text-[#F4F4F5]">{rowLabel}</td>
                          {confusionMatrix.matrix[rIdx].map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className={`p-1.5 text-center ${
                                rIdx === cIdx && val > 0
                                  ? 'bg-[#34D399]/15 text-[#34D399] font-semibold'
                                  : val > 0
                                    ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                    : 'text-[#A1A1AA]/40'
                              }`}
                            >
                              {val}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>

          {/* FP / FN Error Explorer with Direct Video Jump */}
          {inspectedEval && inspectedRun && (
            <section className="bg-[#151518] border border-[#29292E] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#29292E] flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-[#F4F4F5]">
                  {t.evaluation.errorExplorer} ·{' '}
                  <span className="font-mono text-xs text-[#A1A1AA]">
                    {inspectedRun.name} ({inspectedEval.errors.length})
                  </span>
                </h2>
                {activeBaseline && activeCandidate && (
                  <div className="inline-flex rounded-md bg-[#09090B] border border-[#29292E] p-0.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setErrorSource('baseline')}
                      className={`px-2.5 py-1 rounded transition-colors ${
                        errorSource === 'baseline'
                          ? 'bg-[#D7F85B] text-[#09090B] font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      Baseline ({baselineEval?.errors.length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setErrorSource('candidate')}
                      className={`px-2.5 py-1 rounded transition-colors ${
                        errorSource === 'candidate'
                          ? 'bg-[#D7F85B] text-[#09090B] font-semibold'
                          : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      Candidate ({candidateEval?.errors.length ?? 0})
                    </button>
                  </div>
                )}
              </div>

              {inspectedEval.errors.length === 0 ? (
                <div className="p-6 text-xs text-[#34D399]">
                  0 False Positives and 0 False Negatives at ±{toleranceMs}ms tolerance.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#29292E] bg-[#101012]/60 font-mono text-[11px] text-[#A1A1AA]">
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-3">Video</th>
                        <th className="py-2.5 px-3">Timecode</th>
                        <th className="py-2.5 px-3">Nearest Match Δ</th>
                        <th className="py-2.5 px-3">Confidence</th>
                        <th className="py-2.5 px-4 text-right">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#29292E]">
                      {inspectedEval.errors.map((err) => {
                        const alreadyLogged = loggedErrorIds.has(err.id);
                        return (
                          <tr key={err.id} className="hover:bg-[#1B1B20]">
                            <td className="py-2.5 px-4 font-mono text-[11px]">
                              <span
                                className={
                                  err.kind === 'false_positive'
                                    ? 'text-[#FBBF24]'
                                    : 'text-[#EF4444]'
                                }
                              >
                                {err.kind === 'false_positive' ? 'FALSE POSITIVE' : 'FALSE NEGATIVE'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[#F4F4F5]">{err.videoTitle}</td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[#D7F85B]">
                              {formatShortTime(err.timeSec)}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[#A1A1AA]">
                              {err.deltaMs !== null ? `${err.deltaMs > 0 ? '+' : ''}${err.deltaMs.toFixed(0)} ms` : 'No nearby event'}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[#A1A1AA]">
                              {typeof err.confidence === 'number'
                                ? err.confidence.toFixed(2)
                                : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => onJumpToVideoTime(err.videoId, err.timeSec)}
                                className="px-2.5 py-1 rounded bg-[#D7F85B] text-[#09090B] font-semibold text-[11px] hover:bg-[#c8eb4c]"
                              >
                                {t.common.openInStudio}
                              </button>
                              <button
                                type="button"
                                disabled={alreadyLogged}
                                onClick={() => {
                                  void onLogFailureFromError(err, inspectedRun.id).then(() =>
                                    setLoggedErrorIds((prev) => new Set(prev).add(err.id)),
                                  );
                                }}
                                className="px-2.5 py-1 rounded border border-[#29292E] text-[11px] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-45 inline-flex items-center gap-1"
                              >
                                <Flag className="w-3 h-3" />
                                {alreadyLogged ? 'Logged' : t.evaluation.logAsFailure}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
