import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnnotationDocument,
  BenchmarkRun,
  FailureCase,
  LabSettings,
  Language,
  ModelLifecycleStatus,
  ModelRegistryEntry,
  NavSection,
  TrainingConfig,
  TrainingJob,
  VideoRecord,
  WorkerConnectionState,
} from './types/lab';
import { TRANSLATIONS } from './i18n/translations';
import { DEFAULT_SETTINGS, labDb } from './lib/db';
import { buildVideoRecordFromFile, extractVideoMetadataFromFile } from './lib/videoUtils';
import {
  cancelWorkerTrainingJob,
  checkWorkerHealth,
  fetchWorkerJobs,
  runWorkerReaBaseline,
  startWorkerTrainingJob,
} from './lib/workerClient';
import { exportWorkspaceZip, parseImportedFile } from './lib/exportImport';
import type { ErrorEvidenceItem } from './lib/evaluation';
import { Sidebar } from './components/Sidebar';
import { ResearchOverview } from './components/ResearchOverview';
import { DatasetManager } from './components/DatasetManager';
import { AnnotationStudio } from './components/AnnotationStudio';
import { TrainingCenter } from './components/TrainingCenter';
import { EvaluationLab } from './components/EvaluationLab';
import { FailureAnalysis } from './components/FailureAnalysis';
import { ModelRegistry } from './components/ModelRegistry';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [annotations, setAnnotations] = useState<Record<string, AnnotationDocument>>({});
  const [benchmarks, setBenchmarks] = useState<BenchmarkRun[]>([]);
  const [failures, setFailures] = useState<FailureCase[]>([]);
  const [models, setModels] = useState<ModelRegistryEntry[]>([]);
  const [trainingJobs, setTrainingJobs] = useState<TrainingJob[]>([]);
  const [settings, setSettings] = useState<LabSettings>(DEFAULT_SETTINGS);

  // Worker token lives strictly in React memory (never persisted to localStorage/IndexedDB)
  const [workerToken, setWorkerToken] = useState('');
  const [workerState, setWorkerState] = useState<WorkerConnectionState>({
    connected: false,
    checking: false,
    baseUrl: DEFAULT_SETTINGS.workerUrl,
  });

  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [annotationSeekSec, setAnnotationSeekSec] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const hiddenVideoInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenBundleInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Load workspace from IndexedDB on boot
  useEffect(() => {
    let active = true;
    labDb
      .loadWorkspace()
      .then((ws) => {
        if (!active) return;
        setVideos(ws.videos);
        setAnnotations(ws.annotations);
        setBenchmarks(ws.benchmarks);
        setFailures(ws.failures);
        setModels(ws.models);
        setTrainingJobs(ws.trainingJobs);
        setSettings(ws.settings);
        setWorkerState((prev) => ({ ...prev, baseUrl: ws.settings.workerUrl }));
        if (ws.videos[0]) setSelectedVideoId(ws.videos[0].id);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  const handleTestWorker = useCallback(async () => {
    setWorkerState((prev) => ({ ...prev, checking: true, baseUrl: settings.workerUrl }));
    const next = await checkWorkerHealth(settings.workerUrl, workerToken);
    setWorkerState(next);
    if (next.connected) {
      try {
        const jobs = await fetchWorkerJobs(next.baseUrl, workerToken);
        setTrainingJobs(jobs);
        for (const j of jobs) await labDb.saveTrainingJob(j);
      } catch {
        // Jobs list fetch is optional on initial ping
      }
    }
  }, [settings.workerUrl, workerToken]);

  const handleUpdateSettings = useCallback(async (next: LabSettings) => {
    setSettings(next);
    await labDb.saveSettings(next);
  }, []);

  const handleToggleLanguage = useCallback(
    (lang: Language) => {
      void handleUpdateSettings({ ...settings, language: lang });
    },
    [settings, handleUpdateSettings],
  );

  const handleImportVideoFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const imported: VideoRecord[] = [];
      for (const file of list) {
        const rec = await buildVideoRecordFromFile(file, settings.defaultFps);
        await labDb.saveVideo(rec, file);
        imported.push(rec);
      }
      if (imported.length > 0) {
        setVideos((prev) => [...imported, ...prev]);
        setSelectedVideoId((prev) => prev ?? imported[0].id);
        showToast(`Imported ${imported.length} video(s) into local IndexedDB.`);
      }
    },
    [settings.defaultFps, showToast],
  );

  const handleImportBundleFile = useCallback(
    async (file: File) => {
      const parsed = await parseImportedFile(file);
      if (parsed.videos.length > 0) {
        for (const v of parsed.videos) await labDb.saveVideo(v);
        setVideos((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          for (const v of parsed.videos) map.set(v.id, v);
          return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
        setSelectedVideoId((prev) => prev ?? parsed.videos[0].id);
      }
      if (Object.keys(parsed.annotations).length > 0) {
        for (const doc of Object.values(parsed.annotations)) {
          await labDb.saveAnnotation(doc);
        }
        setAnnotations((prev) => ({ ...prev, ...parsed.annotations }));
      }
      if (parsed.benchmarks.length > 0) {
        for (const b of parsed.benchmarks) await labDb.saveBenchmark(b);
        setBenchmarks((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          for (const b of parsed.benchmarks) map.set(b.id, b);
          return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      }
      if (parsed.failures.length > 0) {
        for (const f of parsed.failures) await labDb.saveFailure(f);
        setFailures((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          for (const f of parsed.failures) map.set(f.id, f);
          return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      }
      if (parsed.models.length > 0) {
        for (const m of parsed.models) await labDb.saveModel(m);
        setModels((prev) => {
          const map = new Map(prev.map((x) => [x.id, x]));
          for (const m of parsed.models) map.set(m.id, m);
          return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });
      }
      showToast(parsed.summaryMessage);
    },
    [showToast],
  );

  const handleUpdateVideo = useCallback(async (video: VideoRecord) => {
    await labDb.saveVideo(video);
    setVideos((prev) => prev.map((v) => (v.id === video.id ? video : v)));
  }, []);

  const handleDeleteVideo = useCallback(
    async (videoId: string) => {
      await labDb.deleteVideo(videoId);
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setAnnotations((prev) => {
        const copy = { ...prev };
        delete copy[videoId];
        return copy;
      });
      if (selectedVideoId === videoId) setSelectedVideoId(null);
    },
    [selectedVideoId],
  );

  const handleAttachVideoBlob = useCallback(
    async (videoId: string, file: File) => {
      const target = videos.find((v) => v.id === videoId);
      if (!target) return;
      const meta = await extractVideoMetadataFromFile(file);
      const updated: VideoRecord = {
        ...target,
        durationSec: meta.durationSec > 0 ? Number(meta.durationSec.toFixed(3)) : target.durationSec,
        width: meta.width || target.width,
        height: meta.height || target.height,
        thumbnailDataUrl: meta.thumbnailDataUrl ?? target.thumbnailDataUrl,
        fileSizeBytes: file.size,
        mimeType: file.type || target.mimeType,
        hasLocalBlob: true,
        updatedAt: new Date().toISOString(),
      };
      await labDb.saveVideo(updated, file);
      setVideos((prev) => prev.map((v) => (v.id === videoId ? updated : v)));
      showToast(`Attached local media binary to ${updated.title}.`);
    },
    [videos, showToast],
  );

  const handleSaveAnnotation = useCallback(
    async (doc: AnnotationDocument, markVerified?: boolean) => {
      await labDb.saveAnnotation(doc);
      setAnnotations((prev) => ({ ...prev, [doc.videoId]: doc }));
      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== doc.videoId) return v;
          const humanCount =
            doc.markers.filter(
              (m) => m.provenance === 'human_verified' || m.provenance === 'human_draft',
            ).length + doc.segments.length;
          const nextStatus = markVerified
            ? 'verified'
            : humanCount > 0
              ? v.annotationStatus === 'verified'
                ? 'verified'
                : 'labeled'
              : 'unlabeled';
          const updated = {
            ...v,
            annotationStatus: nextStatus as VideoRecord['annotationStatus'],
            updatedAt: doc.updatedAt,
          };
          void labDb.saveVideo(updated);
          return updated;
        }),
      );
    },
    [],
  );

  const handleJumpToVideoTime = useCallback((videoId: string, timeSec: number) => {
    setSelectedVideoId(videoId);
    setAnnotationSeekSec(timeSec);
    setActiveSection('annotation');
  }, []);

  const handleStartTrainingJob = useCallback(
    async (name: string, config: TrainingConfig) => {
      const job = await startWorkerTrainingJob(settings.workerUrl, workerToken, {
        name,
        config,
        datasetExport: {
          datasetVersionTag: settings.datasetVersionTag,
          videos,
          annotations,
        },
      });
      await labDb.saveTrainingJob(job);
      setTrainingJobs((prev) => [job, ...prev]);
      showToast(`Dispatched training job ${job.id} to Local Worker.`);
    },
    [settings.workerUrl, settings.datasetVersionTag, workerToken, videos, annotations, showToast],
  );

  const handleCancelTrainingJob = useCallback(
    async (jobId: string) => {
      const updated = await cancelWorkerTrainingJob(settings.workerUrl, workerToken, jobId);
      await labDb.saveTrainingJob(updated);
      setTrainingJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    },
    [settings.workerUrl, workerToken],
  );

  const handleRefreshWorkerJobs = useCallback(async () => {
    if (!workerState.connected) return;
    const jobs = await fetchWorkerJobs(settings.workerUrl, workerToken);
    for (const j of jobs) await labDb.saveTrainingJob(j);
    setTrainingJobs(jobs);
  }, [workerState.connected, settings.workerUrl, workerToken]);

  const handleRunReaBaseline = useCallback(
    async (toleranceMs: number, split: string) => {
      const run = await runWorkerReaBaseline(settings.workerUrl, workerToken, {
        datasetExport: { videos, annotations },
        toleranceMs,
        splitEvaluated: split,
      });
      await labDb.saveBenchmark(run);
      setBenchmarks((prev) => [run, ...prev]);
      showToast(`Completed rea-video baseline (${run.engineVersion}).`);
    },
    [settings.workerUrl, workerToken, videos, annotations, showToast],
  );

  const handleLogFailureFromError = useCallback(
    async (item: ErrorEvidenceItem, runId: string) => {
      const failure: FailureCase = {
        id: `fail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        videoId: item.videoId,
        timeSec: item.timeSec,
        category:
          item.kind === 'false_negative' ? 'missed_cut' : 'false_cut_camera_motion',
        predictedLabel: item.kind === 'false_positive' ? item.eventType : 'none',
        groundTruthLabel: item.kind === 'false_negative' ? item.eventType : 'non_cut',
        sourceRunId: runId,
        notes:
          item.deltaMs !== null
            ? `Logged from Evaluation Lab (nearest match delta ${item.deltaMs.toFixed(0)}ms).`
            : 'Logged from Evaluation Lab.',
        queuedForNextDataset: true,
        createdAt: new Date().toISOString(),
      };
      await labDb.saveFailure(failure);
      setFailures((prev) => [failure, ...prev]);
      showToast('Added error evidence to Failure Analysis.');
    },
    [showToast],
  );

  const handleAddFailure = useCallback(async (failure: FailureCase) => {
    await labDb.saveFailure(failure);
    setFailures((prev) => [failure, ...prev]);
  }, []);

  const handleToggleFailureQueue = useCallback(async (failure: FailureCase) => {
    const updated = { ...failure, queuedForNextDataset: !failure.queuedForNextDataset };
    await labDb.saveFailure(updated);
    setFailures((prev) => prev.map((f) => (f.id === failure.id ? updated : f)));
  }, []);

  const handleDeleteFailure = useCallback(async (id: string) => {
    await labDb.deleteFailure(id);
    setFailures((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleUpdateModelStatus = useCallback(
    async (modelId: string, status: ModelLifecycleStatus) => {
      const now = new Date().toISOString();
      setModels((prev) =>
        prev.map((m) => {
          if (m.id !== modelId) return m;
          const updated = { ...m, status, updatedAt: now };
          void labDb.saveModel(updated);
          return updated;
        }),
      );
    },
    [],
  );

  const handleRollbackModel = useCallback(
    async (targetModelId: string) => {
      const target = models.find((m) => m.id === targetModelId);
      if (!target) return;
      const now = new Date().toISOString();
      const previousApproved = models.find(
        (m) => m.task === target.task && m.status === 'approved' && m.id !== targetModelId,
      );
      const updatedModels = models.map((m) => {
        if (m.id === targetModelId) {
          return {
            ...m,
            status: 'approved' as const,
            rolledBackFromVersion: previousApproved?.version,
            updatedAt: now,
          };
        }
        if (m.task === target.task && m.status === 'approved') {
          return { ...m, status: 'archived' as const, updatedAt: now };
        }
        return m;
      });
      for (const m of updatedModels) await labDb.saveModel(m);
      setModels(updatedModels);
      showToast(`Rolled back ${target.task} active model to v${target.version}.`);
    },
    [models, showToast],
  );

  const handleDeleteModel = useCallback(async (id: string) => {
    await labDb.deleteModel(id);
    setModels((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleExportFullWorkspace = useCallback(async () => {
    await exportWorkspaceZip(
      {
        schemaVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        datasetVersionTag: settings.datasetVersionTag,
        videos,
        annotations,
        benchmarks,
        failures,
        models,
      },
      `framelens_workspace_${settings.datasetVersionTag}.zip`,
    );
  }, [settings.datasetVersionTag, videos, annotations, benchmarks, failures, models]);

  const handleClearAll = useCallback(async () => {
    await labDb.clearAll();
    setVideos([]);
    setAnnotations({});
    setBenchmarks([]);
    setFailures([]);
    setModels([]);
    setTrainingJobs([]);
    setSelectedVideoId(null);
    showToast('Cleared all local IndexedDB workspace records.');
  }, [showToast]);

  const t = TRANSLATIONS[settings.language];
  const activeJobsCount = trainingJobs.filter(
    (j) =>
      j.status === 'queued' ||
      j.status === 'preparing_dataset' ||
      j.status === 'training' ||
      j.status === 'validating' ||
      j.status === 'evaluating',
  ).length;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#09090B] text-[#F4F4F5]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        language={settings.language}
        onToggleLanguage={handleToggleLanguage}
        workerState={workerState}
        t={t}
        counts={{
          videos: videos.length,
          failures: failures.length,
          models: models.length,
          activeJobs: activeJobsCount,
        }}
      />

      {/* Hidden global file inputs triggered from Overview / Settings / Dataset */}
      <input
        ref={hiddenVideoInputRef}
        type="file"
        accept="video/*"
        multiple
        className="sr-only"
        aria-label="Import video files"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportVideoFiles(e.target.files).then(() => setActiveSection('dataset'));
          }
          e.target.value = '';
        }}
      />
      <input
        ref={hiddenBundleInputRef}
        type="file"
        accept=".json,.csv,.zip"
        className="sr-only"
        aria-label="Import JSON CSV or ZIP bundle"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            void handleImportBundleFile(f).catch((err) =>
              showToast(err instanceof Error ? err.message : 'Import failed.'),
            );
          }
          e.target.value = '';
        }}
      />

      <main className="flex-1 min-w-0 h-full overflow-y-auto relative">
        {loading ? (
          <div className="h-full flex items-center justify-center text-xs font-mono text-[#A1A1AA]">
            Loading local IndexedDB workspace...
          </div>
        ) : (
          <>
            {activeSection === 'overview' && (
              <ResearchOverview
                videos={videos}
                annotations={annotations}
                benchmarks={benchmarks}
                failures={failures}
                models={models}
                trainingJobs={trainingJobs}
                workerState={workerState}
                defaultToleranceMs={settings.defaultToleranceMs}
                t={t}
                onNavigate={setActiveSection}
                onTriggerVideoImport={() => hiddenVideoInputRef.current?.click()}
                onTriggerBundleImport={() => hiddenBundleInputRef.current?.click()}
              />
            )}

            {activeSection === 'dataset' && (
              <DatasetManager
                videos={videos}
                annotations={annotations}
                datasetVersionTag={settings.datasetVersionTag}
                t={t}
                onImportVideoFiles={handleImportVideoFiles}
                onTriggerBundleImport={() => hiddenBundleInputRef.current?.click()}
                onUpdateVideo={handleUpdateVideo}
                onDeleteVideo={handleDeleteVideo}
                onOpenAnnotator={(vid) => {
                  setSelectedVideoId(vid);
                  setAnnotationSeekSec(0);
                  setActiveSection('annotation');
                }}
                onExportFullZip={handleExportFullWorkspace}
              />
            )}

            {activeSection === 'annotation' && (
              <AnnotationStudio
                videos={videos}
                selectedVideoId={selectedVideoId}
                initialSeekSec={annotationSeekSec}
                annotations={annotations}
                benchmarks={benchmarks}
                t={t}
                onSelectVideo={(vid) => {
                  setSelectedVideoId(vid);
                  setAnnotationSeekSec(null);
                }}
                onSaveAnnotation={handleSaveAnnotation}
                onAttachVideoBlob={handleAttachVideoBlob}
                onGoToDataset={() => setActiveSection('dataset')}
              />
            )}

            {activeSection === 'training' && (
              <TrainingCenter
                videos={videos}
                annotations={annotations}
                jobs={trainingJobs}
                workerState={workerState}
                datasetVersionTag={settings.datasetVersionTag}
                defaultToleranceMs={settings.defaultToleranceMs}
                t={t}
                onStartJob={handleStartTrainingJob}
                onCancelJob={handleCancelTrainingJob}
                onRefreshJobs={handleRefreshWorkerJobs}
                onOpenSettings={() => setActiveSection('settings')}
              />
            )}

            {activeSection === 'evaluation' && (
              <EvaluationLab
                videos={videos}
                annotations={annotations}
                benchmarks={benchmarks}
                workerState={workerState}
                defaultToleranceMs={settings.defaultToleranceMs}
                t={t}
                onImportBenchmarkFile={handleImportBundleFile}
                onRunReaBaseline={handleRunReaBaseline}
                onJumpToVideoTime={handleJumpToVideoTime}
                onLogFailureFromError={handleLogFailureFromError}
              />
            )}

            {activeSection === 'failures' && (
              <FailureAnalysis
                failures={failures}
                videos={videos}
                t={t}
                onAddFailure={handleAddFailure}
                onToggleQueue={handleToggleFailureQueue}
                onDeleteFailure={handleDeleteFailure}
                onJumpToVideoTime={handleJumpToVideoTime}
              />
            )}

            {activeSection === 'registry' && (
              <ModelRegistry
                models={models}
                t={t}
                onImportManifestFile={handleImportBundleFile}
                onUpdateStatus={handleUpdateModelStatus}
                onRollbackToModel={handleRollbackModel}
                onDeleteModel={handleDeleteModel}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                settings={settings}
                workerToken={workerToken}
                workerState={workerState}
                t={t}
                onUpdateSettings={handleUpdateSettings}
                onChangeWorkerToken={setWorkerToken}
                onTestWorkerConnection={handleTestWorker}
                onExportFullWorkspace={handleExportFullWorkspace}
                onTriggerBundleImport={() => hiddenBundleInputRef.current?.click()}
                onClearAllData={handleClearAll}
              />
            )}
          </>
        )}

        {/* Transient status feedback */}
        {toastMsg && (
          <div
            role="status"
            className="fixed bottom-5 right-6 z-50 bg-[#151518] border border-[#D7F85B]/60 text-[#F4F4F5] px-4 py-2.5 rounded-md text-xs shadow-xl"
          >
            {toastMsg}
          </div>
        )}
      </main>
    </div>
  );
}
