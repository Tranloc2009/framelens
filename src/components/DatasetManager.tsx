import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Edit3,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Film,
  FolderPlus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnnotationDocument,
  AnnotationStatus,
  DatasetSplit,
  VideoCategory,
  VideoRecord,
} from '../types/lab';
import type { Translations } from '../i18n/translations';
import { detectDatasetLeakage, findDuplicateVideoHashes } from '../lib/evaluation';
import { formatBytes, formatShortTime, serializeDatasetCsv } from '../lib/annotationUtils';
import { downloadJson, downloadText, exportWorkspaceZip } from '../lib/exportImport';

interface DatasetManagerProps {
  videos: VideoRecord[];
  annotations: Record<string, AnnotationDocument>;
  datasetVersionTag: string;
  t: Translations;
  onImportVideoFiles: (files: FileList | File[]) => Promise<void>;
  onTriggerBundleImport: () => void;
  onUpdateVideo: (video: VideoRecord) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onOpenAnnotator: (videoId: string) => void;
  onExportFullZip: () => Promise<void>;
}

const VIDEO_CATEGORIES: VideoCategory[] = [
  'ugc_product_ads',
  'talking_head',
  'cinematic',
  'affiliate',
  'educational',
  'lifestyle',
  'product_demo',
  'motion_graphics',
  'ai_generated',
  'mixed_media',
];

const SPLITS: DatasetSplit[] = ['train', 'val', 'test', 'unassigned'];
const STATUSES: AnnotationStatus[] = ['unlabeled', 'in_progress', 'labeled', 'verified'];

export const DatasetManager: React.FC<DatasetManagerProps> = ({
  videos,
  annotations,
  datasetVersionTag,
  t,
  onImportVideoFiles,
  onTriggerBundleImport,
  onUpdateVideo,
  onDeleteVideo,
  onOpenAnnotator,
  onExportFullZip,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [splitFilter, setSplitFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editingVideo, setEditingVideo] = useState<VideoRecord | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const duplicateHashes = useMemo(() => findDuplicateVideoHashes(videos), [videos]);
  const duplicateVideoIds = useMemo(
    () => new Set(Object.values(duplicateHashes).flat()),
    [duplicateHashes],
  );
  const leakageIssues = useMemo(() => detectDatasetLeakage(videos), [videos]);

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (categoryFilter !== 'all' && v.category !== categoryFilter) return false;
      if (splitFilter !== 'all' && v.split !== splitFilter) return false;
      if (statusFilter !== 'all' && v.annotationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.id.toLowerCase().includes(q) ||
        v.title.toLowerCase().includes(q) ||
        v.fileName.toLowerCase().includes(q) ||
        v.source.toLowerCase().includes(q) ||
        v.notes.toLowerCase().includes(q) ||
        v.sourceGroupId.toLowerCase().includes(q)
      );
    });
  }, [videos, search, categoryFilter, splitFilter, statusFilter]);

  const handleVideoInput = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      await onImportVideoFiles(files);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import video.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportJson = () => {
    downloadJson(
      {
        schemaVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        datasetVersionTag,
        videos,
        annotations,
      },
      `framelens_dataset_${datasetVersionTag}.json`,
    );
  };

  const handleExportCsv = () => {
    const csv = serializeDatasetCsv(videos, annotations);
    downloadText(csv, `framelens_dataset_${datasetVersionTag}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.dataset.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.dataset.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] transition-colors flex items-center gap-2 whitespace-nowrap">
            <FolderPlus className="w-3.5 h-3.5" />
            <span>{importing ? 'Decoding...' : t.dataset.importVideos}</span>
            <input
              type="file"
              accept="video/*"
              multiple
              aria-label={t.dataset.importVideos}
              className="sr-only"
              onChange={(e) => {
                void handleVideoInput(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={onTriggerBundleImport}
            className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.dataset.importBundle}
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={videos.length === 0}
            className="px-3 py-2 rounded-md text-xs font-medium bg-[#151518] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.dataset.exportJson}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={videos.length === 0}
            className="px-3 py-2 rounded-md text-xs font-medium bg-[#151518] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.dataset.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => void onExportFullZip()}
            disabled={videos.length === 0}
            className="px-3 py-2 rounded-md text-xs font-medium bg-[#151518] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {t.dataset.exportZip}
          </button>
        </div>
      </div>

      {/* Compliance & Integrity Alerts */}
      <div className="text-xs text-[#A1A1AA] bg-[#151518] border border-[#29292E] rounded-md px-4 py-2.5 flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#A1A1AA] shrink-0" />
        <span>{t.dataset.privacyNotice}</span>
      </div>

      {importError && (
        <div
          role="alert"
          className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-md px-4 py-2.5 flex items-center justify-between gap-2"
        >
          <span>{importError}</span>
          <button type="button" onClick={() => setImportError(null)} aria-label={t.common.close}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {Object.keys(duplicateHashes).length > 0 && (
        <div
          role="alert"
          className="text-xs text-[#FBBF24] bg-[#FBBF24]/10 border border-[#FBBF24]/30 rounded-md px-4 py-2.5 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {t.dataset.duplicateWarning}: {Object.keys(duplicateHashes).length} group(s) (
            {duplicateVideoIds.size} videos).
          </span>
        </div>
      )}

      {leakageIssues.length > 0 && (
        <div
          role="alert"
          className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-md px-4 py-2.5 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {t.dataset.leakageWarning}:{' '}
            {leakageIssues.map((i) => `${i.key} [${i.splits.join('/')}]`).join('; ')}
          </span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.searchPlaceholder}
            aria-label={t.common.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-md bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5] placeholder:text-[#A1A1AA] focus:border-[#D7F85B] focus:outline-none"
          />
        </div>

        <select
          aria-label={t.dataset.category}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-md bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5]"
        >
          <option value="all">
            {t.dataset.category}: {t.common.all}
          </option>
          {VIDEO_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.categories[c]}
            </option>
          ))}
        </select>

        <select
          aria-label={t.dataset.status}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-md bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5]"
        >
          <option value="all">
            {t.dataset.status}: {t.common.all}
          </option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t.annotationStatuses[s]}
            </option>
          ))}
        </select>

        <select
          aria-label={t.dataset.split}
          value={splitFilter}
          onChange={(e) => setSplitFilter(e.target.value)}
          className="px-3 py-2 rounded-md bg-[#151518] border border-[#29292E] text-xs text-[#F4F4F5]"
        >
          <option value="all">
            {t.dataset.split}: {t.common.all}
          </option>
          {SPLITS.map((sp) => (
            <option key={sp} value={sp}>
              {t.splits[sp]}
            </option>
          ))}
        </select>

        {(search || categoryFilter !== 'all' || splitFilter !== 'all' || statusFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setSplitFilter('all');
              setStatusFilter('all');
            }}
            className="text-xs text-[#A1A1AA] hover:text-[#F4F4F5] px-2 py-1"
          >
            {t.common.resetFilters}
          </button>
        )}
      </div>

      {/* Dropzone & Table */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void handleVideoInput(e.dataTransfer.files);
          }
        }}
        className={`rounded-lg border transition-colors ${
          dragOver ? 'border-[#D7F85B] bg-[#D7F85B]/5' : 'border-[#29292E] bg-[#151518]'
        }`}
      >
        {videos.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Film className="w-8 h-8 text-[#A1A1AA] mx-auto" />
            <h2 className="text-base font-semibold text-[#F4F4F5]">{t.dataset.emptyTitle}</h2>
            <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto leading-relaxed">
              {t.dataset.emptyBody}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <label className="cursor-pointer px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] transition-colors inline-flex items-center gap-2">
                <FolderPlus className="w-3.5 h-3.5" />
                {t.dataset.importVideos}
                <input
                  type="file"
                  accept="video/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    void handleVideoInput(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={onTriggerBundleImport}
                className="px-4 py-2 rounded-md text-xs font-medium bg-[#101012] text-[#F4F4F5] border border-[#29292E] hover:border-[#3F3F46] inline-flex items-center gap-2"
              >
                <FileDown className="w-3.5 h-3.5" />
                {t.dataset.importBundle}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#29292E] text-[11px] font-mono text-[#A1A1AA] bg-[#101012]/60">
                  <th className="py-3 px-4 font-medium">Video</th>
                  <th className="py-3 px-3 font-medium">Specs</th>
                  <th className="py-3 px-3 font-medium">{t.dataset.category}</th>
                  <th className="py-3 px-3 font-medium">{t.dataset.status}</th>
                  <th className="py-3 px-3 font-medium">{t.dataset.split}</th>
                  <th className="py-3 px-3 font-medium">Source / License</th>
                  <th className="py-3 px-4 font-medium text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#29292E] text-xs">
                {filteredVideos.map((video) => {
                  const ann = annotations[video.id];
                  const humanMarkers = (ann?.markers ?? []).filter(
                    (m) => m.provenance === 'human_verified' || m.provenance === 'human_draft',
                  ).length;
                  const segCount = ann?.segments.length ?? 0;
                  const isDupe = duplicateVideoIds.has(video.id);

                  return (
                    <tr
                      key={video.id}
                      className="hover:bg-[#1B1B20] transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[230px]">
                          <div className="w-10 h-14 rounded bg-[#09090B] border border-[#29292E] overflow-hidden shrink-0 flex items-center justify-center">
                            {video.thumbnailDataUrl ? (
                              <img
                                src={video.thumbnailDataUrl}
                                alt={video.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Film className="w-4 h-4 text-[#A1A1AA]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#F4F4F5] truncate max-w-[220px]">
                              {video.title}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-[#A1A1AA] flex items-center gap-1.5">
                              <span>{video.id}</span>
                              {isDupe && (
                                <span className="text-[#FBBF24]">· DUPLICATE</span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#A1A1AA] font-mono tabular-nums">
                              {humanMarkers} cuts · {segCount} segs
                              {!video.hasLocalBlob && ' · metadata-only'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px] text-[#A1A1AA] tabular-nums whitespace-nowrap">
                        <div className="text-[#F4F4F5]">
                          {formatShortTime(video.durationSec)} · {video.aspectRatio}
                        </div>
                        <div className="mt-0.5">
                          {video.width}×{video.height} · {video.fps} fps
                        </div>
                        {video.fileSizeBytes > 0 && (
                          <div className="mt-0.5">{formatBytes(video.fileSizeBytes)}</div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-[#F4F4F5] whitespace-nowrap">
                        {t.categories[video.category]}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            video.annotationStatus === 'verified'
                              ? 'text-[#34D399]'
                              : video.annotationStatus === 'labeled'
                                ? 'text-[#D7F85B]'
                                : video.annotationStatus === 'in_progress'
                                  ? 'text-[#FBBF24]'
                                  : 'text-[#A1A1AA]'
                          }`}
                        >
                          {t.annotationStatuses[video.annotationStatus]}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          aria-label={`Split for ${video.title}`}
                          value={video.split}
                          onChange={(e) =>
                            void onUpdateVideo({
                              ...video,
                              split: e.target.value as DatasetSplit,
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="px-2 py-1 rounded bg-[#09090B] border border-[#29292E] font-mono text-[11px] text-[#F4F4F5]"
                        >
                          {SPLITS.map((sp) => (
                            <option key={sp} value={sp}>
                              {t.splits[sp]}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-3 text-[11px] text-[#A1A1AA]">
                        <div className="text-[#F4F4F5] truncate max-w-[160px]">{video.source}</div>
                        <div className="truncate max-w-[160px]">{video.license}</div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenAnnotator(video.id)}
                            className="px-2.5 py-1.5 rounded bg-[#D7F85B] text-[#09090B] font-semibold text-[11px] hover:bg-[#c8eb4c] transition-colors"
                          >
                            {t.dataset.annotateAction}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingVideo(video)}
                            aria-label={`Edit ${video.title}`}
                            className="p-1.5 rounded border border-[#29292E] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteVideo(video.id)}
                            aria-label={`Delete ${video.title}`}
                            className="p-1.5 rounded border border-[#29292E] text-[#A1A1AA] hover:text-[#EF4444] hover:border-[#EF4444]/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredVideos.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-[#A1A1AA]">
                      {t.common.noData}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Metadata Editor Modal */}
      {editingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.dataset.editMetadata}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="bg-[#151518] border border-[#29292E] rounded-lg w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#29292E] pb-3">
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                {t.dataset.editMetadata} · <span className="font-mono text-xs text-[#A1A1AA]">{editingVideo.id}</span>
              </h2>
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                aria-label={t.common.close}
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onUpdateVideo({
                  ...editingVideo,
                  updatedAt: new Date().toISOString(),
                });
                setEditingVideo(null);
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 block col-span-2">
                  <span className="text-[#A1A1AA]">Title</span>
                  <input
                    type="text"
                    required
                    value={editingVideo.title}
                    onChange={(e) => setEditingVideo({ ...editingVideo, title: e.target.value })}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.category}</span>
                  <select
                    value={editingVideo.category}
                    onChange={(e) =>
                      setEditingVideo({
                        ...editingVideo,
                        category: e.target.value as VideoCategory,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {VIDEO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.categories[c]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.split}</span>
                  <select
                    value={editingVideo.split}
                    onChange={(e) =>
                      setEditingVideo({
                        ...editingVideo,
                        split: e.target.value as DatasetSplit,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {SPLITS.map((sp) => (
                      <option key={sp} value={sp}>
                        {t.splits[sp]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.fps}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max="120"
                    value={editingVideo.fps}
                    onChange={(e) =>
                      setEditingVideo({
                        ...editingVideo,
                        fps: Number(e.target.value) || 30,
                      })
                    }
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.sourceGroup}</span>
                  <input
                    type="text"
                    value={editingVideo.sourceGroupId}
                    onChange={(e) =>
                      setEditingVideo({ ...editingVideo, sourceGroupId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.source}</span>
                  <input
                    type="text"
                    value={editingVideo.source}
                    onChange={(e) => setEditingVideo({ ...editingVideo, source: e.target.value })}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[#A1A1AA]">{t.dataset.license}</span>
                  <input
                    type="text"
                    value={editingVideo.license}
                    onChange={(e) => setEditingVideo({ ...editingVideo, license: e.target.value })}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>

                <label className="space-y-1 block col-span-2">
                  <span className="text-[#A1A1AA]">{t.common.notes}</span>
                  <textarea
                    rows={3}
                    value={editingVideo.notes}
                    onChange={(e) => setEditingVideo({ ...editingVideo, notes: e.target.value })}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-[#29292E] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingVideo(null)}
                  className="px-3.5 py-2 rounded-md border border-[#29292E] text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#D7F85B] text-[#09090B] font-semibold hover:bg-[#c8eb4c]"
                >
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
