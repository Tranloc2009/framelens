import React, { useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Cpu,
  Download,
  FileUp,
  RefreshCw,
  Shield,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { LabSettings, Language, WorkerConnectionState } from '../types/lab';
import type { Translations } from '../i18n/translations';
import { WORKER_SOURCE_FILES } from '../lib/workerBundle';
import { exportLocalWorkerZip } from '../lib/exportImport';
import { validateLocalWorkerUrl } from '../lib/workerClient';

interface SettingsViewProps {
  settings: LabSettings;
  workerToken: string;
  workerState: WorkerConnectionState;
  t: Translations;
  onUpdateSettings: (next: LabSettings) => Promise<void>;
  onChangeWorkerToken: (token: string) => void;
  onTestWorkerConnection: () => Promise<void>;
  onExportFullWorkspace: () => Promise<void>;
  onTriggerBundleImport: () => void;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  workerToken,
  workerState,
  t,
  onUpdateSettings,
  onChangeWorkerToken,
  onTestWorkerConnection,
  onExportFullWorkspace,
  onTriggerBundleImport,
  onClearAllData,
}) => {
  const [urlInput, setUrlInput] = useState(settings.workerUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [activeFilePath, setActiveFilePath] = useState(WORKER_SOURCE_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const activeFile =
    WORKER_SOURCE_FILES.find((f) => f.path === activeFilePath) ?? WORKER_SOURCE_FILES[0];

  const handleSaveWorkerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateLocalWorkerUrl(urlInput);
    if (!check.valid) {
      setUrlError(check.error ?? 'Invalid localhost URL');
      return;
    }
    setUrlError(null);
    await onUpdateSettings({ ...settings, workerUrl: check.normalized });
    await onTestWorkerConnection();
  };

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard unavailable in headless context
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-8 py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#29292E] pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
            {t.settings.title}
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">{t.settings.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => void exportLocalWorkerZip()}
          className="px-4 py-2 rounded-md text-xs font-semibold bg-[#D7F85B] text-[#09090B] hover:bg-[#c8eb4c] flex items-center gap-2 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          {t.worker.downloadBundle}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Local Worker Connection */}
        <section className="lg:col-span-7 bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.settings.workerSection}</h2>
            <span
              className={`font-mono text-xs flex items-center gap-1.5 ${
                workerState.connected ? 'text-[#34D399]' : 'text-[#FBBF24]'
              }`}
            >
              {workerState.connected ? (
                <>
                  <Wifi className="w-3.5 h-3.5" /> {t.worker.onlineLabel}
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" /> {t.worker.offlineLabel}
                </>
              )}
            </span>
          </div>

          <form onSubmit={(e) => void handleSaveWorkerUrl(e)} className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#A1A1AA]">{t.settings.workerUrlLabel}</span>
              <input
                type="url"
                required
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="http://127.0.0.1:8765"
                className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#A1A1AA]">{t.settings.workerTokenLabel}</span>
              <input
                type="password"
                value={workerToken}
                onChange={(e) => onChangeWorkerToken(e.target.value)}
                placeholder="Paste FRAMELENS_WORKER_TOKEN from start-worker.bat"
                className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
              />
              <span className="text-[11px] text-[#A1A1AA] block">{t.settings.workerTokenHint}</span>
            </label>

            {urlError && <div className="text-[#EF4444]">{urlError}</div>}
            {workerState.error && !workerState.connected && (
              <div className="font-mono text-[11px] text-[#FBBF24]">{workerState.error}</div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={workerState.checking}
                className="px-4 py-2 rounded-md bg-[#D7F85B] text-[#09090B] font-semibold hover:bg-[#c8eb4c] disabled:opacity-45 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${workerState.checking ? 'animate-spin' : ''}`} />
                {workerState.checking ? t.worker.checkingLabel : t.worker.testConnection}
              </button>
              <span className="text-[11px] text-[#A1A1AA]">{t.worker.localhostOnlyNote}</span>
            </div>
          </form>

          {/* Language & Defaults */}
          <div className="border-t border-[#29292E] pt-4 grid grid-cols-3 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="text-[#A1A1AA]">{t.settings.languageLabel}</span>
              <select
                value={settings.language}
                onChange={(e) =>
                  void onUpdateSettings({ ...settings, language: e.target.value as Language })
                }
                className="w-full px-2.5 py-2 rounded bg-[#09090B] border border-[#29292E] text-[#F4F4F5]"
              >
                <option value="vi">Tiếng Việt (VI)</option>
                <option value="en">English (EN)</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[#A1A1AA]">Default Tolerance (ms)</span>
              <input
                type="number"
                min={20}
                max={2000}
                value={settings.defaultToleranceMs}
                onChange={(e) =>
                  void onUpdateSettings({
                    ...settings,
                    defaultToleranceMs: Number(e.target.value) || 150,
                  })
                }
                className="w-full px-2.5 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#A1A1AA]">Dataset Version Tag</span>
              <input
                type="text"
                value={settings.datasetVersionTag}
                onChange={(e) =>
                  void onUpdateSettings({
                    ...settings,
                    datasetVersionTag: e.target.value || 'v0.1.0',
                  })
                }
                className="w-full px-2.5 py-2 rounded bg-[#09090B] border border-[#29292E] font-mono text-[#F4F4F5]"
              />
            </label>
          </div>
        </section>

        {/* Security & Hardware Optimization Profile */}
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#34D399]" />
              {t.settings.securitySection}
            </h2>
            <ul className="space-y-1.5 text-[#A1A1AA] list-disc pl-4 leading-relaxed">
              <li>Localhost-only worker binding (<code className="font-mono text-[#F4F4F5]">127.0.0.1:8765</code>).</li>
              <li>Bearer token authentication kept strictly in session memory; never written to <code className="font-mono">localStorage</code>.</li>
              <li>Strict <code className="font-mono">Path.resolve()</code> workspace confinement; zero arbitrary shell commands.</li>
              <li>No external Gemini/AI API calls; videos remain in browser IndexedDB or local Windows workspace.</li>
              <li>Never loads untrusted pickle artifacts; ONNX Runtime numerical parity verified before approval.</li>
            </ul>
          </div>

          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold text-[#F4F4F5] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#D7F85B]" />
              {t.settings.hardwareProfile}
            </h2>
            <div className="font-mono text-[11px] text-[#F4F4F5]">
              Intel Core i5-12400F · NVIDIA RTX 3050 6GB · 16GB RAM · Windows
            </div>
            <p className="text-[#A1A1AA] leading-relaxed">
              CutNet prioritizes CPU-first Scikit-learn training with 15fps streaming OpenCV decoding (160×284 for 9:16),{' '}
              <code className="font-mono text-[#F4F4F5]">.npz</code> disk feature caching, and bounded threads (
              <code className="font-mono text-[#F4F4F5]">OMP_NUM_THREADS=6</code>) so 16GB RAM is never exhausted.
            </p>
          </div>

          {/* IndexedDB Workspace Storage */}
          <div className="bg-[#151518] border border-[#29292E] rounded-lg p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">{t.settings.storageSection}</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onExportFullWorkspace()}
                className="px-3 py-2 rounded-md bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5"
              >
                <Archive className="w-3.5 h-3.5 text-[#D7F85B]" />
                {t.settings.exportFullBackup}
              </button>
              <button
                type="button"
                onClick={onTriggerBundleImport}
                className="px-3 py-2 rounded-md bg-[#101012] border border-[#29292E] text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5"
              >
                <FileUp className="w-3.5 h-3.5 text-[#A1A1AA]" />
                {t.settings.importFullBackup}
              </button>
            </div>
            <div className="pt-2 border-t border-[#29292E]">
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="text-[#EF4444] hover:underline flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.settings.clearAllData}
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="text-[#EF4444]">{t.settings.clearConfirmText}</div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void onClearAllData();
                        setConfirmClear(false);
                      }}
                      className="px-3 py-1.5 rounded bg-[#EF4444] text-white font-semibold"
                    >
                      {t.common.confirm}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="px-3 py-1.5 rounded border border-[#29292E] text-[#A1A1AA]"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Inspectable & Downloadable Python Local Worker Source Files */}
      <section className="bg-[#151518] border border-[#29292E] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#29292E] flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">
            {t.settings.workerFilesSection}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyFile()}
              className="px-3 py-1.5 rounded bg-[#101012] border border-[#29292E] text-xs text-[#F4F4F5] hover:border-[#3F3F46] flex items-center gap-1.5"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#34D399]" />
                  {t.common.copied}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />
                  {t.common.copy}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void exportLocalWorkerZip()}
              className="px-3 py-1.5 rounded bg-[#D7F85B] text-[#09090B] text-xs font-semibold hover:bg-[#c8eb4c] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download All (.zip)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#29292E] bg-[#101012] p-2 space-y-1">
            {WORKER_SOURCE_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setActiveFilePath(file.path)}
                className={`w-full text-left px-3 py-2 rounded font-mono text-xs transition-colors ${
                  activeFile.path === file.path
                    ? 'bg-[#151518] text-[#D7F85B] ring-1 ring-[#29292E]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {file.path}
              </button>
            ))}
          </div>
          <div className="lg:col-span-9 bg-[#09090B] p-4 overflow-x-auto">
            <pre className="font-mono text-[11px] text-[#E4E4E7] max-h-[420px] overflow-y-auto leading-relaxed">
              {activeFile.content}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
