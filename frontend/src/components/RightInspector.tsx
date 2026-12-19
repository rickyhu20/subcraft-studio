import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { tKey } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import { BilingualOrder, DisplayMode, VideoTask } from '../types/studio';
import { ChatGptSidebarToggleBtn } from './ChatGptSidebarIcon';

// 13 rich curated cinema & creator subtitle color swatches
const SUBTITLE_COLOR_PALETTE = [
  { hex: '#FFFFFF', name: '纯白' },
  { hex: '#FDE047', name: '电影暖黄' },
  { hex: '#F59E0B', name: '琥珀金' },
  { hex: '#FEF3C7', name: '柔和奶油' },
  { hex: '#FB923C', name: '珊瑚暖橙' },
  { hex: '#F87171', name: '朱砂珊瑚红' },
  { hex: '#F472B6', name: '樱花粉' },
  { hex: '#C084FC', name: '薰衣草紫' },
  { hex: '#38BDF8', name: '天空青蓝' },
  { hex: '#BAE6FD', name: '冰川浅蓝' },
  { hex: '#34D399', name: '薄荷翠绿' },
  { hex: '#A3E635', name: '青柠亮绿' },
  { hex: '#CBD5E1', name: '银雾浅灰' },
  { hex: '#A8A29E', name: '石板暖灰' },
];

// 13 native installed CJK / multilingual fonts for Translated Subtitles
const TARGET_FONT_OPTIONS = [
  { value: 'PingFang SC', label: '苹方-简 (现代清晰黑体)' },
  { value: 'Heiti SC', label: '黑体-简 (稳重影视粗黑)' },
  { value: 'Lantinghei SC', label: '兰亭黑-简 (杂志质感黑体)' },
  { value: 'Hiragino Sans GB', label: '冬青黑体 (中日西通用清爽体)' },
  { value: 'Songti SC', label: '宋体-简 (人文电影/纪录片)' },
  { value: 'STFangsong', label: '华文仿宋 (文艺清雅衬线)' },
  { value: 'Kaiti SC', label: '楷体-简 (温润书卷楷书)' },
  { value: 'Yuanti SC', label: '圆体-简 (轻松科普/Vlog)' },
  { value: 'Baoli SC', label: '报隶-简 (复古经典隶书)' },
  { value: 'Libian SC', label: '隶变-简 (传统书法风)' },
  { value: 'HanziPen SC', label: '翩翩体-简 (自然手写笔记)' },
  { value: 'Hannotate SC', label: '手札体-简 (温暖手账风)' },
  { value: 'LingWai SC', label: '凌慧体-简 (潇洒行书手写)' },
];

// 12 native installed Latin / English / Spanish fonts for Source Subtitles
const SOURCE_FONT_OPTIONS = [
  { value: 'Helvetica Neue', label: 'Helvetica Neue (经典影院西文)' },
  { value: 'Avenir Next', label: 'Avenir Next (现代高级几何体)' },
  { value: 'Futura', label: 'Futura (独立电影几何风)' },
  { value: 'Gill Sans', label: 'Gill Sans (英伦人文无衬线)' },
  { value: 'Optima', label: 'Optima (高端访谈微衬线)' },
  { value: 'Arial', label: 'Arial (标准高辨识度西文)' },
  { value: 'Arial Rounded MT Bold', label: 'Arial Rounded (圆润亲和风)' },
  { value: 'Georgia', label: 'Georgia (TED/演讲经典衬线)' },
  { value: 'Baskerville', label: 'Baskerville (古典文学纪录片)' },
  { value: 'Palatino', label: 'Palatino (柔和人文衬线体)' },
  { value: 'American Typewriter', label: 'American Typewriter (复古打字机)' },
  { value: 'Menlo', label: 'Menlo (极客代码等宽体)' },
  { value: 'PingFang SC', label: '苹方西文 (与中文同系对齐)' },
];

function msToShortTime(ms: number): string {
  const sec = Math.max(0, ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export const RightInspector: React.FC<{ task: VideoTask }> = ({ task }) => {
  const {
    inspectorCollapsed,
    setInspectorCollapsed,
    inspectorTab,
    setInspectorTab,
    presets,
    profile,
    currentVideoTimeMs,
    updateTaskStyleLocalAndSync,
    applyPresetToTask,
    resetTaskStyleDefault,
    updateTaskCueLocalAndSync,
    updateTaskExportOptions,
    saveCustomPreset,
    triggerSynthesize,
    retranslateSingleCue,
    requestSeek,
    setActiveGuideMetric,
    revealInFinder,
    pushToast,
    pollTasks,
  } = useStudioStore();

  const [newPresetOpen, setNewPresetOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState('');
  const subUploadRef = useRef<HTMLInputElement>(null);

  const lang = profile?.ui_language || 'zh-CN';
  const st = task.style_config;
  const exp = task.export_options;
  const activeTargetFont = st.target_font_family || st.font_family || 'PingFang SC';
  const activeSourceFont = st.source_font_family || 'Helvetica Neue';

  const filteredCues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return task.cues;
    return task.cues.filter(
      (c) =>
        c.target_text.toLowerCase().includes(q) ||
        c.source_text.toLowerCase().includes(q)
    );
  }, [task.cues, searchQuery]);

  const isSynthesizing =
    task.status === 'synthesizing' || task.status === 'queued_synthesize';

  if (inspectorCollapsed) {
    return (
      <aside
        data-testid="right-inspector-collapsed"
        style={{
          backgroundColor: 'var(--app-inspector)',
          borderColor: 'var(--app-border)',
        }}
        className="w-[52px] shrink-0 h-full border-l py-3 px-1.5 flex flex-col items-center justify-between select-none transition-all duration-200"
      >
        <div className="flex flex-col items-center gap-2">
          <ChatGptSidebarToggleBtn
            side="right"
            title={tKey(lang, 'expandInspector')}
            onClick={() => setInspectorCollapsed(false)}
          />

          <div
            style={{ backgroundColor: 'var(--app-border)' }}
            className="w-6 h-px my-0.5"
          />

          <button
            onClick={() => {
              setInspectorTab('style');
              setInspectorCollapsed(false);
            }}
            title={tKey(lang, 'styleAndSpacing')}
            style={
              inspectorTab === 'style'
                ? {
                    backgroundColor: 'var(--app-accent-soft)',
                    color: 'var(--app-accent-text)',
                  }
                : undefined
            }
            className="w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]"
          >
            <SlidersHorizontal size={16} strokeWidth={1.8} />
          </button>

          <button
            onClick={() => {
              setInspectorTab('subtitles');
              setInspectorCollapsed(false);
            }}
            title={`${tKey(lang, 'proofreadSubs')} (${task.cues.length})`}
            style={
              inspectorTab === 'subtitles'
                ? {
                    backgroundColor: 'var(--app-accent-soft)',
                    color: 'var(--app-accent-text)',
                  }
                : undefined
            }
            className="w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]"
          >
            <FileText size={16} strokeWidth={1.8} />
          </button>
        </div>

        <div
          style={{ borderColor: 'var(--app-border)' }}
          className="pt-2.5 border-t flex flex-col items-center w-full"
        >
          <button
            onClick={() => setInspectorCollapsed(false)}
            title={tKey(lang, 'confirmSynthesize')}
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-accent-fg)',
            }}
            className="w-9 h-9 rounded-xl flex items-center justify-center border-0 cursor-pointer transition hover:opacity-90 shadow-sm"
          >
            {isSynthesizing ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Download size={15} strokeWidth={2.1} />
            )}
          </button>
        </div>
      </aside>
    );
  }

  const handleBatchReplace = () => {
    const q = searchQuery.trim();
    if (!q) return;
    let count = 0;
    for (const c of task.cues) {
      if (c.target_text.includes(q)) {
        count++;
        updateTaskCueLocalAndSync(task.id, c.index, {
          target_text: c.target_text.split(q).join(replaceTarget),
        });
      }
    }
    pushToast('info', count > 0 ? `已在 ${count} 句译文中完成替换` : '译文中未找到匹配词');
  };

  const handleAttachSubFile = async (file: File) => {
    const fd = new FormData();
    fd.append('subtitle_file', file);
    const res = await fetch(`/api/tasks/${task.id}/upload-subtitle`, {
      method: 'POST',
      body: fd,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      pushToast('error', err.detail || '上传字幕失败');
      return;
    }
    await pollTasks();
    pushToast('success', '已导入新字幕时间轴');
  };

  return (
    <aside
      data-testid="right-inspector-expanded"
      style={{
        backgroundColor: 'var(--app-inspector)',
        borderColor: 'var(--app-border)',
      }}
      className="w-[362px] shrink-0 h-full border-l p-4 flex flex-col justify-between select-none transition-all duration-200"
    >
      {/* Top Row: Segmented Tabs + ChatGPT-exact Right Rail Collapse Toggle */}
      <div className="flex flex-col min-h-0 flex-1 space-y-3.5">
        <div className="flex items-center gap-2 shrink-0">
          <div
            style={{
              backgroundColor: 'var(--app-rail)',
              borderColor: 'var(--app-border)',
            }}
            className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-xl border"
          >
            <button
              onClick={() => setInspectorTab('style')}
              style={
                inspectorTab === 'style'
                  ? { backgroundColor: 'var(--app-card)' }
                  : undefined
              }
              className={`py-1.5 rounded-lg text-xs cursor-pointer border-0 transition ${
                inspectorTab === 'style'
                  ? 'text-[var(--app-text)] font-semibold'
                  : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              {tKey(lang, 'styleAndSpacing')}
            </button>
            <button
              onClick={() => setInspectorTab('subtitles')}
              style={
                inspectorTab === 'subtitles'
                  ? { backgroundColor: 'var(--app-card)' }
                  : undefined
              }
              className={`py-1.5 rounded-lg text-xs cursor-pointer border-0 transition ${
                inspectorTab === 'subtitles'
                  ? 'text-[var(--app-text)] font-semibold'
                  : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              {tKey(lang, 'proofreadSubs')} ({task.cues.length})
            </button>
          </div>

          <ChatGptSidebarToggleBtn
            side="right"
            title={tKey(lang, 'collapseInspector')}
            onClick={() => setInspectorCollapsed(true)}
          />
        </div>

        {/* =====================================================
            TAB 1: 样式与间距精调
            ===================================================== */}
        {inspectorTab === 'style' ? (
          <div className="flex-1 overflow-y-auto pr-0.5 space-y-3.5">
            {/* Quick Style Presets */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--app-muted)]">快捷预设模板</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setNewPresetOpen((o) => !o)}
                    style={{ color: 'var(--app-accent-text)' }}
                    className="text-[11.5px] hover:underline bg-transparent border-0 cursor-pointer p-0 inline-flex items-center gap-0.5"
                  >
                    <Plus size={12} />
                    <span>另存预设</span>
                  </button>
                  <span className="text-[var(--app-subtle)]">·</span>
                  <button
                    onClick={() => resetTaskStyleDefault(task.id)}
                    className="text-[11.5px] text-[var(--app-muted)] hover:text-[var(--app-text)] bg-transparent border-0 cursor-pointer p-0"
                  >
                    恢复默认
                  </button>
                </div>
              </div>

              {newPresetOpen && (
                <div
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: 'var(--app-accent-border)',
                  }}
                  className="flex items-center gap-1.5 p-2 rounded-xl border"
                >
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="输入自定义预设名称…"
                    className="flex-1 bg-transparent text-xs text-[var(--app-text)] outline-none border-0"
                  />
                  <button
                    onClick={async () => {
                      if (!newPresetName.trim()) return;
                      await saveCustomPreset(newPresetName.trim(), st);
                      setNewPresetName('');
                      setNewPresetOpen(false);
                    }}
                    style={{
                      backgroundColor: 'var(--app-accent)',
                      color: 'var(--app-accent-fg)',
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold border-0 cursor-pointer"
                  >
                    保存
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {presets.map((p) => {
                  const matched =
                    p.target_color === st.target_color &&
                    p.bilingual_gap === st.bilingual_gap &&
                    p.bg_opacity === st.bg_opacity &&
                    (p.target_font_family || p.font_family) === activeTargetFont;
                  return (
                    <button
                      key={p.id}
                      onClick={() => applyPresetToTask(task.id, p)}
                      style={
                        matched
                          ? {
                              backgroundColor: 'var(--app-accent-soft)',
                              borderColor: 'var(--app-accent)',
                              color: 'var(--app-accent-text)',
                            }
                          : {
                              backgroundColor: 'var(--app-card)',
                              borderColor: 'var(--app-border)',
                            }
                      }
                      className={`py-1.5 px-2 rounded-xl text-xs truncate cursor-pointer border transition ${
                        matched
                          ? 'font-semibold'
                          : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Mode + Explicit Two-Button Order Selector (Fixes single-toggle confusion!) */}
            <div className="space-y-2">
              <span className="text-xs text-[var(--app-muted)] block">字幕显示与上下位置</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['bilingual', tKey(lang, 'bilingualMode')],
                    ['target_only', tKey(lang, 'targetOnly')],
                    ['source_only', tKey(lang, 'sourceOnly')],
                  ] as [DisplayMode, string][]
                ).map(([mode, label]) => {
                  const active = st.display_mode === mode;
                  return (
                    <button
                      key={mode}
                      onClick={() => updateTaskStyleLocalAndSync(task.id, { display_mode: mode })}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--app-accent-soft)',
                              borderColor: 'var(--app-accent)',
                              color: 'var(--app-accent-text)',
                            }
                          : {
                              backgroundColor: 'var(--app-card)',
                              borderColor: 'var(--app-border)',
                            }
                      }
                      className={`py-1.5 rounded-xl text-xs cursor-pointer border transition ${
                        active
                          ? 'font-semibold'
                          : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {st.display_mode === 'bilingual' && (
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {(
                    [
                      ['target_top', `${tKey(lang, 'targetTop')} · 原文在下`],
                      ['source_top', `${tKey(lang, 'sourceTop')} · 译文在下`],
                    ] as [BilingualOrder, string][]
                  ).map(([ord, label]) => {
                    const isCurrentOrder = (st.bilingual_order || 'target_top') === ord;
                    return (
                      <button
                        key={ord}
                        onClick={() => {
                          if (!isCurrentOrder) {
                            updateTaskStyleLocalAndSync(task.id, { bilingual_order: ord });
                          }
                        }}
                        style={
                          isCurrentOrder
                            ? {
                                backgroundColor: 'var(--app-accent-soft)',
                                borderColor: 'var(--app-accent)',
                                color: 'var(--app-accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--app-card)',
                                borderColor: 'var(--app-border)',
                              }
                        }
                        className={`py-1.5 px-2 rounded-xl text-xs cursor-pointer border transition flex items-center justify-center gap-1 ${
                          isCurrentOrder
                            ? 'font-semibold'
                            : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {isCurrentOrder && <Check size={12} />}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Independent Target & Source Fonts + Rich Color Palettes Card */}
            <div
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border)',
              }}
              className="p-3 rounded-2xl border space-y-3"
            >
              {/* Separate Target Font Selector */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'targetFont')}</span>
                  <span className="text-[11px] text-[var(--app-subtle)]">{activeTargetFont}</span>
                </div>
                <select
                  value={activeTargetFont}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(task.id, {
                      target_font_family: e.target.value,
                      font_family: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: 'var(--app-input)',
                    borderColor: 'var(--app-border-strong)',
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 text-[var(--app-text)] border text-xs outline-none cursor-pointer"
                >
                  {TARGET_FONT_OPTIONS.map((fo) => (
                    <option key={fo.value} value={fo.value} className="bg-[#1B1815] text-[#F5F0EB]">
                      {fo.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Separate Source Font Selector */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'sourceFont')}</span>
                  <span className="text-[11px] text-[var(--app-subtle)]">{activeSourceFont}</span>
                </div>
                <select
                  value={activeSourceFont}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(task.id, {
                      source_font_family: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: 'var(--app-input)',
                    borderColor: 'var(--app-border-strong)',
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 text-[var(--app-text)] border text-xs outline-none cursor-pointer"
                >
                  {SOURCE_FONT_OPTIONS.map((fo) => (
                    <option key={fo.value} value={fo.value} className="bg-[#1B1815] text-[#F5F0EB]">
                      {fo.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Expanded 14-Swatch Target Color Palette + Custom Picker */}
              <div
                style={{ borderColor: 'var(--app-border)' }}
                className="pt-2.5 border-t space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'targetColor')}</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] mono-num text-[var(--app-muted)] hover:text-[var(--app-text)]">
                    <span>{st.target_color.toUpperCase()}</span>
                    <input
                      type="color"
                      value={st.target_color}
                      onChange={(e) =>
                        updateTaskStyleLocalAndSync(task.id, { target_color: e.target.value })
                      }
                      className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUBTITLE_COLOR_PALETTE.map((sw) => {
                    const isSel = st.target_color.toUpperCase() === sw.hex;
                    return (
                      <button
                        key={`t_${sw.hex}`}
                        title={sw.name}
                        onClick={() =>
                          updateTaskStyleLocalAndSync(task.id, { target_color: sw.hex })
                        }
                        style={{
                          backgroundColor: sw.hex,
                          boxShadow: isSel ? '0 0 0 2px var(--app-card), 0 0 0 3.5px var(--app-accent)' : undefined,
                        }}
                        className="w-5 h-5 rounded-full cursor-pointer border border-black/25 transition hover:scale-110"
                      />
                    );
                  })}
                </div>
              </div>

              {/* Expanded 14-Swatch Source Color Palette + Custom Picker */}
              <div
                style={{ borderColor: 'var(--app-border)' }}
                className="pt-2 border-t space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'sourceColor')}</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] mono-num text-[var(--app-muted)] hover:text-[var(--app-text)]">
                    <span>{st.source_color.toUpperCase()}</span>
                    <input
                      type="color"
                      value={st.source_color}
                      onChange={(e) =>
                        updateTaskStyleLocalAndSync(task.id, { source_color: e.target.value })
                      }
                      className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SUBTITLE_COLOR_PALETTE.map((sw) => {
                    const isSel = st.source_color.toUpperCase() === sw.hex;
                    return (
                      <button
                        key={`s_${sw.hex}`}
                        title={sw.name}
                        onClick={() =>
                          updateTaskStyleLocalAndSync(task.id, { source_color: sw.hex })
                        }
                        style={{
                          backgroundColor: sw.hex,
                          boxShadow: isSel ? '0 0 0 2px var(--app-card), 0 0 0 3.5px var(--app-accent)' : undefined,
                        }}
                        className="w-5 h-5 rounded-full cursor-pointer border border-black/25 transition hover:scale-110"
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Font Size & Bilingual Spacing Sliders Card */}
            <div
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border)',
              }}
              className="p-3 rounded-2xl border space-y-3"
            >
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'targetSize')}</span>
                  <span className="mono-num font-medium">{st.target_font_size} px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={42}
                  step={1}
                  value={st.target_font_size}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(
                      task.id,
                      { target_font_size: Number(e.target.value) },
                      false
                    )
                  }
                  className="film-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'sourceSize')}</span>
                  <span className="mono-num font-medium">{st.source_font_size} px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={30}
                  step={0.5}
                  value={st.source_font_size}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(
                      task.id,
                      { source_font_size: Number(e.target.value) },
                      false
                    )
                  }
                  className="film-slider"
                />
              </div>

              <div
                style={{
                  backgroundColor: 'var(--app-accent-soft)',
                  borderColor: 'var(--app-accent-border)',
                }}
                className="p-2 -mx-1 rounded-xl border space-y-1"
              >
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--app-accent-text)' }} className="font-semibold">
                    {tKey(lang, 'bilingualGap')}
                  </span>
                  <span
                    style={{ color: 'var(--app-accent-text)' }}
                    className="mono-num font-bold"
                  >
                    {st.bilingual_gap} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={1}
                  value={st.bilingual_gap}
                  onMouseDown={() => setActiveGuideMetric('gap')}
                  onMouseUp={() => setActiveGuideMetric(null)}
                  onTouchStart={() => setActiveGuideMetric('gap')}
                  onTouchEnd={() => setActiveGuideMetric(null)}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(
                      task.id,
                      { bilingual_gap: Number(e.target.value) },
                      false
                    )
                  }
                  className="film-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'bottomMargin')}</span>
                  <span className="mono-num font-medium">{st.bottom_margin} px</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={110}
                  step={1}
                  value={st.bottom_margin}
                  onMouseDown={() => setActiveGuideMetric('bottom')}
                  onMouseUp={() => setActiveGuideMetric(null)}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(
                      task.id,
                      { bottom_margin: Number(e.target.value) },
                      false
                    )
                  }
                  className="film-slider"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--app-muted)]">{tKey(lang, 'bgOpacity')}</span>
                  <span className="mono-num font-medium">{st.bg_opacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={90}
                  step={2}
                  value={st.bg_opacity}
                  onChange={(e) =>
                    updateTaskStyleLocalAndSync(
                      task.id,
                      { bg_opacity: Number(e.target.value) },
                      false
                    )
                  }
                  className="film-slider"
                />
              </div>

              {st.bg_opacity <= 2 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--app-muted)]">{tKey(lang, 'strokeWidth')}</span>
                    <span className="mono-num font-medium">{st.stroke_width} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4}
                    step={0.5}
                    value={st.stroke_width}
                    onChange={(e) =>
                      updateTaskStyleLocalAndSync(
                        task.id,
                        { stroke_width: Number(e.target.value) },
                        false
                      )
                    }
                    className="film-slider"
                  />
                </div>
              )}
            </div>
          </div>
        ) : (
          /* =====================================================
             TAB 2: 双语字幕逐句微调
             ===================================================== */
          <div className="flex-1 min-h-0 flex flex-col space-y-2.5">
            <div className="space-y-1.5 shrink-0">
              <div className="flex items-center gap-1.5">
                <div
                  style={{
                    backgroundColor: 'var(--app-input)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border"
                >
                  <Search size={13} className="text-[var(--app-subtle)]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索原文或译文关键词…"
                    className="w-full bg-transparent text-xs text-[var(--app-text)] placeholder-[var(--app-subtle)] outline-none border-0"
                  />
                </div>
                <button
                  onClick={() => setReplaceOpen((o) => !o)}
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="px-2.5 py-1.5 rounded-xl border text-xs text-[var(--app-muted)] cursor-pointer"
                >
                  替换
                </button>
                <button
                  onClick={() => subUploadRef.current?.click()}
                  title="上传本地 .srt / .vtt 替换字幕轨"
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="p-1.5 rounded-xl border text-[var(--app-muted)] cursor-pointer"
                >
                  <Upload size={13} />
                </button>
                <input
                  ref={subUploadRef}
                  type="file"
                  accept=".srt,.vtt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAttachSubFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              {replaceOpen && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={replaceTarget}
                    onChange={(e) => setReplaceTarget(e.target.value)}
                    placeholder="将搜索词替换为…"
                    style={{
                      backgroundColor: 'var(--app-input)',
                      borderColor: 'var(--app-border)',
                    }}
                    className="flex-1 px-2.5 py-1.5 rounded-xl border text-xs text-[var(--app-text)] outline-none"
                  />
                  <button
                    onClick={handleBatchReplace}
                    style={{
                      backgroundColor: 'var(--app-accent)',
                      color: 'var(--app-accent-fg)',
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border-0 cursor-pointer"
                  >
                    全部替换
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pr-0.5 space-y-2">
              {filteredCues.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--app-subtle)]">
                  {task.cues.length === 0 ? '字幕正在提取或尚未生成' : '未找到匹配的字幕句段'}
                </div>
              ) : (
                filteredCues.map((c) => {
                  const isLive =
                    currentVideoTimeMs >= c.start_ms && currentVideoTimeMs <= c.end_ms + 150;
                  return (
                    <div
                      key={c.index}
                      onClick={() => requestSeek(c.start_ms / 1000 + 0.05)}
                      style={
                        isLive
                          ? {
                              backgroundColor: 'var(--app-accent-soft)',
                              borderColor: 'var(--app-accent)',
                            }
                          : {
                              backgroundColor: 'var(--app-card)',
                              borderColor: 'var(--app-border)',
                            }
                      }
                      className="p-2.5 rounded-xl border transition cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px] mono-num">
                        <span
                          style={{
                            color: isLive ? 'var(--app-accent-text)' : 'var(--app-muted)',
                          }}
                          className={isLive ? 'font-semibold' : ''}
                        >
                          #{c.index} · {msToShortTime(c.start_ms)} → {msToShortTime(c.end_ms)}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            retranslateSingleCue(task.id, c.index);
                          }}
                          style={{ color: 'var(--app-accent-text)' }}
                          className="inline-flex items-center gap-1 text-[11px] hover:underline bg-transparent border-0 cursor-pointer p-0"
                        >
                          <RefreshCw size={10} />
                          <span>AI 重译</span>
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        value={c.target_text}
                        onClick={(e) => e.stopPropagation()}
                        onFocus={() => requestSeek(c.start_ms / 1000 + 0.05)}
                        onChange={(e) =>
                          updateTaskCueLocalAndSync(task.id, c.index, {
                            target_text: e.target.value,
                          })
                        }
                        placeholder="输入目标语言译文…"
                        style={{
                          backgroundColor: 'var(--app-input)',
                          borderColor: 'var(--app-border)',
                        }}
                        className="w-full rounded-lg px-2 py-1.5 border text-xs text-[var(--app-text)] outline-none resize-none leading-snug"
                      />

                      <input
                        type="text"
                        value={c.source_text}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          updateTaskCueLocalAndSync(task.id, c.index, {
                            source_text: e.target.value,
                          })
                        }
                        className="w-full rounded-md px-2 py-1 bg-transparent border border-transparent focus:border-[var(--app-border)] text-[11.5px] text-[var(--app-muted)] outline-none"
                      />
                    </div>
                  );
                })
              )}
            </div>

            {task.cues.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-1 shrink-0">
                <a
                  href={`/api/tasks/${task.id}/export-subtitle/srt`}
                  download
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="py-1.5 rounded-xl border text-center text-xs text-[var(--app-text)] no-underline hover:opacity-90"
                >
                  仅导出 .SRT
                </a>
                <a
                  href={`/api/tasks/${task.id}/export-subtitle/ass`}
                  download
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="py-1.5 rounded-xl border text-center text-xs text-[var(--app-text)] no-underline hover:opacity-90"
                >
                  仅导出样式 .ASS
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Pinned Synthesis & Export Section */}
      <div
        style={{ borderColor: 'var(--app-border)' }}
        className="pt-3 mt-3 border-t space-y-2.5 shrink-0"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--app-muted)]">导出分辨率与画质</span>
          <div className="flex items-center gap-1.5">
            <select
              value={exp.resolution}
              onChange={(e) =>
                updateTaskExportOptions(task.id, {
                  resolution: e.target.value as 'original' | '1080p' | '720p',
                })
              }
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border-strong)',
              }}
              className="rounded-lg px-2 py-1 text-[var(--app-text)] border text-xs outline-none cursor-pointer"
            >
              <option value="original">原画质</option>
              <option value="1080p">1080p 高清</option>
              <option value="720p">720p 轻量</option>
            </select>
            <select
              value={exp.quality}
              onChange={(e) =>
                updateTaskExportOptions(task.id, {
                  quality: e.target.value as 'high' | 'standard',
                })
              }
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border-strong)',
              }}
              className="rounded-lg px-2 py-1 text-[var(--app-text)] border text-xs outline-none cursor-pointer"
            >
              <option value="high">高码率</option>
              <option value="standard">标准体积</option>
            </select>
          </div>
        </div>

        <label className="flex items-center justify-between text-xs cursor-pointer">
          <span className="text-[var(--app-muted)]">同步导出独立双语字幕 (.srt + .ass)</span>
          <input
            type="checkbox"
            checked={exp.export_srt && exp.export_ass}
            onChange={(e) =>
              updateTaskExportOptions(task.id, {
                export_srt: e.target.checked,
                export_ass: e.target.checked,
              })
            }
            style={{ accentColor: 'var(--app-accent)' }}
            className="w-3.5 h-3.5 cursor-pointer"
          />
        </label>

        {isSynthesizing ? (
          <div className="space-y-1.5">
            <button
              disabled
              style={{
                backgroundColor: 'var(--app-accent-soft)',
                borderColor: 'var(--app-accent-border)',
                color: 'var(--app-accent-text)',
              }}
              className="w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Loader2 size={14} className="animate-spin" />
              <span>正在合成硬字幕视频 · {task.progress}%</span>
            </button>
            <div className="h-1 rounded-full bg-black/20 overflow-hidden">
              <div
                style={{
                  width: `${Math.max(5, task.progress)}%`,
                  backgroundColor: 'var(--app-accent)',
                }}
                className="h-full transition-all duration-300"
              />
            </div>
          </div>
        ) : task.status === 'completed' && task.output_video_url ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <a
                href={`${task.output_video_url}?download=1`}
                download
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1811] text-xs font-bold flex items-center justify-center gap-1.5 no-underline transition"
              >
                <Download size={14} />
                <span>下载已合成 MP4</span>
              </a>
              <button
                onClick={() => revealInFinder(task.output_video_path)}
                title="在 Finder 中显示"
                style={{
                  backgroundColor: 'var(--app-card)',
                  borderColor: 'var(--app-border-strong)',
                }}
                className="px-3 py-2.5 rounded-xl border text-[var(--app-text)] text-xs cursor-pointer"
              >
                <FolderOpen size={14} />
              </button>
            </div>
            <button
              onClick={() => triggerSynthesize(task.id)}
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border)',
                color: 'var(--app-accent-text)',
              }}
              className="w-full py-1.5 rounded-lg border text-xs cursor-pointer"
            >
              应用新样式重新压制 MP4
            </button>
          </div>
        ) : (
          <button
            onClick={() => triggerSynthesize(task.id)}
            disabled={!task.video_path || task.cues.length === 0}
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-accent-fg)',
            }}
            className="w-full py-2.5 rounded-xl disabled:opacity-40 text-xs font-bold cursor-pointer border-0 shadow-md transition flex items-center justify-center gap-2 hover:opacity-95"
          >
            <Check size={15} strokeWidth={2.5} />
            <span>{tKey(lang, 'confirmSynthesize')}</span>
          </button>
        )}
      </div>
    </aside>
  );
};
