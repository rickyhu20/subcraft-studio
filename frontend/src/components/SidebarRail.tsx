import React from 'react';
import {
  Plus,
  Droplet,
  ListOrdered,
  FolderCheck,
  Settings,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { GITHUB_REPO_URL } from '../config';
import { tKey } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import { VideoTask } from '../types/studio';
import { ChatGptSidebarToggleBtn } from './ChatGptSidebarIcon';

function statusMeta(task: VideoTask): { color: string; label: string; pulse?: boolean } {
  switch (task.status) {
    case 'ready_to_preview':
      return { color: 'var(--app-accent)', label: '待预览' };
    case 'completed':
      return { color: '#10B981', label: '已完成' };
    case 'failed':
      return { color: '#EF4444', label: '失败' };
    case 'downloading':
    case 'transcribing':
    case 'translating':
      return { color: '#38BDF8', label: `${task.progress}%`, pulse: true };
    case 'synthesizing':
    case 'queued_synthesize':
      return { color: 'var(--app-accent)', label: `合成 ${task.progress}%`, pulse: true };
    default:
      return { color: 'var(--app-muted)', label: '排队中' };
  }
}

const GitHubSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className="shrink-0"
  >
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
  </svg>
);

export const SidebarRail: React.FC = () => {
  const {
    activeNav,
    selectedTaskId,
    sidebarCollapsed,
    tasks,
    presets,
    profile,
    setActiveNav,
    selectTaskForPreview,
    setSidebarCollapsed,
    setSettingsOpen,
    setDeleteConfirmTask,
  } = useStudioStore();

  const lang = profile?.ui_language || 'zh-CN';
  const activeQueueTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  // ChatGPT-style slim collapsed icon rail (~54px)
  if (sidebarCollapsed) {
    return (
      <aside
        data-testid="left-sidebar-collapsed"
        style={{
          backgroundColor: 'var(--app-rail)',
          borderColor: 'var(--app-border)',
        }}
        className="w-[54px] shrink-0 border-r flex flex-col items-center justify-between py-3 px-1.5 select-none h-full transition-all duration-200"
      >
        <div className="flex flex-col items-center gap-2">
          <ChatGptSidebarToggleBtn
            side="left"
            title={tKey(lang, 'openLeftSidebar')}
            onClick={() => setSidebarCollapsed(false)}
          />

          <div
            style={{ backgroundColor: 'var(--app-border)' }}
            className="w-6 h-px my-0.5"
          />

          <button
            onClick={() => setActiveNav('home')}
            title={tKey(lang, 'newTranslation')}
            style={
              activeNav === 'home'
                ? {
                    backgroundColor: 'var(--app-accent-soft)',
                    color: 'var(--app-accent-text)',
                  }
                : undefined
            }
            className="w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]"
          >
            <Plus size={17} strokeWidth={2.1} />
          </button>

          <button
            onClick={() => setActiveNav('presets')}
            title={tKey(lang, 'presetsLib')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition ${
              activeNav === 'presets'
                ? 'bg-[var(--app-card)] text-[var(--app-text)]'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <Droplet
              size={16}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'presets' ? 'var(--app-accent)' : undefined,
              }}
            />
          </button>

          <button
            onClick={() => setActiveNav('queue')}
            title={tKey(lang, 'batchQueue')}
            className={`relative w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition ${
              activeNav === 'queue'
                ? 'bg-[var(--app-card)] text-[var(--app-text)]'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <ListOrdered
              size={16}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'queue' ? 'var(--app-accent)' : undefined,
              }}
            />
            {activeQueueTasks.length > 0 && (
              <span
                style={{ backgroundColor: 'var(--app-accent)' }}
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full"
              />
            )}
          </button>

          <button
            onClick={() => setActiveNav('exports')}
            title={tKey(lang, 'exportsLib')}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition ${
              activeNav === 'exports'
                ? 'bg-[var(--app-card)] text-[var(--app-text)]'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <FolderCheck
              size={16}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'exports' ? 'var(--app-accent)' : undefined,
              }}
            />
          </button>
        </div>

        <div
          style={{ borderColor: 'var(--app-border)' }}
          className="pt-2.5 border-t flex flex-col items-center gap-1.5 w-full"
        >
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={tKey(lang, 'githubRepo')}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)] transition cursor-pointer no-underline"
          >
            <GitHubSvg size={16} />
          </a>

          <button
            onClick={() => setSettingsOpen(true, 'general')}
            title={tKey(lang, 'settingsEntry')}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)] transition cursor-pointer border-0 bg-transparent"
          >
            <Settings size={16} strokeWidth={1.8} />
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      data-testid="left-sidebar-expanded"
      style={{
        backgroundColor: 'var(--app-rail)',
        borderColor: 'var(--app-border)',
      }}
      className="w-[256px] shrink-0 border-r flex flex-col justify-between p-3 select-none h-full transition-all duration-200"
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Row with ChatGPT-exact Left Sidebar Toggle Button */}
        <div className="flex items-center justify-between px-1.5 pt-0.5 pb-3.5">
          <button
            onClick={() => setActiveNav('home')}
            className="flex items-center gap-2.5 bg-transparent border-0 cursor-pointer text-left p-0"
          >
            <img
              src="/app-icon.png"
              alt="SubCraft Studio"
              className="w-[30px] h-[30px] object-contain shrink-0 drop-shadow-sm"
            />
            <span className="font-semibold text-[15px] tracking-tight text-[var(--app-text)]">
              SubCraft
            </span>
          </button>

          <ChatGptSidebarToggleBtn
            side="left"
            title={tKey(lang, 'closeLeftSidebar')}
            onClick={() => setSidebarCollapsed(true)}
          />
        </div>

        {/* 4 Key Primary Action Buttons */}
        <div className="space-y-1">
          <button
            onClick={() => setActiveNav('home')}
            style={
              activeNav === 'home'
                ? {
                    backgroundColor: 'var(--app-accent-soft)',
                    borderColor: 'var(--app-accent-border)',
                    color: 'var(--app-accent-text)',
                  }
                : { borderColor: 'transparent' }
            }
            className={`w-full flex items-center gap-2.5 px-2.5 py-2.5 rounded-[10px] text-[13px] transition cursor-pointer border text-left ${
              activeNav === 'home'
                ? 'font-semibold'
                : 'bg-transparent text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <Plus size={16} strokeWidth={2.1} />
            <span>{tKey(lang, 'newTranslation')}</span>
          </button>

          <button
            onClick={() => setActiveNav('presets')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] transition cursor-pointer border-0 text-left ${
              activeNav === 'presets'
                ? 'bg-[var(--app-card)] text-[var(--app-text)] font-semibold'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <Droplet
              size={15}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'presets' ? 'var(--app-accent)' : 'var(--app-muted)',
              }}
            />
            <span className="flex-1">{tKey(lang, 'presetsLib')}</span>
            <span className="text-[11px] text-[var(--app-subtle)] mono-num">
              {presets.length}
            </span>
          </button>

          <button
            onClick={() => setActiveNav('queue')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] transition cursor-pointer border-0 text-left ${
              activeNav === 'queue'
                ? 'bg-[var(--app-card)] text-[var(--app-text)] font-semibold'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <ListOrdered
              size={15}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'queue' ? 'var(--app-accent)' : 'var(--app-muted)',
              }}
            />
            <span className="flex-1">{tKey(lang, 'batchQueue')}</span>
            {activeQueueTasks.length > 0 && (
              <span
                style={{
                  backgroundColor: 'var(--app-accent-soft)',
                  color: 'var(--app-accent-text)',
                }}
                className="text-[11px] px-1.5 py-0.5 rounded-full mono-num font-semibold"
              >
                {activeQueueTasks.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveNav('exports')}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] transition cursor-pointer border-0 text-left ${
              activeNav === 'exports'
                ? 'bg-[var(--app-card)] text-[var(--app-text)] font-semibold'
                : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
            }`}
          >
            <FolderCheck
              size={15}
              strokeWidth={1.8}
              style={{
                color: activeNav === 'exports' ? 'var(--app-accent)' : 'var(--app-muted)',
              }}
            />
            <span className="flex-1">{tKey(lang, 'exportsLib')}</span>
            {completedTasks.length > 0 && (
              <span className="text-[11px] text-[var(--app-subtle)] mono-num">
                {completedTasks.length}
              </span>
            )}
          </button>
        </div>

        {/* Grouped Task History */}
        <div className="flex-1 overflow-y-auto mt-3 pr-0.5 space-y-4">
          {tasks.length === 0 ? (
            <div className="px-2.5 py-6 text-xs text-[var(--app-subtle)] leading-relaxed">
              {tKey(lang, 'emptyHistory')}
            </div>
          ) : (
            <>
              {activeQueueTasks.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1.5 text-[11.5px] font-semibold text-[var(--app-subtle)]">
                    {tKey(lang, 'currentQueue')}
                  </div>
                  <div className="space-y-0.5">
                    {activeQueueTasks.map((t) => {
                      const meta = statusMeta(t);
                      const isSel = activeNav === 'preview' && selectedTaskId === t.id;
                      return (
                        <div
                          key={t.id}
                          onClick={() => selectTaskForPreview(t.id)}
                          style={
                            isSel
                              ? {
                                  backgroundColor: 'var(--app-card)',
                                  boxShadow: 'inset 0 0 0 1px var(--app-accent-border)',
                                }
                              : undefined
                          }
                          className={`group flex items-center gap-2 px-2.5 py-2 rounded-[9px] text-xs cursor-pointer transition ${
                            isSel
                              ? 'text-[var(--app-text)] font-medium'
                              : 'text-[var(--app-muted)] hover:bg-[var(--app-card)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${meta.pulse ? 'animate-pulse' : ''}`}
                            style={{ backgroundColor: meta.color }}
                          />
                          <span className="truncate flex-1">{t.title}</span>
                          <span
                            className="text-[11px] mono-num shrink-0"
                            style={{
                              color:
                                t.status === 'ready_to_preview'
                                  ? 'var(--app-accent-text)'
                                  : 'var(--app-muted)',
                            }}
                          >
                            {meta.label}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmTask(t);
                            }}
                            title="移除任务"
                            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[var(--app-muted)] hover:text-red-400 bg-transparent border-0 cursor-pointer transition-opacity shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {completedTasks.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1.5 text-[11.5px] font-semibold text-[var(--app-subtle)]">
                    {tKey(lang, 'recentlyCompleted')}
                  </div>
                  <div className="space-y-0.5">
                    {completedTasks.map((t) => {
                      const isSel = activeNav === 'preview' && selectedTaskId === t.id;
                      return (
                        <div
                          key={t.id}
                          onClick={() => selectTaskForPreview(t.id)}
                          style={
                            isSel
                              ? {
                                  backgroundColor: 'var(--app-card)',
                                  boxShadow: 'inset 0 0 0 1px var(--app-accent-border)',
                                }
                              : undefined
                          }
                          className={`group flex items-center gap-2 px-2.5 py-2 rounded-[9px] text-xs cursor-pointer transition ${
                            isSel
                              ? 'text-[var(--app-text)] font-medium'
                              : 'text-[var(--app-muted)] hover:bg-[var(--app-card)] hover:text-[var(--app-text)]'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full bg-emerald-500/85 shrink-0" />
                          <span className="truncate flex-1">{t.title}</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmTask(t);
                            }}
                            title="移除任务记录"
                            className="hidden group-hover:flex p-0.5 rounded text-[var(--app-muted)] hover:text-red-400 bg-transparent border-0 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom GitHub Open-Source Link & Settings Card */}
      <div
        style={{ borderColor: 'var(--app-border)' }}
        className="pt-2.5 mt-2 border-t space-y-1.5"
      >
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-xs text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)] transition cursor-pointer no-underline"
        >
          <GitHubSvg size={15} />
          <span className="flex-1 font-medium">{tKey(lang, 'githubRepo')}</span>
          <ExternalLink size={13} className="opacity-65 shrink-0" />
        </a>

        <button
          onClick={() => setSettingsOpen(true, 'general')}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-xs text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)] transition cursor-pointer border-0 bg-transparent text-left"
        >
          <Settings size={15} strokeWidth={1.8} className="shrink-0" />
          <span className="flex-1 font-medium text-[var(--app-text)]">
            {tKey(lang, 'settingsEntry')}
          </span>
        </button>
      </div>
    </aside>
  );
};
