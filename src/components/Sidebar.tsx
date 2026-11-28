import React from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  Film,
  FlaskConical,
  Layers,
  Settings,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { Language, NavSection, WorkerConnectionState } from '../types/lab';
import type { Translations } from '../i18n/translations';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  language: Language;
  onToggleLanguage: (lang: Language) => void;
  workerState: WorkerConnectionState;
  t: Translations;
  counts: {
    videos: number;
    failures: number;
    models: number;
    activeJobs: number;
  };
}

const NAV_ITEMS: Array<{ id: NavSection; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', icon: Activity },
  { id: 'dataset', icon: Database },
  { id: 'annotation', icon: Film },
  { id: 'training', icon: Cpu },
  { id: 'evaluation', icon: FlaskConical },
  { id: 'registry', icon: Layers },
  { id: 'failures', icon: AlertTriangle },
  { id: 'settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  language,
  onToggleLanguage,
  workerState,
  t,
  counts,
}) => {
  return (
    <aside
      aria-label="Primary Navigation"
      className="w-[248px] shrink-0 bg-[#101012] border-r border-[#29292E] flex flex-col h-full select-none"
    >
      {/* Brand header */}
      <div className="px-5 py-5 border-b border-[#29292E]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded bg-[#D7F85B] text-[#09090B] flex items-center justify-center font-mono text-xs font-bold shrink-0">
            FL
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight text-[#F4F4F5] truncate">
              {t.appName}
            </div>
            <div className="text-[11px] text-[#A1A1AA] truncate font-mono">
              v1.0 · Short-Form Lab
            </div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map(({ id, icon: Icon }) => {
          const isActive = activeSection === id;
          let countHint: number | null = null;
          if (id === 'dataset' && counts.videos > 0) countHint = counts.videos;
          if (id === 'failures' && counts.failures > 0) countHint = counts.failures;
          if (id === 'registry' && counts.models > 0) countHint = counts.models;
          if (id === 'training' && counts.activeJobs > 0) countHint = counts.activeJobs;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectSection(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-[13px] font-medium transition-colors text-left ${
                isActive
                  ? 'bg-[#151518] text-[#F4F4F5] ring-1 ring-inset ring-[#29292E]'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#151518]/60'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#D7F85B]' : 'text-[#A1A1AA]'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{t.nav[id]}</span>
              </span>
              {countHint !== null && (
                <span className="font-mono text-[11px] tabular-nums text-[#A1A1AA] shrink-0">
                  {countHint}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Worker Connection State & Language Switcher */}
      <div className="p-4 border-t border-[#29292E] space-y-3">
        <button
          type="button"
          onClick={() => onSelectSection('settings')}
          className="w-full text-left px-3 py-2.5 rounded-md bg-[#151518] border border-[#29292E] hover:border-[#3F3F46] transition-colors"
        >
          <div className="flex items-start gap-2 text-[11px] font-medium leading-snug">
            {workerState.connected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span className="text-[#34D399]">{t.worker.onlineLabel}</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
                <span className="text-[#FBBF24]">{t.worker.offlineLabel}</span>
              </>
            )}
          </div>
          <div className="mt-1 pl-5 font-mono text-[11px] text-[#A1A1AA] truncate">
            {workerState.baseUrl}
          </div>
        </button>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#A1A1AA]">{t.settings.languageLabel}</span>
          <div
            role="group"
            aria-label={t.settings.languageLabel}
            className="inline-flex rounded-md bg-[#151518] border border-[#29292E] p-0.5"
          >
            <button
              type="button"
              onClick={() => onToggleLanguage('vi')}
              className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                language === 'vi'
                  ? 'bg-[#D7F85B] text-[#09090B] font-semibold'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              VI
            </button>
            <button
              type="button"
              onClick={() => onToggleLanguage('en')}
              className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                language === 'en'
                  ? 'bg-[#D7F85B] text-[#09090B] font-semibold'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
