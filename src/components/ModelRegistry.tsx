import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  FileUp,
  Layers,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { ModelLifecycleStatus, ModelRegistryEntry } from '../types/lab';
import type { Translations } from '../i18n/translations';
import { formatBytes } from '../lib/annotationUtils';
import {
  downloadJson,
  downloadText,
  generateCodexIntegrationGuide,
} from '../lib/exportImport';

interface ModelRegistryProps {
  models: ModelRegistryEntry[];
  t: Translations;
  onImportManifestFile: (file: File) => Promise<void>;
  onUpdateStatus: (modelId: string, status: ModelLifecycleStatus) => Promise<void>;
  onRollbackToModel: (modelId: string) => Promise<void>;
  onDeleteModel: (modelId: string) => Promise<void>;
}

const LIFECYCLE_STATUSES: ModelLifecycleStatus[] = [
  'experimental',
  'candidate',
  'validated',
  'approved',
  'rejected',
  'archived',
];

export const ModelRegistry: React.FC<ModelRegistryProps> = ({
  models,
  t,
  onImportManifestFile,
  onUpdateStatus,
  onRollbackToModel,
  onDeleteModel,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(models[0]?.id ?? null);
  const [compareIds, setCompareIds] = useState<[string, string]>(['', '']);
  const [showCompare, setShowCompare] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedModel = useMemo(
    () => models.find((m) => m.id === selectedId) ?? models[0] ?? null,
    [models, selectedId],
  );

  const compareA = models.find((m) => m.id === compareIds[0]) ?? models[0] ?? null;
  const compareB = models.find((m) => m.id === compareIds[1]) ?? models[1] ?? null;

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.registry.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.registry.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {models.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setCompareIds([models[0].id, models[1].id]);
                setShowCompare((s) => !s);
              }}
              className="px-3.5 py-2 rounded-md text-xs font-medium bg-[#151518] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#D7F85B]" />
              {t.registry.compareVersions}
            </button>
          )}
          <label className="cursor-pointer px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] flex items-center gap-1.5 whitespace-nowrap">
            <FileUp className="w-3.5 h-3.5" />
            {t.registry.importManifest}
            <input
              type="file"
              accept=".json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setErrorMsg(null);
                  void onImportManifestFile(file).catch((err) =>
                    setErrorMsg(err instanceof Error ? err.message : 'Invalid manifest JSON.'),
                  );
                }
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* No Auto-Production Notice */}
      <div className="bg-[#151518] border border-[#29292E] rounded-md px-4 py-2.5 text-xs text-[#A1A1AA] flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0" />
        <span>{t.registry.noAutoProdNotice}</span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-md px-4 py-2.5"
        >
          {errorMsg}
        </div>
      )}

      {/* Side-by-side Version Comparison */}
      {showCompare && compareA && compareB && (
        <section className="bg-[#151518] border border-[#D7F85B]/40 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.registry.compareVersions}</h2>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={compareA.id}
                onChange={(e) => setCompareIds([e.target.value, compareB.id])}
                className="px-2.5 py-1.5 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} v{m.version}
                  </option>
                ))}
              </select>
              <span className="text-[#A1A1AA]">vs</span>
              <select
                value={compareB.id}
                onChange={(e) => setCompareIds([compareA.id, e.target.value])}
                className="px-2.5 py-1.5 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} v{m.version}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <table className="w-full text-left text-xs font-mono tabular-nums border-collapse">
            <thead>
              <tr className="border-b border-[#29292E] text-[#A1A1AA]">
                <th className="py-2">Attribute</th>
                <th className="py-2">{compareA.name} v{compareA.version}</th>
                <th className="py-2">{compareB.name} v{compareB.version}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#29292E]">
              <tr>
                <td className="py-2 font-sans text-[#A1A1AA]">Status</td>
                <td className="py-2 text-[#F4F4F5]">{compareA.status}</td>
                <td className="py-2 text-[#F4F4F5]">{compareB.status}</td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-[#A1A1AA]">F1 / Precision / Recall</td>
                <td className="py-2 text-[#D7F85B]">
                  {(compareA.evaluationSummary.f1 * 100).toFixed(2)}% /{' '}
                  {(compareA.evaluationSummary.precision * 100).toFixed(2)}% /{' '}
                  {(compareA.evaluationSummary.recall * 100).toFixed(2)}%
                </td>
                <td className="py-2 text-[#D7F85B]">
                  {(compareB.evaluationSummary.f1 * 100).toFixed(2)}% /{' '}
                  {(compareB.evaluationSummary.precision * 100).toFixed(2)}% /{' '}
                  {(compareB.evaluationSummary.recall * 100).toFixed(2)}%
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-[#A1A1AA]">Mean Timestamp Error</td>
                <td className="py-2 text-[#F4F4F5]">
                  {compareA.evaluationSummary.meanTimestampErrorMs != null
                    ? `${compareA.evaluationSummary.meanTimestampErrorMs.toFixed(1)} ms`
                    : '—'}
                </td>
                <td className="py-2 text-[#F4F4F5]">
                  {compareB.evaluationSummary.meanTimestampErrorMs != null
                    ? `${compareB.evaluationSummary.meanTimestampErrorMs.toFixed(1)} ms`
                    : '—'}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-sans text-[#A1A1AA]">ONNX Parity</td>
                <td className="py-2 text-[#F4F4F5]">
                  {compareA.manifest.onnxParity
                    ? `${compareA.manifest.onnxParity.verified ? 'PASS' : 'FAIL'} (maxΔ ${compareA.manifest.onnxParity.maxAbsDiff})`
                    : t.common.notVerified}
                </td>
                <td className="py-2 text-[#F4F4F5]">
                  {compareB.manifest.onnxParity
                    ? `${compareB.manifest.onnxParity.verified ? 'PASS' : 'FAIL'} (maxΔ ${compareB.manifest.onnxParity.maxAbsDiff})`
                    : t.common.notVerified}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {models.length === 0 ? (
        <div className="bg-[#151518] border border-[#29292E] rounded-lg p-12 text-center space-y-2.5">
          <Layers className="w-8 h-8 text-[#A1A1AA] mx-auto" />
          <h2 className="text-base font-semibold text-[#F4F4F5]">{t.registry.emptyTitle}</h2>
          <p className="text-xs text-[#A1A1AA] max-w-lg mx-auto leading-relaxed">
            {t.registry.emptyBody}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Model List */}
          <div className="xl:col-span-7 bg-[#151518] border border-[#29292E] rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#29292E] bg-[#101012]/60 font-mono text-[11px] text-[#A1A1AA]">
                  <th className="py-3 px-4">Model / Version</th>
                  <th className="py-3 px-3">F1 ({t.splits.val}/test)</th>
                  <th className="py-3 px-3">{t.registry.status}</th>
                  <th className="py-3 px-3">{t.registry.onnxParity}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#29292E]">
                {models.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedId(m.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedModel?.id === m.id ? 'bg-[#1B1B20]' : 'hover:bg-[#1B1B20]/60'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#F4F4F5]">
                        {m.name}{' '}
                        <span className="font-mono text-[#D7F85B]">v{m.version}</span>
                      </div>
                      <div className="font-mono text-[11px] text-[#A1A1AA] mt-0.5">
                        {m.task} · ds:{m.datasetVersion} · {formatBytes(m.modelSizeBytes)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#F4F4F5]">
                      {(m.evaluationSummary.f1 * 100).toFixed(2)}%
                    </td>
                    <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Deployment status for ${m.name} v${m.version}`}
                        value={m.status}
                        onChange={(e) =>
                          void onUpdateStatus(m.id, e.target.value as ModelLifecycleStatus)
                        }
                        className={`px-2 py-1 rounded bg-[#09090B] border border-[#29292E] font-mono text-[11px] ${
                          m.status === 'approved'
                            ? 'text-[#34D399]'
                            : m.status === 'rejected'
                              ? 'text-[#EF4444]'
                              : 'text-[#F4F4F5]'
                        }`}
                      >
                        {LIFECYCLE_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {t.modelStatuses[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">
                      {m.manifest.onnxParity?.verified ? (
                        <span className="text-[#34D399] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Δ {m.manifest.onnxParity.maxAbsDiff}
                        </span>
                      ) : (
                        <span className="text-[#FBBF24]">{t.common.notVerified}</span>
                      )}
                    </td>
                    <td
                      className="py-3 px-4 text-right whitespace-nowrap space-x-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {m.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void onRollbackToModel(m.id)}
                          title={t.registry.rollback}
                          className="px-2 py-1 rounded border border-[#29292E] text-[11px] text-[#F4F4F5] hover:border-[#D7F85B] inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Rollback
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeleteModel(m.id)}
                        aria-label={`Delete model ${m.name} v${m.version}`}
                        className="p-1.5 rounded border border-[#29292E] text-[#A1A1AA] hover:text-[#EF4444]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Selected Model Manifest & Export Inspector */}
          {selectedModel && (
            <div className="xl:col-span-5 bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-[#29292E] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    {selectedModel.name} <span className="font-mono text-[#D7F85B]">v{selectedModel.version}</span>
                  </h2>
                  <div className="font-mono text-[11px] text-[#A1A1AA] mt-0.5">
                    {selectedModel.onnxFileName ?? selectedModel.modelFileName} · {selectedModel.license}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 font-mono tabular-nums">
                <div className="bg-[#09090B] border border-[#29292E] rounded p-2.5">
                  <div className="text-[10px] text-[#A1A1AA]">PRECISION</div>
                  <div className="text-base font-semibold text-[#F4F4F5] mt-0.5">
                    {(selectedModel.evaluationSummary.precision * 100).toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#09090B] border border-[#29292E] rounded p-2.5">
                  <div className="text-[10px] text-[#A1A1AA]">RECALL</div>
                  <div className="text-base font-semibold text-[#F4F4F5] mt-0.5">
                    {(selectedModel.evaluationSummary.recall * 100).toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#09090B] border border-[#29292E] rounded p-2.5">
                  <div className="text-[10px] text-[#A1A1AA]">F1 SCORE</div>
                  <div className="text-base font-semibold text-[#D7F85B] mt-0.5">
                    {(selectedModel.evaluationSummary.f1 * 100).toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-mono text-[#A1A1AA]">MANIFEST SCHEMA</div>
                <pre className="bg-[#09090B] border border-[#29292E] rounded p-3 font-mono text-[11px] text-[#A1A1AA] max-h-56 overflow-y-auto">
                  {JSON.stringify(selectedModel.manifest, null, 2)}
                </pre>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-mono text-[#A1A1AA]">
                  {t.registry.dependencies.toUpperCase()}
                </div>
                <div className="font-mono text-[11px] text-[#F4F4F5]">
                  {selectedModel.dependencies.join(' · ')}
                </div>
              </div>

              <div className="pt-2 border-t border-[#29292E] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadJson(
                      selectedModel.manifest,
                      `${selectedModel.name}_v${selectedModel.version}_manifest.json`,
                    )
                  }
                  className="px-3 py-2 rounded-md bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#D7F85B] flex items-center gap-1.5"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#D7F85B]" />
                  {t.registry.exportManifest}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadText(
                      generateCodexIntegrationGuide(selectedModel),
                      `${selectedModel.name}_v${selectedModel.version}_codex_integration.md`,
                      'text/markdown;charset=utf-8',
                    )
                  }
                  className="px-3 py-2 rounded-md bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#D7F85B] flex items-center gap-1.5"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#34D399]" />
                  {t.registry.exportIntegration}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadJson(
                      selectedModel.trainingConfig,
                      `${selectedModel.name}_v${selectedModel.version}_config.json`,
                    )
                  }
                  className="px-3 py-2 rounded-md bg-[#101012] border border-[#29292E] text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Config JSON
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
