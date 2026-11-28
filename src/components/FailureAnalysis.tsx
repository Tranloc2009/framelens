import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ExternalLink,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { FailureCase, FailureCategory, VideoRecord } from '../types/lab';
import type { Translations } from '../i18n/translations';
import { formatShortTime } from '../lib/annotationUtils';

interface FailureAnalysisProps {
  failures: FailureCase[];
  videos: VideoRecord[];
  t: Translations;
  onAddFailure: (failure: FailureCase) => Promise<void>;
  onToggleQueue: (failure: FailureCase) => Promise<void>;
  onDeleteFailure: (id: string) => Promise<void>;
  onJumpToVideoTime: (videoId: string, timeSec: number) => void;
}

const FAILURE_CATEGORIES: FailureCategory[] = [
  'false_cut_camera_motion',
  'false_cut_lighting',
  'missed_cut',
  'wrong_scene_class',
  'wrong_ocr',
  'wrong_transition',
  'wrong_hook_class',
  'timestamp_error',
];

export const FailureAnalysis: React.FC<FailureAnalysisProps> = ({
  failures,
  videos,
  t,
  onAddFailure,
  onToggleQueue,
  onDeleteFailure,
  onJumpToVideoTime,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [queuedOnly, setQueuedOnly] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newVideoId, setNewVideoId] = useState(videos[0]?.id ?? '');
  const [newTimeSec, setNewTimeSec] = useState(0);
  const [newCategory, setNewCategory] = useState<FailureCategory>('false_cut_camera_motion');
  const [newPredicted, setNewPredicted] = useState('hard_cut');
  const [newGroundTruth, setNewGroundTruth] = useState('camera_movement');
  const [newNotes, setNewNotes] = useState('');

  const videoMap = useMemo(() => {
    const map: Record<string, VideoRecord> = {};
    for (const v of videos) map[v.id] = v;
    return map;
  }, [videos]);

  const filtered = useMemo(() => {
    return failures.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (queuedOnly && !f.queuedForNextDataset) return false;
      return true;
    });
  }, [failures, categoryFilter, queuedOnly]);

  const queuedCount = failures.filter((f) => f.queuedForNextDataset).length;

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.failures.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.failures.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewVideoId(videos[0]?.id ?? '');
            setShowAddModal(true);
          }}
          disabled={videos.length === 0}
          className="px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] disabled:opacity-40 flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.failures.addFailure}
        </button>
      </div>

      {/* Immutable Ground Truth Safeguard */}
      <div className="bg-[#151518] border border-[#29292E] rounded-md px-4 py-2.5 text-xs text-[#A1A1AA] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#34D399] shrink-0" />
          <span>{t.failures.groundTruthImmutable}</span>
        </div>
        <span className="font-mono text-[11px] text-[#F4F4F5] shrink-0 tabular-nums">
          {t.failures.queuedCount}: {queuedCount}
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <select
          aria-label="Filter failure category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-md bg-[#151518] border border-[#29292E] text-[#F4F4F5]"
        >
          <option value="all">Category: {t.common.all}</option>
          {FAILURE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t.failureCategories[c]}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-[#F4F4F5] cursor-pointer px-3 py-2 rounded-md bg-[#151518] border border-[#29292E]">
          <input
            type="checkbox"
            checked={queuedOnly}
            onChange={(e) => setQueuedOnly(e.target.checked)}
            className="accent-[#D7F85B]"
          />
          <span>{t.failures.queuedLabel}</span>
        </label>
      </div>

      {/* Failures Table */}
      <div className="bg-[#151518] border border-[#29292E] rounded-lg overflow-hidden">
        {failures.length === 0 ? (
          <div className="p-12 text-center space-y-2.5">
            <AlertTriangle className="w-8 h-8 text-[#A1A1AA] mx-auto" />
            <h2 className="text-base font-semibold text-[#F4F4F5]">{t.failures.emptyTitle}</h2>
            <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto leading-relaxed">
              {t.failures.emptyBody}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#29292E] bg-[#101012]/60 font-mono text-[11px] text-[#A1A1AA]">
                  <th className="py-3 px-4">Failure Category</th>
                  <th className="py-3 px-3">{t.failures.evidence}</th>
                  <th className="py-3 px-3">{t.failures.timecode}</th>
                  <th className="py-3 px-3">{t.failures.predicted}</th>
                  <th className="py-3 px-3">{t.failures.groundTruth}</th>
                  <th className="py-3 px-3">Next Iteration</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#29292E]">
                {filtered.map((item) => {
                  const vid = videoMap[item.videoId];
                  return (
                    <tr key={item.id} className="hover:bg-[#1B1B20]">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#F4F4F5]">
                          {t.failureCategories[item.category]}
                        </div>
                        {item.notes && (
                          <div className="text-[11px] text-[#A1A1AA] mt-0.5 max-w-xs truncate">
                            {item.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#F4F4F5]">{vid?.title ?? item.videoId}</div>
                        <div className="font-mono text-[11px] text-[#A1A1AA]">{item.videoId}</div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-[#D7F85B]">
                        {formatShortTime(item.timeSec)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#FBBF24]">{item.predictedLabel}</td>
                      <td className="py-3 px-3 font-mono text-[#34D399]">{item.groundTruthLabel}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => void onToggleQueue(item)}
                          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                            item.queuedForNextDataset ? 'text-[#D7F85B]' : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {item.queuedForNextDataset ? (
                            <CheckSquare className="w-3.5 h-3.5" />
                          ) : (
                            <Square className="w-3.5 h-3.5" />
                          )}
                          {item.queuedForNextDataset
                            ? t.failures.queuedLabel
                            : t.failures.queueForNextDataset}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => onJumpToVideoTime(item.videoId, item.timeSec)}
                          className="px-2.5 py-1 rounded bg-[#101012] border border-[#29292E] text-[11px] text-[#F4F4F5] hover:border-[#D7F85B] inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3 text-[#D7F85B]" />
                          {t.common.openInStudio}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteFailure(item.id)}
                          aria-label={`Delete failure ${item.id}`}
                          className="p-1.5 rounded border border-[#29292E] text-[#A1A1AA] hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Failure Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.failures.addFailure}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div className="bg-[#151518] border border-[#29292E] rounded-lg w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#29292E] pb-3">
              <h2 className="text-base font-semibold text-[#F4F4F5]">{t.failures.addFailure}</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label={t.common.close}
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newVideoId) return;
                const item: FailureCase = {
                  id: `fail_${Date.now().toString(36)}`,
                  videoId: newVideoId,
                  timeSec: Number(newTimeSec) || 0,
                  category: newCategory,
                  predictedLabel: newPredicted.trim() || 'unknown',
                  groundTruthLabel: newGroundTruth.trim() || 'unknown',
                  notes: newNotes.trim(),
                  queuedForNextDataset: true,
                  createdAt: new Date().toISOString(),
                };
                void onAddFailure(item);
                setShowAddModal(false);
                setNewNotes('');
              }}
              className="space-y-3 text-xs"
            >
              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">Video</span>
                <select
                  required
                  value={newVideoId}
                  onChange={(e) => setNewVideoId(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                >
                  {videos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({v.id})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">Category</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as FailureCategory)}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                  >
                    {FAILURE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.failureCategories[c]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">{t.failures.timecode} (sec)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={newTimeSec}
                    onChange={(e) => setNewTimeSec(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">{t.failures.predicted}</span>
                  <input
                    type="text"
                    required
                    value={newPredicted}
                    onChange={(e) => setNewPredicted(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#A1A1AA]">{t.failures.groundTruth}</span>
                  <input
                    type="text"
                    required
                    value={newGroundTruth}
                    onChange={(e) => setNewGroundTruth(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[#A1A1AA]">{t.common.notes}</span>
                <textarea
                  rows={3}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
                />
              </label>

              <div className="pt-3 border-t border-[#29292E] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-md border border-[#29292E] text-[#A1A1AA]"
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
