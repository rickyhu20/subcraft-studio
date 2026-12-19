import React from 'react';
import {
  ArrowRight,
  Check,
  Download,
  FolderOpen,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { VideoTask } from '../types/studio';
import { getLangLabel } from './LanguageCatalog';

const STAGE_LABEL: Record<string, string> = {
  queued: '排队等待处理',
  downloading: '正在拉取视频与原生字幕',
  transcribing: '无字幕语音转写中 (Whisper)',
  translating: '大模型双语翻译中',
  ready_to_preview: '待预览确认',
  queued_synthesize: '等待合成视频',
  synthesizing: 'FFmpeg 硬字幕压制中',
  completed: '已合成完毕',
  failed: '处理中断',
};

export const LeftColumnViews: React.FC = () => {
  const {
    activeNav,
    tasks,
    presets,
    profile,
    setActiveNav,
    selectTaskForPreview,
    triggerBatchSynthesize,
    retryTask,
    setDeleteConfirmTask,
    updateProfile,
    deleteCustomPreset,
    revealInFinder,
  } = useStudioStore();

  const lang = profile?.ui_language || 'zh-CN';
  const readyCount = tasks.filter((t) => t.status === 'ready_to_preview').length;
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  const renderTopCollapseBtn = (): React.ReactNode => null;

  if (activeNav === 'queue') {
    return (
      <main
        style={{ backgroundColor: 'var(--app-stage)' }}
        className="flex-1 min-w-0 h-full p-6 lg:p-8 overflow-y-auto flex flex-col justify-between gap-6"
      >
        <div className="max-w-[1040px] w-full mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center">
              {renderTopCollapseBtn()}
              <div>
                <h2 className="text-xl font-semibold text-[var(--app-text)]">批量队列工作台</h2>
                <p className="text-xs text-[var(--app-muted)] mt-1">
                  后台按单任务串行执行防止占满本机内存 · 默认翻译完成后暂停在「待预览确认」
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label
                style={{
                  backgroundColor: 'var(--app-card)',
                  borderColor: 'var(--app-border)',
                }}
                className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs text-[var(--app-muted)] cursor-pointer"
              >
                <span>新任务套用预设全自动压制到底</span>
                <input
                  type="checkbox"
                  checked={Boolean(profile?.auto_synthesize_default)}
                  onChange={(e) =>
                    updateProfile({ auto_synthesize_default: e.target.checked })
                  }
                  style={{ accentColor: 'var(--app-accent)' }}
                  className="w-3.5 h-3.5 cursor-pointer"
                />
              </label>

              <button
                onClick={() => setActiveNav('home')}
                style={{
                  backgroundColor: 'var(--app-card)',
                  borderColor: 'var(--app-border-strong)',
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs text-[var(--app-text)] cursor-pointer transition hover:opacity-90"
              >
                <Plus size={14} />
                <span>添加视频</span>
              </button>

              <button
                onClick={triggerBatchSynthesize}
                disabled={readyCount === 0}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl disabled:opacity-40 font-bold text-xs cursor-pointer border-0 transition"
              >
                <span>一键批量合成已就绪 ({readyCount})</span>
              </button>
            </div>
          </div>

          {tasks.length === 0 ? (
            <div
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border)',
              }}
              className="rounded-2xl border p-12 text-center space-y-3"
            >
              <div className="text-sm font-medium text-[var(--app-text)]">当前队列为空</div>
              <div className="text-xs text-[var(--app-muted)]">
                支持一次粘贴多条在线视频链接（YouTube / B站 / TikTok / X / Vimeo 等）或拖入多个本地视频自动串行排队
              </div>
              <button
                onClick={() => setActiveNav('home')}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                }}
                className="px-4 py-2 rounded-full font-semibold text-xs border-0 cursor-pointer"
              >
                去新建视频翻译
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((t: VideoTask) => {
                const isProcessing = [
                  'downloading',
                  'transcribing',
                  'translating',
                  'synthesizing',
                  'queued_synthesize',
                ].includes(t.status);
                return (
                  <div
                    key={t.id}
                    style={{
                      backgroundColor: 'var(--app-card)',
                      borderColor:
                        t.status === 'ready_to_preview'
                          ? 'var(--app-accent-border)'
                          : t.status === 'failed'
                          ? 'rgba(239,68,68,0.4)'
                          : 'var(--app-border)',
                    }}
                    className="rounded-2xl p-4 border transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            style={
                              t.status === 'ready_to_preview'
                                ? {
                                    backgroundColor: 'var(--app-accent-soft)',
                                    color: 'var(--app-accent-text)',
                                  }
                                : undefined
                            }
                            className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                              t.status === 'ready_to_preview'
                                ? ''
                                : t.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : t.status === 'failed'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-sky-500/15 text-sky-400'
                            }`}
                          >
                            {STAGE_LABEL[t.status] || t.status}
                            {isProcessing ? ` · ${t.progress}%` : ''}
                          </span>
                          <span className="text-sm font-semibold text-[var(--app-text)] truncate">
                            {t.title}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--app-muted)] mono-num flex flex-wrap items-center gap-2">
                          <span>{t.source_type === 'youtube' ? '在线链接' : '本地视频'}</span>
                          <span>·</span>
                          <span>
                            目标语言：{getLangLabel(t.target_lang, false, lang)}
                          </span>
                          {t.cues.length > 0 && (
                            <>
                              <span>·</span>
                              <span>共 {t.cues.length} 句双语字幕</span>
                            </>
                          )}
                        </div>
                        {t.status === 'failed' && t.error_message && (
                          <div className="text-xs text-red-400 pt-1 leading-relaxed">
                            原因：{t.error_message}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {t.status === 'failed' && (
                          <button
                            onClick={() => retryTask(t.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-400 hover:bg-red-500/25 text-xs font-semibold cursor-pointer transition"
                          >
                            <RotateCcw size={13} />
                            <span>断点重试当前步骤</span>
                          </button>
                        )}

                        <button
                          onClick={() => selectTaskForPreview(t.id)}
                          style={
                            t.status === 'ready_to_preview'
                              ? {
                                  backgroundColor: 'var(--app-accent)',
                                  color: 'var(--app-accent-fg)',
                                }
                              : { backgroundColor: 'var(--app-hover)' }
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer border-0 transition text-[var(--app-text)]"
                        >
                          <span>
                            {t.status === 'ready_to_preview' ? '进入实时预览调参' : '查看画面详情'}
                          </span>
                          <ArrowRight size={13} />
                        </button>

                        <button
                          onClick={() => setDeleteConfirmTask(t)}
                          title="移除任务"
                          className="p-2 rounded-lg text-[var(--app-muted)] hover:text-red-400 hover:bg-[var(--app-hover)] bg-transparent border-0 cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {isProcessing && (
                      <div className="mt-3 h-1.5 rounded-full bg-black/20 overflow-hidden">
                        <div
                          style={{
                            width: `${Math.max(4, t.progress)}%`,
                            backgroundColor: 'var(--app-accent)',
                          }}
                          className="h-full rounded-full transition-all duration-300"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    );
  }

  if (activeNav === 'presets') {
    return (
      <main
        style={{ backgroundColor: 'var(--app-stage)' }}
        className="flex-1 min-w-0 h-full p-6 lg:p-8 overflow-y-auto"
      >
        <div className="max-w-[1040px] w-full mx-auto space-y-6">
          <div className="flex items-center">
            {renderTopCollapseBtn()}
            <div>
              <h2 className="text-xl font-semibold text-[var(--app-text)]">字幕样式预设库</h2>
              <p className="text-xs text-[var(--app-muted)] mt-1">
                支持独立保存译文字体、原文字体、颜色与间距组合；在视频预览右侧点击「+ 另存预设」即可新增
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {presets.map((p) => {
              const isDefault = profile?.default_preset_id === p.id;
              const topIsTarget = p.bilingual_order !== 'source_top';
              return (
                <div
                  key={p.id}
                  style={{
                    backgroundColor: 'var(--app-card)',
                    borderColor: isDefault ? 'var(--app-accent)' : 'var(--app-border)',
                  }}
                  className="rounded-2xl p-4 border flex flex-col justify-between gap-4"
                >
                  <div className="h-36 rounded-xl bg-[#0A0908] border border-white/10 flex flex-col items-center justify-end p-4 overflow-hidden relative">
                    <div
                      className="px-3 py-1.5 rounded-lg text-center max-w-full flex flex-col items-center"
                      style={{
                        backgroundColor:
                          p.bg_opacity > 0
                            ? `rgba(12, 10, 9, ${(p.bg_opacity / 100).toFixed(2)})`
                            : 'transparent',
                      }}
                    >
                      {(() => {
                        const tgt =
                          p.display_mode !== 'source_only' ? (
                            <div
                              key="t"
                              className="font-semibold truncate"
                              style={{
                                color: p.target_color,
                                fontSize: `${Math.min(20, Math.round(p.target_font_size * 0.76))}px`,
                                fontFamily: p.target_font_family || p.font_family,
                                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                              }}
                            >
                              字幕视觉预览效果
                            </div>
                          ) : null;
                        const src =
                          p.display_mode !== 'target_only' ? (
                            <div
                              key="s"
                              className="truncate"
                              style={{
                                color: p.source_color,
                                fontSize: `${Math.min(14, Math.round(p.source_font_size * 0.8))}px`,
                                fontFamily: p.source_font_family || p.font_family,
                                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
                              }}
                            >
                              Live subtitle style preview
                            </div>
                          ) : null;
                        const gap =
                          p.display_mode === 'bilingual' ? (
                            <div
                              key="g"
                              style={{ height: `${Math.round(p.bilingual_gap * 0.65)}px` }}
                            />
                          ) : null;
                        return topIsTarget ? [tgt, gap, src] : [src, gap, tgt];
                      })()}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[var(--app-text)]">
                        {p.name}
                      </span>
                      <span
                        style={{ backgroundColor: 'var(--app-input)' }}
                        className="text-[11px] px-2 py-0.5 rounded text-[var(--app-muted)]"
                      >
                        {p.is_builtin ? '内置模板' : '自定义'}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--app-muted)] mono-num">
                      译：{p.target_font_family || p.font_family} · 原：
                      {p.source_font_family || 'Helvetica Neue'} · 间距 {p.bilingual_gap}px
                    </div>

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        onClick={() => updateProfile({ default_preset_id: p.id })}
                        style={
                          isDefault
                            ? {
                                backgroundColor: 'var(--app-accent-soft)',
                                borderColor: 'var(--app-accent)',
                                color: 'var(--app-accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--app-hover)',
                                borderColor: 'transparent',
                              }
                        }
                        className="flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition flex items-center justify-center gap-1 text-[var(--app-text)]"
                      >
                        {isDefault && <Check size={13} />}
                        <span>{isDefault ? '当前默认预设' : '设为导入默认'}</span>
                      </button>
                      {!p.is_builtin && (
                        <button
                          onClick={() => deleteCustomPreset(p.id)}
                          style={{ backgroundColor: 'var(--app-hover)' }}
                          className="p-1.5 rounded-lg text-[var(--app-muted)] hover:text-red-400 border-0 cursor-pointer"
                          title="删除预设"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
      style={{ backgroundColor: 'var(--app-stage)' }}
      className="flex-1 min-w-0 h-full p-6 lg:p-8 overflow-y-auto"
    >
      <div className="max-w-[1040px] w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center">
            {renderTopCollapseBtn()}
            <div>
              <h2 className="text-xl font-semibold text-[var(--app-text)]">已合成成品库</h2>
              <p className="text-xs text-[var(--app-muted)] mt-1">
                所有通过 FFmpeg 压制导出的硬字幕 MP4 与同步生成的 SRT / ASS 字幕文件
              </p>
            </div>
          </div>

          <button
            onClick={() => revealInFinder(null)}
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border-strong)',
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs text-[var(--app-text)] cursor-pointer transition hover:opacity-90"
          >
            <FolderOpen size={14} />
            <span>在 Finder 中打开存储目录</span>
          </button>
        </div>

        {completedTasks.length === 0 ? (
          <div
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border)',
            }}
            className="rounded-2xl border p-12 text-center space-y-2"
          >
            <div className="text-sm font-medium text-[var(--app-text)]">暂无已合成成品</div>
            <div className="text-xs text-[var(--app-muted)]">
              在视频预览界面确认双语字幕样式与间距后，点击右下角「开始合成视频」即可生成成品
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {completedTasks.map((t) => (
              <div
                key={t.id}
                style={{
                  backgroundColor: 'var(--app-card)',
                  borderColor: 'var(--app-border)',
                }}
                className="rounded-2xl p-4 border space-y-3"
              >
                {t.output_video_url && (
                  <video
                    src={t.output_video_url}
                    controls
                    className="w-full aspect-video rounded-xl bg-black object-contain"
                  />
                )}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--app-text)] truncate">
                      {t.title}
                    </div>
                    <div className="text-xs text-[var(--app-muted)] mono-num mt-0.5">
                      目标语言：{getLangLabel(t.target_lang, false, lang)} · 画质{' '}
                      {t.export_options.resolution}
                    </div>
                  </div>
                  <button
                    onClick={() => selectTaskForPreview(t.id)}
                    style={{ color: 'var(--app-accent-text)' }}
                    className="text-xs hover:underline bg-transparent border-0 cursor-pointer shrink-0"
                  >
                    重调样式 →
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {t.output_video_url && (
                    <a
                      href={`${t.output_video_url}?download=1`}
                      download
                      style={{
                        backgroundColor: 'var(--app-accent)',
                        color: 'var(--app-accent-fg)',
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs no-underline"
                    >
                      <Download size={13} />
                      <span>下载成品 MP4</span>
                    </a>
                  )}
                  {t.output_sub_files.map((sf) => (
                    <a
                      key={sf.url}
                      href={sf.url}
                      download={sf.name}
                      style={{ backgroundColor: 'var(--app-hover)' }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[var(--app-text)] text-xs no-underline"
                    >
                      <Download size={12} />
                      <span>{sf.name.endsWith('.ass') ? 'ASS 字幕' : 'SRT 字幕'}</span>
                    </a>
                  ))}
                  {t.output_video_path && (
                    <button
                      onClick={() => revealInFinder(t.output_video_path)}
                      style={{ backgroundColor: 'var(--app-hover)' }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[var(--app-muted)] hover:text-[var(--app-text)] text-xs border-0 cursor-pointer ml-auto"
                    >
                      <FolderOpen size={12} />
                      <span>Finder</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
};
