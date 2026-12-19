import { create } from 'zustand';
import {
  ActiveNav,
  ExportOptions,
  InspectorTab,
  SettingsTab,
  StyleConfig,
  StylePreset,
  SubtitleCue,
  SystemHealth,
  ToastItem,
  VideoTask,
  WorkspaceProfile,
} from '../types/studio';
import { applyThemeTokensToDOM } from '../i18n/translations';

interface UndoSnapshot {
  taskId: string;
  style_config: StyleConfig;
  cues: SubtitleCue[];
}

interface StudioState {
  activeNav: ActiveNav;
  selectedTaskId: string | null;
  sidebarCollapsed: boolean;
  inspectorCollapsed: boolean;
  inspectorTab: InspectorTab;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  deleteConfirmTask: VideoTask | null;
  activeGuideMetric: 'gap' | 'bottom' | null;

  tasks: VideoTask[];
  presets: StylePreset[];
  profile: WorkspaceProfile | null;
  health: SystemHealth | null;
  toasts: ToastItem[];
  undoStack: UndoSnapshot[];

  // Seek bridge between SubtitleEditor / Keyboard shortcuts and HTML5 <video>
  seekRequest: { timeSec: number; nonce: number } | null;
  currentVideoTimeMs: number;

  setActiveNav: (nav: ActiveNav) => void;
  selectTaskForPreview: (taskId: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setInspectorCollapsed: (collapsed: boolean) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setSettingsOpen: (open: boolean, tab?: SettingsTab) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  setDeleteConfirmTask: (task: VideoTask | null) => void;
  setActiveGuideMetric: (metric: 'gap' | 'bottom' | null) => void;
  requestSeek: (timeSec: number) => void;
  setCurrentVideoTimeMs: (ms: number) => void;

  pushToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;

  fetchInitialAll: () => Promise<void>;
  pollTasks: () => Promise<void>;
  refreshHealth: () => Promise<void>;

  updateTaskStyleLocalAndSync: (taskId: string, patch: Partial<StyleConfig>, recordUndo?: boolean) => void;
  applyPresetToTask: (taskId: string, preset: StylePreset) => void;
  resetTaskStyleDefault: (taskId: string) => void;
  updateTaskCueLocalAndSync: (taskId: string, cueIndex: number, patch: Partial<SubtitleCue>) => void;
  updateTaskExportOptions: (taskId: string, patch: Partial<ExportOptions>) => Promise<void>;
  undoLastEdit: () => Promise<void>;

  saveCustomPreset: (name: string, style: StyleConfig) => Promise<void>;
  deleteCustomPreset: (presetId: string) => Promise<void>;
  updateProfile: (patch: Record<string, unknown>) => Promise<void>;

  triggerSynthesize: (taskId: string) => Promise<void>;
  triggerBatchSynthesize: () => Promise<void>;
  retryTask: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string, deleteExports: boolean) => Promise<void>;
  retranslateSingleCue: (taskId: string, cueIndex: number) => Promise<void>;
  retranslateAllTask: (taskId: string, targetLang?: string, llmMode?: string, llmModel?: string) => Promise<void>;
  revealInFinder: (path?: string | null) => Promise<void>;
}

const syncTimers: Record<string, number> = {};

function debouncedPatchTask(taskId: string, body: Record<string, unknown>, delayMs = 350) {
  const key = `${taskId}_${ Object.keys(body).sort().join(',') }`;
  if (syncTimers[key]) {
    window.clearTimeout(syncTimers[key]);
  }
  syncTimers[key] = window.setTimeout(async () => {
    try {
      await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      // ignore transient autosave network hiccup
    }
  }, delayMs);
}

const DEFAULT_CINEMA_STYLE: StyleConfig = {
  display_mode: 'bilingual',
  bilingual_order: 'target_top',
  font_family: 'PingFang SC',
  target_font_family: 'PingFang SC',
  source_font_family: 'Helvetica Neue',
  target_font_size: 24,
  source_font_size: 15,
  target_color: '#FFFFFF',
  source_color: '#E7E0D6',
  stroke_color: '#000000',
  stroke_width: 1.5,
  bg_opacity: 58,
  bilingual_gap: 8,
  line_spacing: 4,
  bottom_margin: 34,
};

export const useStudioStore = create<StudioState>((set, get) => ({
  activeNav: 'home',
  selectedTaskId: null,
  sidebarCollapsed: false,
  inspectorCollapsed: false,
  inspectorTab: 'style',
  settingsOpen: false,
  settingsTab: 'general',
  deleteConfirmTask: null,
  activeGuideMetric: null,

  tasks: [],
  presets: [],
  profile: null,
  health: null,
  toasts: [],
  undoStack: [],

  seekRequest: null,
  currentVideoTimeMs: 0,

  setActiveNav: (nav) => set({ activeNav: nav }),
  selectTaskForPreview: (taskId) =>
    set({
      selectedTaskId: taskId,
      activeNav: 'preview',
    }),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setInspectorCollapsed: (collapsed) => set({ inspectorCollapsed: collapsed }),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setSettingsOpen: (open, tab) =>
    set((s) => ({ settingsOpen: open, settingsTab: tab || s.settingsTab })),
  setSettingsTab: (tab) => set({ settingsTab: tab }),
  setDeleteConfirmTask: (task) => set({ deleteConfirmTask: task }),
  setActiveGuideMetric: (metric) => set({ activeGuideMetric: metric }),
  requestSeek: (timeSec) => set({ seekRequest: { timeSec, nonce: Date.now() } }),
  setCurrentVideoTimeMs: (ms) => set({ currentVideoTimeMs: ms }),

  pushToast: (type, message) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  fetchInitialAll: async () => {
    try {
      const [tasksRes, presetsRes, profileRes, healthRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch('/api/presets'),
        fetch('/api/system/profile'),
        fetch('/api/system/health'),
      ]);
      const [tasks, presets, profile, health] = await Promise.all([
        tasksRes.ok ? tasksRes.json() : [],
        presetsRes.ok ? presetsRes.json() : [],
        profileRes.ok ? profileRes.json() : null,
        healthRes.ok ? healthRes.json() : null,
      ]);
      if (profile) {
        applyThemeTokensToDOM(profile.theme_mode, profile.accent_color);
      }
      set({ tasks, presets, profile, health });
    } catch {
      get().pushToast('error', '无法连接本地后端服务，请确认 FastAPI 服务已启动。');
    }
  },

  pollTasks: async () => {
    try {
      const prevTasks = get().tasks;
      const res = await fetch('/api/tasks');
      if (!res.ok) return;
      const incoming: VideoTask[] = await res.json();

      // Detect newly completed synthesis to trigger friendly toast feedback
      for (const nextT of incoming) {
        const oldT = prevTasks.find((p) => p.id === nextT.id);
        if (oldT && oldT.status === 'synthesizing' && nextT.status === 'completed') {
          get().pushToast('success', `《${nextT.title}》视频字幕合成已完成！`);
        }
      }

      // Preserve local optimistic edits on currently active preview task if user is typing/dragging
      const activeId = get().selectedTaskId;
      const merged = incoming.map((inc) => {
        if (inc.id === activeId) {
          const localCur = prevTasks.find((p) => p.id === activeId);
          if (
            localCur &&
            ['ready_to_preview', 'completed', 'failed'].includes(inc.status) &&
            ['ready_to_preview', 'completed', 'failed'].includes(localCur.status)
          ) {
            return {
              ...inc,
              style_config: localCur.style_config,
              cues: inc.cues.length === localCur.cues.length && localCur.cues.length > 0 ? localCur.cues : inc.cues,
            };
          }
        }
        return inc;
      });
      set({ tasks: merged });
    } catch {
      // silent background poll retry
    }
  },

  refreshHealth: async () => {
    try {
      const res = await fetch('/api/system/health');
      if (res.ok) {
        set({ health: await res.json() });
      }
    } catch {
      // ignore
    }
  },

  updateTaskStyleLocalAndSync: (taskId, patch, recordUndo = true) => {
    const curTask = get().tasks.find((t) => t.id === taskId);
    if (!curTask) return;

    if (recordUndo) {
      const snap: UndoSnapshot = {
        taskId,
        style_config: { ...curTask.style_config },
        cues: curTask.cues.map((c) => ({ ...c })),
      };
      set((s) => ({ undoStack: [...s.undoStack.slice(-19), snap] }));
    }

    const nextStyle: StyleConfig = { ...curTask.style_config, ...patch };
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, style_config: nextStyle } : t)),
    }));
    debouncedPatchTask(taskId, { style_config: nextStyle }, 280);
  },

  applyPresetToTask: (taskId, preset) => {
    const {
      display_mode,
      bilingual_order,
      font_family,
      target_font_family,
      source_font_family,
      target_font_size,
      source_font_size,
      target_color,
      source_color,
      stroke_color,
      stroke_width,
      bg_opacity,
      bilingual_gap,
      line_spacing,
      bottom_margin,
    } = preset;
    get().updateTaskStyleLocalAndSync(
      taskId,
      {
        display_mode,
        bilingual_order,
        font_family,
        target_font_family: target_font_family || font_family || 'PingFang SC',
        source_font_family: source_font_family || font_family || 'Helvetica Neue',
        target_font_size,
        source_font_size,
        target_color,
        source_color,
        stroke_color,
        stroke_width,
        bg_opacity,
        bilingual_gap,
        line_spacing,
        bottom_margin,
      },
      true
    );
    get().pushToast('info', `已应用预设「${preset.name}」`);
  },

  resetTaskStyleDefault: (taskId) => {
    get().updateTaskStyleLocalAndSync(taskId, { ...DEFAULT_CINEMA_STYLE }, true);
    get().pushToast('info', '字幕样式已恢复为默认「影院双语」');
  },

  updateTaskCueLocalAndSync: (taskId, cueIndex, patch) => {
    const curTask = get().tasks.find((t) => t.id === taskId);
    if (!curTask) return;

    const snap: UndoSnapshot = {
      taskId,
      style_config: { ...curTask.style_config },
      cues: curTask.cues.map((c) => ({ ...c })),
    };

    const nextCues = curTask.cues.map((c) => (c.index === cueIndex ? { ...c, ...patch } : c));
    set((s) => ({
      undoStack: [...s.undoStack.slice(-19), snap],
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, cues: nextCues } : t)),
    }));
    debouncedPatchTask(taskId, { cues: nextCues }, 450);
  },

  updateTaskExportOptions: async (taskId, patch) => {
    const curTask = get().tasks.find((t) => t.id === taskId);
    if (!curTask) return;
    const nextOpts: ExportOptions = { ...curTask.export_options, ...patch };
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, export_options: nextOpts } : t)),
    }));
    await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ export_options: nextOpts }),
    });
  },

  undoLastEdit: async () => {
    const stack = get().undoStack;
    if (stack.length === 0) {
      get().pushToast('info', '没有可撤销的修改步骤');
      return;
    }
    const last = stack[stack.length - 1];
    set((s) => ({
      undoStack: s.undoStack.slice(0, -1),
      tasks: s.tasks.map((t) =>
        t.id === last.taskId
          ? { ...t, style_config: last.style_config, cues: last.cues }
          : t
      ),
    }));
    await fetch(`/api/tasks/${last.taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ style_config: last.style_config, cues: last.cues }),
    });
    get().pushToast('info', '已撤销上一步修改 (Cmd+Z)');
  },

  saveCustomPreset: async (name, style) => {
    const res = await fetch('/api/presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, ...style }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '保存预设失败');
      return;
    }
    const created: StylePreset = await res.json();
    set((s) => ({ presets: [...s.presets, created] }));
    get().pushToast('success', `已保存自定义样式预设「${created.name}」`);
  },

  deleteCustomPreset: async (presetId) => {
    const res = await fetch(`/api/presets/${presetId}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '删除预设失败');
      return;
    }
    set((s) => ({ presets: s.presets.filter((p) => p.id !== presetId) }));
    get().pushToast('info', '已删除自定义预设');
  },

  updateProfile: async (patch) => {
    const res = await fetch('/api/system/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '保存设置失败');
      return;
    }
    const updated: WorkspaceProfile = await res.json();
    applyThemeTokensToDOM(updated.theme_mode, updated.accent_color);
    set({ profile: updated });
    get().pushToast('success', '设置已更新并生效');
    get().refreshHealth();
  },

  triggerSynthesize: async (taskId) => {
    const curTask = get().tasks.find((t) => t.id === taskId);
    if (curTask) {
      // Flush latest style & cues immediately before triggering FFmpeg burn
      await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          style_config: curTask.style_config,
          cues: curTask.cues,
          export_options: curTask.export_options,
        }),
      });
    }
    const res = await fetch(`/api/tasks/${taskId}/synthesize`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '启动视频合成失败');
      return;
    }
    const updated: VideoTask = await res.json();
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) }));
    get().pushToast('info', '已加入 FFmpeg 合成压制队列，正在生成成品 MP4…');
  },

  triggerBatchSynthesize: async () => {
    const res = await fetch('/api/tasks/batch-synthesize', { method: 'POST' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.queued_count > 0) {
      get().pushToast('success', `已将 ${data.queued_count} 个待预览视频加入批量合成队列`);
      await get().pollTasks();
    } else {
      get().pushToast('info', '当前没有处于「待预览确认」的任务');
    }
  },

  retryTask: async (taskId) => {
    const res = await fetch(`/api/tasks/${taskId}/retry`, { method: 'POST' });
    if (!res.ok) {
      get().pushToast('error', '断点重试启动失败');
      return;
    }
    const updated: VideoTask = await res.json();
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) }));
    get().pushToast('info', '已从失败步骤断点续跑（保留已有进度）');
  },

  deleteTask: async (taskId, deleteExports) => {
    const res = await fetch(`/api/tasks/${taskId}?delete_exports=${deleteExports}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      get().pushToast('error', '删除任务失败');
      return;
    }
    set((s) => {
      const remaining = s.tasks.filter((t) => t.id !== taskId);
      const wasSelected = s.selectedTaskId === taskId;
      return {
        tasks: remaining,
        selectedTaskId: wasSelected ? null : s.selectedTaskId,
        activeNav: wasSelected ? 'home' : s.activeNav,
        deleteConfirmTask: null,
      };
    });
    get().pushToast('info', deleteExports ? '任务与本地成品已删除' : '任务记录已移除（已保留导出成品）');
  },

  retranslateSingleCue: async (taskId, cueIndex) => {
    get().pushToast('info', `正在重新翻译第 #${cueIndex} 句…`);
    const res = await fetch(`/api/tasks/${taskId}/cues/${cueIndex}/retranslate`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '单句重译失败');
      return;
    }
    const updated: VideoTask = await res.json();
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) }));
    get().pushToast('success', `第 #${cueIndex} 句重译完成`);
  },

  retranslateAllTask: async (taskId, targetLang, llmMode, llmModel) => {
    const res = await fetch(`/api/tasks/${taskId}/retranslate-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_lang: targetLang,
        llm_mode: llmMode,
        llm_model: llmModel,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      get().pushToast('error', err.detail || '重新翻译任务失败');
      return;
    }
    const updated: VideoTask = await res.json();
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)) }));
    get().pushToast('info', '已使用新模型/语言重新排入翻译队列');
  },

  revealInFinder: async (path) => {
    const res = await fetch('/api/system/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: path || null }),
    });
    if (!res.ok) {
      get().pushToast('error', '无法在 Finder 中打开目录');
    }
  },
}));
