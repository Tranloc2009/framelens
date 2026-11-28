import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  FolderOpen,
  Keyboard,
  Merge,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AnnotationDocument,
  BenchmarkRun,
  ContentSegment,
  ContentSegmentLabel,
  EventMarker,
  HookTechniqueLabel,
  MarkerEventType,
  MotionClassLabel,
  VideoRecord,
} from '../types/lab';
import type { Translations } from '../i18n/translations';
import {
  createHistory,
  formatShortTime,
  formatTimecode,
  mergeAdjacentSegments,
  pushHistory,
  redoHistory,
  sortMarkers,
  splitSegmentAtTime,
  stepFrame,
  timeToFrame,
  undoHistory,
} from '../lib/annotationUtils';
import { labDb } from '../lib/db';
import { downloadJson } from '../lib/exportImport';

interface AnnotationStudioProps {
  videos: VideoRecord[];
  selectedVideoId: string | null;
  initialSeekSec: number | null;
  annotations: Record<string, AnnotationDocument>;
  benchmarks: BenchmarkRun[];
  t: Translations;
  onSelectVideo: (videoId: string) => void;
  onSaveAnnotation: (doc: AnnotationDocument, markVerified?: boolean) => Promise<void>;
  onAttachVideoBlob: (videoId: string, file: File) => Promise<void>;
  onGoToDataset: () => void;
}

const MARKER_TYPES: MarkerEventType[] = [
  'hard_cut',
  'fade',
  'dissolve',
  'transition',
  'camera_movement',
  'object_movement',
  'text_overlay',
  'subtitle',
  'audio_event',
];

const SEGMENT_LABELS: ContentSegmentLabel[] = [
  'hook',
  'introduction',
  'product_demo',
  'problem',
  'solution',
  'benefit',
  'body',
  'cta',
  'outro',
  'unknown',
  'uncertain',
];

const HOOK_TECHNIQUES: HookTechniqueLabel[] = [
  'text_first',
  'motion_first',
  'product_first',
  'question',
  'problem',
  'benefit_statement',
  'visual_demo',
  'unknown',
];

const MOTION_CLASSES: MotionClassLabel[] = [
  'static',
  'pan',
  'tilt',
  'zoom',
  'tracking',
  'handheld',
  'object_movement',
  'camera_shake',
  'transition',
  'unknown',
];

const MARKER_COLORS: Record<MarkerEventType, string> = {
  hard_cut: '#D7F85B',
  fade: '#34D399',
  dissolve: '#38BDF8',
  transition: '#A78BFA',
  camera_movement: '#FB923C',
  object_movement: '#F472B6',
  text_overlay: '#E4E4E7',
  subtitle: '#A1A1AA',
  audio_event: '#FBBF24',
};

interface EditableState {
  markers: EventMarker[];
  segments: ContentSegment[];
}

export const AnnotationStudio: React.FC<AnnotationStudioProps> = ({
  videos,
  selectedVideoId,
  initialSeekSec,
  annotations,
  benchmarks,
  t,
  onSelectVideo,
  onSaveAnnotation,
  onAttachVideoBlob,
  onGoToDataset,
}) => {
  const video = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) ?? videos[0] ?? null,
    [videos, selectedVideoId],
  );

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [activeMarkerType, setActiveMarkerType] = useState<MarkerEventType>('hard_cut');
  const [selectedItem, setSelectedItem] = useState<
    { kind: 'marker'; id: string } | { kind: 'segment'; id: string } | null
  >(null);
  const [draggingMarkerId, setDraggingMarkerId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [showShortcuts, setShowShortcuts] = useState(false);

  const existingDoc = video ? annotations[video.id] : undefined;

  const [history, setHistory] = useState(() =>
    createHistory<EditableState>({
      markers: existingDoc?.markers ?? [],
      segments: existingDoc?.segments ?? [],
    }),
  );

  // Sync local history whenever active video changes
  const lastLoadedVideoRef = useRef<string | null>(null);
  useEffect(() => {
    if (!video) return;
    if (lastLoadedVideoRef.current !== video.id) {
      lastLoadedVideoRef.current = video.id;
      const doc = annotations[video.id];
      setHistory(
        createHistory<EditableState>({
          markers: doc?.markers ?? [],
          segments: doc?.segments ?? [],
        }),
      );
      setSelectedItem(null);
      setIsPlaying(false);
      setCurrentTime(initialSeekSec ?? 0);
    }
  }, [video, annotations, initialSeekSec]);

  // Jump playhead when initialSeekSec changes explicitly
  useEffect(() => {
    if (initialSeekSec !== null && video) {
      const clamped = Math.max(0, Math.min(video.durationSec || 60, initialSeekSec));
      setCurrentTime(clamped);
      if (videoElRef.current) {
        videoElRef.current.currentTime = clamped;
      }
    }
  }, [initialSeekSec, video]);

  // Load real video binary blob from IndexedDB
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!video) {
      setBlobUrl(null);
      return;
    }
    labDb.getVideoBlob(video.id).then((blob) => {
      if (!active) return;
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      } else {
        setBlobUrl(null);
      }
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [video?.id, video?.hasLocalBlob]);

  // Autosave to IndexedDB whenever history.present changes
  const autosaveTimerRef = useRef<number | null>(null);
  const commitState = useCallback(
    (next: EditableState) => {
      setHistory((prev) => pushHistory(prev, next));
      if (!video) return;
      setSaveState('saving');
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = window.setTimeout(() => {
        const doc: AnnotationDocument = {
          videoId: video.id,
          markers: sortMarkers(next.markers),
          segments: [...next.segments].sort((a, b) => a.startSec - b.startSec),
          updatedAt: new Date().toISOString(),
          verifiedAt: annotations[video.id]?.verifiedAt,
          verifiedBy: annotations[video.id]?.verifiedBy,
        };
        void onSaveAnnotation(doc).then(() => setSaveState('saved'));
      }, 280);
    },
    [video, annotations, onSaveAnnotation],
  );

  const persistImmediate = useCallback(
    (state: EditableState, markVerified?: boolean) => {
      if (!video) return;
      setSaveState('saving');
      const doc: AnnotationDocument = {
        videoId: video.id,
        markers: sortMarkers(
          markVerified
            ? state.markers.map((m) =>
                m.provenance === 'human_draft' ? { ...m, provenance: 'human_verified' } : m,
              )
            : state.markers,
        ),
        segments: [...state.segments]
          .map((s) =>
            markVerified && s.provenance === 'human_draft'
              ? { ...s, provenance: 'human_verified' as const }
              : s,
          )
          .sort((a, b) => a.startSec - b.startSec),
        updatedAt: new Date().toISOString(),
        verifiedAt: markVerified ? new Date().toISOString() : annotations[video.id]?.verifiedAt,
        verifiedBy: markVerified ? 'Human Researcher' : annotations[video.id]?.verifiedBy,
      };
      if (markVerified) {
        setHistory((prev) =>
          pushHistory(prev, { markers: doc.markers, segments: doc.segments }),
        );
      }
      void onSaveAnnotation(doc, markVerified).then(() => setSaveState('saved'));
    },
    [video, annotations, onSaveAnnotation],
  );

  const duration = Math.max(0.5, video?.durationSec ?? 15);
  const fps = video?.fps || 30;

  const seekTo = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(duration, sec));
      setCurrentTime(clamped);
      if (videoElRef.current) {
        videoElRef.current.currentTime = clamped;
      }
    },
    [duration],
  );

  const togglePlay = useCallback(() => {
    const el = videoElRef.current;
    if (el && blobUrl) {
      if (el.paused) {
        void el.play();
        setIsPlaying(true);
      } else {
        el.pause();
        setIsPlaying(false);
      }
    } else {
      setIsPlaying((p) => !p);
    }
  }, [blobUrl]);

  // Software playback clock when annotating a metadata-only video without local blob
  useEffect(() => {
    if (!isPlaying || blobUrl) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = ((now - lastTs) / 1000) * playbackRate;
      lastTs = now;
      setCurrentTime((prev) => {
        if (prev + dt >= duration) {
          setIsPlaying(false);
          return duration;
        }
        return prev + dt;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, blobUrl, playbackRate, duration]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      if (videoElRef.current && !videoElRef.current.paused) {
        videoElRef.current.pause();
        setIsPlaying(false);
      }
      seekTo(stepFrame(currentTime, delta, fps, duration));
    },
    [currentTime, fps, duration, seekTo],
  );

  const handleAddMarker = useCallback(
    (type: MarkerEventType = activeMarkerType) => {
      if (!video) return;
      const newMarker: EventMarker = {
        id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        videoId: video.id,
        timeSec: Number(currentTime.toFixed(4)),
        type,
        provenance: 'human_draft',
      };
      const next = {
        ...history.present,
        markers: sortMarkers([...history.present.markers, newMarker]),
      };
      commitState(next);
      setSelectedItem({ kind: 'marker', id: newMarker.id });
    },
    [video, currentTime, activeMarkerType, history.present, commitState],
  );

  const handleAddSegment = useCallback(() => {
    if (!video) return;
    const startSec = Number(currentTime.toFixed(3));
    const endSec = Number(Math.min(duration, startSec + Math.min(3, duration * 0.25)).toFixed(3));
    if (endSec - startSec < 0.1) return;

    const newSeg: ContentSegment = {
      id: `seg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      videoId: video.id,
      startSec,
      endSec,
      label: history.present.segments.length === 0 ? 'hook' : 'body',
      provenance: 'human_draft',
    };
    const next = {
      ...history.present,
      segments: [...history.present.segments, newSeg].sort((a, b) => a.startSec - b.startSec),
    };
    commitState(next);
    setSelectedItem({ kind: 'segment', id: newSeg.id });
  }, [video, currentTime, duration, history.present, commitState]);

  const handleSplitAtPlayhead = useCallback(() => {
    if (!video) return;
    const targetSeg =
      (selectedItem?.kind === 'segment'
        ? history.present.segments.find((s) => s.id === selectedItem.id)
        : undefined) ??
      history.present.segments.find(
        (s) => currentTime > s.startSec + 0.05 && currentTime < s.endSec - 0.05,
      );
    if (!targetSeg) return;
    const newId = `seg_${Date.now().toString(36)}`;
    const updated = splitSegmentAtTime(history.present.segments, targetSeg.id, currentTime, newId);
    if (updated.length !== history.present.segments.length) {
      commitState({ ...history.present, segments: updated });
      setSelectedItem({ kind: 'segment', id: newId });
    }
  }, [video, selectedItem, history.present, currentTime, commitState]);

  const handleMergeWithNext = useCallback(() => {
    if (!selectedItem || selectedItem.kind !== 'segment') return;
    const sorted = [...history.present.segments].sort((a, b) => a.startSec - b.startSec);
    const idx = sorted.findIndex((s) => s.id === selectedItem.id);
    if (idx === -1 || idx >= sorted.length - 1) return;
    const merged = mergeAdjacentSegments(sorted, sorted[idx].id, sorted[idx + 1].id);
    commitState({ ...history.present, segments: merged });
  }, [selectedItem, history.present, commitState]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedItem) return;
    if (selectedItem.kind === 'marker') {
      commitState({
        ...history.present,
        markers: history.present.markers.filter((m) => m.id !== selectedItem.id),
      });
    } else {
      commitState({
        ...history.present,
        segments: history.present.segments.filter((s) => s.id !== selectedItem.id),
      });
    }
    setSelectedItem(null);
  }, [selectedItem, history.present, commitState]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      const next = undoHistory(prev);
      if (next !== prev) persistImmediate(next.present);
      return next;
    });
  }, [persistImmediate]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      const next = redoHistory(prev);
      if (next !== prev) persistImmediate(next.present);
      return next;
    });
  }, [persistImmediate]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!video) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
        case ',':
          e.preventDefault();
          handleStepFrame(-1);
          break;
        case 'ArrowRight':
        case '.':
          e.preventDefault();
          handleStepFrame(1);
          break;
        case 'c':
        case 'C':
          e.preventDefault();
          handleAddMarker('hard_cut');
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          handleAddMarker('fade');
          break;
        case 't':
        case 'T':
          e.preventDefault();
          handleAddMarker('transition');
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          handleAddMarker('camera_movement');
          break;
        case 's':
        case 'S':
          e.preventDefault();
          handleSplitAtPlayhead();
          break;
        case 'Delete':
        case 'Backspace':
          if (selectedItem) {
            e.preventDefault();
            handleDeleteSelected();
          }
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    video,
    togglePlay,
    handleStepFrame,
    handleAddMarker,
    handleSplitAtPlayhead,
    handleDeleteSelected,
    handleUndo,
    handleRedo,
    selectedItem,
  ]);

  // Drag-to-move marker on timeline
  useEffect(() => {
    if (!draggingMarkerId) return;
    const onMove = (e: PointerEvent) => {
      const el = timelineRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const newSec = Number((ratio * duration).toFixed(4));
      setHistory((prev) => ({
        ...prev,
        present: {
          ...prev.present,
          markers: sortMarkers(
            prev.present.markers.map((m) =>
              m.id === draggingMarkerId ? { ...m, timeSec: newSec } : m,
            ),
          ),
        },
      }));
      seekTo(newSec);
    };
    const onUp = () => {
      setDraggingMarkerId(null);
      persistImmediate(history.present);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingMarkerId, duration, seekTo, persistImmediate, history.present]);

  // Baseline & Model predictions for this video (read-only comparison tracks)
  const baselineRun = useMemo(
    () => benchmarks.find((b) => b.engineKind === 'baseline_rea' && video && b.predictions[video.id]),
    [benchmarks, video],
  );
  const candidateRun = useMemo(
    () => benchmarks.find((b) => b.engineKind !== 'baseline_rea' && video && b.predictions[video.id]),
    [benchmarks, video],
  );

  const baselineEvents = video && baselineRun ? baselineRun.predictions[video.id]?.events ?? [] : [];
  const candidateEvents = video && candidateRun ? candidateRun.predictions[video.id]?.events ?? [] : [];

  const humanMarkers = history.present.markers.filter(
    (m) => m.provenance === 'human_verified' || m.provenance === 'human_draft',
  );

  const selectedMarker =
    selectedItem?.kind === 'marker'
      ? history.present.markers.find((m) => m.id === selectedItem.id) ?? null
      : null;
  const selectedSegment =
    selectedItem?.kind === 'segment'
      ? history.present.segments.find((s) => s.id === selectedItem.id) ?? null
      : null;

  const canMergeSelectedSegment = useMemo(() => {
    if (!selectedSegment) return false;
    const sorted = [...history.present.segments].sort((a, b) => a.startSec - b.startSec);
    const idx = sorted.findIndex((s) => s.id === selectedSegment.id);
    return idx >= 0 && idx < sorted.length - 1;
  }, [selectedSegment, history.present.segments]);

  if (!video) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <div className="bg-[#151518] border border-[#29292E] rounded-lg p-8 max-w-lg text-center space-y-3">
          <Film className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <h1 className="text-lg font-semibold text-[#F4F4F5]">{t.annotation.selectVideoPrompt}</h1>
          <p className="text-xs text-[#A1A1AA] leading-relaxed">{t.annotation.selectVideoBody}</p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onGoToDataset}
              className="px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c]"
            >
              {t.annotation.goToDataset}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isVerified = video.annotationStatus === 'verified';

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-[#09090B]">
      {/* Studio Top Bar */}
      <header className="h-13 shrink-0 px-5 border-b border-[#29292E] bg-[#101012] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1 overflow-hidden">
          <select
            aria-label="Active video"
            value={video.id}
            onChange={(e) => onSelectVideo(e.target.value)}
            className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs font-medium text-[#F4F4F5] max-w-[230px] truncate shrink-0"
          >
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title} ({v.aspectRatio} · {formatShortTime(v.durationSec)})
              </option>
            ))}
          </select>

          <span className="text-[11px] font-mono text-[#A1A1AA] hidden 2xl:inline whitespace-nowrap shrink-0">
            {video.width}×{video.height} · {fps} fps · {t.splits[video.split]}
          </span>

          <span
            title={t.annotation.autosaved}
            className={`text-[11px] font-mono truncate ${
              saveState === 'saving' ? 'text-[#FBBF24]' : 'text-[#A1A1AA]'
            }`}
          >
            {saveState === 'saving' ? t.annotation.saving : t.annotation.autosaved}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            aria-label={t.annotation.undo}
            title={`${t.annotation.undo} (Ctrl+Z)`}
            className="p-1.5 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-35"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            aria-label={t.annotation.redo}
            title={`${t.annotation.redo} (Ctrl+Shift+Z)`}
            className="p-1.5 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-35"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowShortcuts((s) => !s)}
            className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Keyboard className="w-3.5 h-3.5" />
            {t.annotation.shortcutsTitle}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadJson(
                {
                  videoId: video.id,
                  videoFileName: video.fileName,
                  fps,
                  durationSec: duration,
                  markers: history.present.markers,
                  segments: history.present.segments,
                  updatedAt: new Date().toISOString(),
                },
                `annotations_${video.id}.json`,
              )
            }
            className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.annotation.exportAnnotations}
          </button>

          <button
            type="button"
            onClick={() => persistImmediate(history.present, true)}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isVerified
                ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40'
                : 'bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isVerified ? t.annotation.verifiedBadge : t.annotation.markVerified}
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Video Stage + Right Inspector */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left/Center: Video Player + Transport */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-h-0 relative bg-[#09090B] flex items-center justify-center p-4 overflow-hidden">
            {blobUrl ? (
              <video
                ref={videoElRef}
                src={blobUrl}
                playsInline
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setIsPlaying(false)}
                className="max-h-full max-w-full rounded border border-[#29292E] bg-black object-contain"
              />
            ) : (
              <div className="w-full max-w-md aspect-[9/16] max-h-full rounded-lg border border-[#29292E] bg-[#151518] flex flex-col items-center justify-center p-6 text-center space-y-3">
                {video.thumbnailDataUrl ? (
                  <img
                    src={video.thumbnailDataUrl}
                    alt={video.title}
                    referrerPolicy="no-referrer"
                    className="w-28 h-48 object-cover rounded border border-[#29292E] opacity-75"
                  />
                ) : (
                  <Film className="w-10 h-10 text-[#A1A1AA]" />
                )}
                <div className="font-mono text-lg text-[#D7F85B] tabular-nums">
                  {formatTimecode(currentTime, fps)}
                </div>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  {t.annotation.noVideoBlobNotice}
                </p>
                <label className="cursor-pointer px-3.5 py-2 rounded-md text-xs font-medium bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#D7F85B] inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#D7F85B]" />
                  {t.annotation.reattachVideo}
                  <input
                    type="file"
                    accept="video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void onAttachVideoBlob(video.id, f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            )}

            {/* Floating Shortcuts Panel */}
            {showShortcuts && (
              <div className="absolute top-4 right-4 w-72 bg-[#151518] border border-[#29292E] rounded-lg p-4 text-xs shadow-2xl space-y-2 z-20">
                <div className="font-semibold text-[#F4F4F5] border-b border-[#29292E] pb-1.5">
                  {t.annotation.shortcutsTitle}
                </div>
                <div className="space-y-1.5 font-mono text-[11px]">
                  {[
                    ['Space', 'Play / Pause'],
                    ['← / →  or  , / .', 'Step ±1 frame'],
                    ['C', 'Add Hard Cut'],
                    ['F', 'Add Fade'],
                    ['T', 'Add Transition'],
                    ['M', 'Add Camera Movement'],
                    ['S', 'Split Segment at Playhead'],
                    ['Ctrl+Z / Shift+Z', 'Undo / Redo'],
                    ['Delete', 'Delete Selected'],
                  ].map(([k, desc]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <span className="text-[#D7F85B]">{k}</span>
                      <span className="text-[#A1A1AA] font-sans">{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Transport & Quick Action Bar */}
          <div className="shrink-0 px-4 py-2.5 bg-[#101012] border-t border-b border-[#29292E] flex flex-wrap items-center justify-between gap-3">
            {/* Frame transport */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStepFrame(-1)}
                aria-label={t.annotation.prevFrame}
                title={`${t.annotation.prevFrame} (←)`}
                className="px-2 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="font-mono text-[11px]">-1f</span>
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="px-3 py-1.5 rounded bg-[#D7F85B] text-[#09090B] font-semibold text-xs hover:bg-[#c8eb4c] flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleStepFrame(1)}
                aria-label={t.annotation.nextFrame}
                title={`${t.annotation.nextFrame} (→)`}
                className="px-2 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1"
              >
                <span className="font-mono text-[11px]">+1f</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <select
                aria-label="Playback speed"
                value={playbackRate}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  setPlaybackRate(r);
                  if (videoElRef.current) videoElRef.current.playbackRate = r;
                }}
                className="ml-1 px-2 py-1.5 rounded bg-[#151518] border border-[#29292E] font-mono text-[11px] text-[#F4F4F5]"
              >
                <option value={0.25}>0.25x</option>
                <option value={0.5}>0.5x</option>
                <option value={1}>1.0x</option>
              </select>

              <div className="ml-2 font-mono text-xs tabular-nums text-[#F4F4F5]">
                {formatTimecode(currentTime, fps)}{' '}
                <span className="text-[#A1A1AA]">
                  / {formatShortTime(duration)} (F{timeToFrame(currentTime, fps)})
                </span>
              </div>
            </div>

            {/* Marker & Segment tools */}
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="Marker type"
                value={activeMarkerType}
                onChange={(e) => setActiveMarkerType(e.target.value as MarkerEventType)}
                className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5]"
              >
                {MARKER_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {t.markerTypes[mt]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => handleAddMarker(activeMarkerType)}
                className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#D7F85B]/60 text-xs font-medium text-[#D7F85B] hover:bg-[#D7F85B]/10 flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.annotation.addMarker}
              </button>

              <button
                type="button"
                onClick={handleAddSegment}
                className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs font-medium text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#34D399]" />
                {t.annotation.addSegment}
              </button>

              <button
                type="button"
                onClick={handleSplitAtPlayhead}
                className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1 whitespace-nowrap"
              >
                <Scissors className="w-3.5 h-3.5 text-[#A1A1AA]" />
                {t.annotation.splitShot}
              </button>

              <button
                type="button"
                onClick={handleMergeWithNext}
                disabled={!canMergeSelectedSegment}
                className="px-2.5 py-1.5 rounded bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] disabled:opacity-35 flex items-center gap-1 whitespace-nowrap"
              >
                <Merge className="w-3.5 h-3.5 text-[#A1A1AA]" />
                {t.annotation.mergeShots}
              </button>

              <div className="flex items-center gap-1 ml-1 border-l border-[#29292E] pl-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  aria-label="Zoom out timeline"
                  className="p-1.5 rounded bg-[#151518] border border-[#29292E] text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] text-[#A1A1AA] w-9 text-center tabular-nums">
                  {zoom}x
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                  aria-label="Zoom in timeline"
                  className="p-1.5 rounded bg-[#151518] border border-[#29292E] text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Multi-Track Zoomable Timeline */}
          <div className="h-[228px] shrink-0 bg-[#101012] flex overflow-hidden select-none">
            {/* Fixed Left Track Header Gutter */}
            <div className="w-[172px] shrink-0 border-r border-[#29292E] bg-[#101012] flex flex-col px-3 py-2.5">
              <div className="h-6 border-b border-[#29292E] flex items-end pb-1 font-mono text-[10px] text-[#A1A1AA]">
                TRACKS · {fps} FPS
              </div>
              <div className="flex-1 flex flex-col justify-evenly py-1">
                <div className="h-10 flex flex-col justify-center">
                  <div className="text-[11px] font-medium text-[#F4F4F5] truncate">
                    {t.annotation.humanTrack}
                  </div>
                  <div className="font-mono text-[10px] text-[#D7F85B] tabular-nums">
                    {humanMarkers.length} markers
                  </div>
                </div>
                <div className="h-11 flex flex-col justify-center">
                  <div className="text-[11px] font-medium text-[#F4F4F5] truncate">
                    {t.annotation.segmentsTrack}
                  </div>
                  <div className="font-mono text-[10px] text-[#34D399] tabular-nums">
                    {history.present.segments.length} segments
                  </div>
                </div>
                <div className="h-9 flex flex-col justify-center">
                  <div className="text-[11px] font-medium text-[#A1A1AA] truncate">
                    Baseline / Model
                  </div>
                  <div className="font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                    <span className="text-[#FBBF24]">rea:{baselineEvents.length}</span> ·{' '}
                    <span className="text-[#38BDF8]">mdl:{candidateEvents.length}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Scrollable Right Timeline Coordinate Area */}
            <div className="flex-1 overflow-x-auto overflow-y-hidden">
              <div
                style={{ width: `${Math.max(100, zoom * 100)}%` }}
                className="min-w-full h-full flex flex-col relative px-4 py-2.5"
              >
                {/* Ruler */}
                <div
                  ref={timelineRef}
                  onClick={handleTimelineClick}
                  className="relative h-6 border-b border-[#29292E] cursor-crosshair flex items-end justify-between font-mono text-[10px] text-[#A1A1AA] pb-1"
                >
                  {Array.from({ length: 11 }).map((_, idx) => {
                    const sec = (duration * idx) / 10;
                    return (
                      <span key={idx} className="tabular-nums">
                        {formatShortTime(sec)}
                      </span>
                    );
                  })}
                </div>

                {/* Tracks Container */}
                <div className="relative flex-1 flex flex-col justify-evenly py-1">
                  {/* Global Playhead Needle */}
                  <div
                    style={{ left: `${(currentTime / duration) * 100}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#D7F85B] z-30"
                  >
                    <div className="w-2.5 h-2.5 -ml-[4.5px] -mt-1 bg-[#D7F85B] rotate-45" />
                  </div>

                  {/* Track 1: Human Event Markers */}
                  <div className="relative h-10 bg-[#151518] border border-[#29292E] rounded flex items-center">
                    <div
                      onClick={handleTimelineClick}
                      className="absolute inset-0 cursor-crosshair"
                    />
                    {humanMarkers.map((m) => {
                      const leftPct = (m.timeSec / duration) * 100;
                      const isSelected = selectedItem?.kind === 'marker' && selectedItem.id === m.id;
                      const color = MARKER_COLORS[m.type];
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-label={`${t.markerTypes[m.type]} at ${formatShortTime(m.timeSec)}`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedItem({ kind: 'marker', id: m.id });
                            setDraggingMarkerId(m.id);
                            seekTo(m.timeSec);
                          }}
                          style={{ left: `${leftPct}%` }}
                          title={`${t.markerTypes[m.type]} (${m.provenance === 'human_verified' ? 'Verified' : 'Draft'}) · ${formatTimecode(m.timeSec, fps)}`}
                          className={`absolute top-1 bottom-1 -ml-1.5 w-3 z-20 flex flex-col items-center justify-center group cursor-ew-resize ${
                            isSelected ? 'ring-1 ring-[#F4F4F5] rounded-sm' : ''
                          }`}
                        >
                          <span
                            style={{ backgroundColor: color }}
                            className="w-0.5 h-full block"
                          />
                          <span
                            style={{ backgroundColor: color }}
                            className="w-2 h-2 rounded-xs absolute top-1"
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Track 2: Content Segments */}
                  <div
                    onClick={handleTimelineClick}
                    className="relative h-11 bg-[#151518] border border-[#29292E] rounded cursor-crosshair"
                  >
                    {history.present.segments.map((seg) => {
                      const leftPct = (seg.startSec / duration) * 100;
                      const widthPct = Math.max(1.2, ((seg.endSec - seg.startSec) / duration) * 100);
                      const isSelected =
                        selectedItem?.kind === 'segment' && selectedItem.id === seg.id;
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItem({ kind: 'segment', id: seg.id });
                            seekTo(seg.startSec);
                          }}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute bottom-1.5 top-1.5 rounded-sm px-2 text-left text-[11px] font-medium truncate transition-colors z-20 ${
                            isSelected
                              ? 'bg-[#D7F85B]/25 border border-[#D7F85B] text-[#F4F4F5]'
                              : 'bg-[#29292E] border border-[#3F3F46] text-[#F4F4F5] hover:border-[#A1A1AA]'
                          }`}
                        >
                          {t.segmentLabels[seg.label]}
                        </button>
                      );
                    })}
                  </div>

                  {/* Track 3: Baseline (rea-video) vs Candidate Model Predictions */}
                  <div
                    onClick={handleTimelineClick}
                    className="relative h-9 bg-[#151518] border border-[#29292E] rounded flex items-center cursor-crosshair"
                  >
                    {baselineEvents.map((ev, idx) => (
                      <button
                        key={`base_${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          seekTo(ev.timeSec);
                        }}
                        style={{ left: `${(ev.timeSec / duration) * 100}%` }}
                        title={`Baseline rea-video · ${ev.type} @ ${formatTimecode(ev.timeSec, fps)}`}
                        className="absolute top-4 bottom-1 w-1 -ml-0.5 bg-[#FBBF24] opacity-90 hover:opacity-100 z-20"
                      />
                    ))}
                    {candidateEvents.map((ev, idx) => (
                      <button
                        key={`cand_${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          seekTo(ev.timeSec);
                        }}
                        style={{ left: `${(ev.timeSec / duration) * 100}%` }}
                        title={`Model Prediction · ${ev.type} @ ${formatTimecode(ev.timeSec, fps)}`}
                        className="absolute top-1 bottom-4 w-1 -ml-0.5 bg-[#38BDF8] opacity-90 hover:opacity-100 z-20"
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Inspector Sidebar */}
        <aside
          aria-label={t.annotation.inspectorTitle}
          className="w-[310px] shrink-0 bg-[#101012] border-l border-[#29292E] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#29292E] flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#F4F4F5]">{t.annotation.inspectorTitle}</h2>
            {selectedItem && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                aria-label={t.common.delete}
                className="text-xs text-[#EF4444] hover:underline flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t.common.delete}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
            {selectedMarker ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#D7F85B]">{t.annotation.humanLabel}</span>
                  <span className="text-[#A1A1AA]">
                    {selectedMarker.provenance === 'human_verified' ? 'VERIFIED' : 'DRAFT'}
                  </span>
                </div>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">Event Type</span>
                  <select
                    value={selectedMarker.type}
                    onChange={(e) => {
                      const nextType = e.target.value as MarkerEventType;
                      commitState({
                        ...history.present,
                        markers: history.present.markers.map((m) =>
                          m.id === selectedMarker.id ? { ...m, type: nextType } : m,
                        ),
                      });
                    }}
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {MARKER_TYPES.map((mt) => (
                      <option key={mt} value={mt}>
                        {t.markerTypes[mt]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">Timestamp (sec)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={duration}
                    value={selectedMarker.timeSec}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(duration, Number(e.target.value) || 0));
                      commitState({
                        ...history.present,
                        markers: sortMarkers(
                          history.present.markers.map((m) =>
                            m.id === selectedMarker.id ? { ...m, timeSec: val } : m,
                          ),
                        ),
                      });
                      seekTo(val);
                    }}
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] font-mono text-[#F4F4F5] tabular-nums"
                  />
                </label>

                <label className="flex items-center gap-2 text-[#F4F4F5] pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedMarker.uncertain)}
                    onChange={(e) =>
                      commitState({
                        ...history.present,
                        markers: history.present.markers.map((m) =>
                          m.id === selectedMarker.id
                            ? { ...m, uncertain: e.target.checked }
                            : m,
                        ),
                      })
                    }
                    className="accent-[#D7F85B]"
                  />
                  <span>{t.annotation.uncertainFlag}</span>
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">{t.common.notes}</span>
                  <textarea
                    rows={3}
                    value={selectedMarker.notes ?? ''}
                    onChange={(e) =>
                      commitState({
                        ...history.present,
                        markers: history.present.markers.map((m) =>
                          m.id === selectedMarker.id ? { ...m, notes: e.target.value } : m,
                        ),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>
              </div>
            ) : selectedSegment ? (
              <div className="space-y-3">
                <div className="text-[11px] font-mono text-[#34D399]">
                  CONTENT SEGMENT · {formatShortTime(selectedSegment.startSec)} →{' '}
                  {formatShortTime(selectedSegment.endSec)}
                </div>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">Segment Role</span>
                  <select
                    value={selectedSegment.label}
                    onChange={(e) =>
                      commitState({
                        ...history.present,
                        segments: history.present.segments.map((s) =>
                          s.id === selectedSegment.id
                            ? { ...s, label: e.target.value as ContentSegmentLabel }
                            : s,
                        ),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {SEGMENT_LABELS.map((lb) => (
                      <option key={lb} value={lb}>
                        {t.segmentLabels[lb]}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[#A1A1AA]">Start (s)</span>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      max={selectedSegment.endSec}
                      value={selectedSegment.startSec}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(selectedSegment.endSec - 0.05, Number(e.target.value) || 0));
                        commitState({
                          ...history.present,
                          segments: history.present.segments.map((s) =>
                            s.id === selectedSegment.id ? { ...s, startSec: v } : s,
                          ),
                        });
                      }}
                      className="w-full px-2 py-1.5 rounded bg-[#151518] border border-[#29292E] font-mono text-[#F4F4F5]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[#A1A1AA]">End (s)</span>
                    <input
                      type="number"
                      step="0.05"
                      min={selectedSegment.startSec}
                      max={duration}
                      value={selectedSegment.endSec}
                      onChange={(e) => {
                        const v = Math.min(duration, Math.max(selectedSegment.startSec + 0.05, Number(e.target.value) || 0));
                        commitState({
                          ...history.present,
                          segments: history.present.segments.map((s) =>
                            s.id === selectedSegment.id ? { ...s, endSec: v } : s,
                          ),
                        });
                      }}
                      className="w-full px-2 py-1.5 rounded bg-[#151518] border border-[#29292E] font-mono text-[#F4F4F5]"
                    />
                  </label>
                </div>

                {selectedSegment.label === 'hook' && (
                  <label className="block space-y-1">
                    <span className="text-[#A1A1AA]">Hook Technique (HookNet P2)</span>
                    <select
                      value={selectedSegment.hookTechnique ?? 'unknown'}
                      onChange={(e) =>
                        commitState({
                          ...history.present,
                          segments: history.present.segments.map((s) =>
                            s.id === selectedSegment.id
                              ? { ...s, hookTechnique: e.target.value as HookTechniqueLabel }
                              : s,
                          ),
                        })
                      }
                      className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                    >
                      {HOOK_TECHNIQUES.map((hk) => (
                        <option key={hk} value={hk}>
                          {t.hookTechniques[hk]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">Motion Class (MotionNet P2)</span>
                  <select
                    value={selectedSegment.motionClass ?? 'unknown'}
                    onChange={(e) =>
                      commitState({
                        ...history.present,
                        segments: history.present.segments.map((s) =>
                          s.id === selectedSegment.id
                            ? { ...s, motionClass: e.target.value as MotionClassLabel }
                            : s,
                        ),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {MOTION_CLASSES.map((mc) => (
                      <option key={mc} value={mc}>
                        {t.motionClasses[mc]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">{t.common.notes}</span>
                  <textarea
                    rows={3}
                    value={selectedSegment.notes ?? ''}
                    onChange={(e) =>
                      commitState({
                        ...history.present,
                        segments: history.present.segments.map((s) =>
                          s.id === selectedSegment.id ? { ...s, notes: e.target.value } : s,
                        ),
                      })
                    }
                    className="w-full px-2.5 py-2 rounded bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>
              </div>
            ) : (
              <div className="text-[#A1A1AA] space-y-2">
                <p>Select a marker or segment on the timeline to inspect or edit properties.</p>
                <p className="text-[11px] font-mono">
                  Drag any marker horizontally to adjust its exact timestamp.
                </p>
              </div>
            )}

            {/* Marker & Segment Quick Index */}
            <div className="border-t border-[#29292E] pt-4 space-y-2">
              <div className="text-[11px] font-mono text-[#A1A1AA]">
                HUMAN MARKERS ({humanMarkers.length})
              </div>
              {humanMarkers.length === 0 ? (
                <div className="text-[11px] text-[#A1A1AA]">—</div>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  {humanMarkers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSelectedItem({ kind: 'marker', id: m.id });
                        seekTo(m.timeSec);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between text-left transition-colors ${
                        selectedItem?.kind === 'marker' && selectedItem.id === m.id
                          ? 'bg-[#151518] ring-1 ring-[#D7F85B] text-[#F4F4F5]'
                          : 'hover:bg-[#151518] text-[#A1A1AA]'
                      }`}
                    >
                      <span className="truncate text-[#F4F4F5]">
                        {t.markerTypes[m.type]}
                        {m.uncertain ? ' ?' : ''}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums shrink-0">
                        {formatShortTime(m.timeSec)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#29292E] pt-4 space-y-2">
              <div className="text-[11px] font-mono text-[#A1A1AA]">
                CONTENT SEGMENTS ({history.present.segments.length})
              </div>
              {history.present.segments.length === 0 ? (
                <div className="text-[11px] text-[#A1A1AA]">—</div>
              ) : (
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  {history.present.segments.map((seg) => (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => {
                        setSelectedItem({ kind: 'segment', id: seg.id });
                        seekTo(seg.startSec);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between text-left transition-colors ${
                        selectedItem?.kind === 'segment' && selectedItem.id === seg.id
                          ? 'bg-[#151518] ring-1 ring-[#D7F85B] text-[#F4F4F5]'
                          : 'hover:bg-[#151518] text-[#A1A1AA]'
                      }`}
                    >
                      <span className="truncate text-[#F4F4F5]">{t.segmentLabels[seg.label]}</span>
                      <span className="font-mono text-[11px] tabular-nums shrink-0">
                        {formatShortTime(seg.startSec)}–{formatShortTime(seg.endSec)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
