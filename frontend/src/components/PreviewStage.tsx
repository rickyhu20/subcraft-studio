import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { tKey } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import { SubtitleCue, VideoTask } from '../types/studio';
import {
  LanguagePillPicker,
  TARGET_LANGUAGES,
} from './LanguageCatalog';

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export function resolveFontCss(fontName: string | undefined, isTarget: boolean): string {
  const f = (fontName || '').trim();
  if (!f) {
    return isTarget
      ? '"PingFang SC", -apple-system, BlinkMacSystemFont, sans-serif'
      : '"Helvetica Neue", -apple-system, BlinkMacSystemFont, sans-serif';
  }
  return `"${f}", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
}

export const PreviewStage: React.FC<{ task: VideoTask }> = ({ task }) => {
  const {
    profile,
    activeGuideMetric,
    seekRequest,
    setCurrentVideoTimeMs,
    retranslateAllTask,
    retryTask,
  } = useStudioStore();

  const lang = profile?.ui_language || 'zh-CN';
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(task.duration_sec || 0);
  const [stageHeight, setStageHeight] = useState(540);
  const [viewBurnedOutput, setViewBurnedOutput] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setViewBurnedOutput(false);
    setCurTime(0);
    setIsPlaying(false);
    if (task.duration_sec) setDuration(task.duration_sec);
  }, [task.id]);

  // Measure actual video box height for exact 1:1 scaling (including Fullscreen!)
  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 80) {
          setStageHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track Fullscreen state (Standard + WebKit WKWebView)
  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    const el = stageBoxRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    if (!el) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen && doc.fullscreenElement) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch {
      // fallback if restricted
    }
  };

  useEffect(() => {
    if (!seekRequest || !videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, seekRequest.timeSec);
    setCurTime(Math.max(0, seekRequest.timeSec));
    setCurrentVideoTimeMs(Math.round(seekRequest.timeSec * 1000));
  }, [seekRequest?.nonce]);

  const curTimeMs = Math.round(curTime * 1000);

  const { activeCue, activeCueArrayIdx } = useMemo(() => {
    if (!task.cues || task.cues.length === 0) {
      return { activeCue: null as SubtitleCue | null, activeCueArrayIdx: -1 };
    }
    const exactIdx = task.cues.findIndex(
      (c) => curTimeMs >= c.start_ms && curTimeMs <= c.end_ms + 120
    );
    if (exactIdx !== -1) {
      return { activeCue: task.cues[exactIdx], activeCueArrayIdx: exactIdx };
    }
    if (!isPlaying && curTime < 0.3) {
      return { activeCue: task.cues[0], activeCueArrayIdx: 0 };
    }
    return { activeCue: null, activeCueArrayIdx: -1 };
  }, [task.cues, curTimeMs, isPlaying, curTime]);

  // Keyboard shortcuts: Space (play/pause), F (fullscreen), ArrowLeft/Right (prev/next cue)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      } else if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'ArrowLeft' && task.cues.length > 0) {
        e.preventDefault();
        const prevIdx =
          activeCueArrayIdx > 0
            ? activeCueArrayIdx - 1
            : Math.max(0, task.cues.findIndex((c) => c.start_ms >= curTimeMs) - 1);
        const target = task.cues[Math.max(0, prevIdx)];
        if (target && videoRef.current) {
          videoRef.current.currentTime = target.start_ms / 1000 + 0.05;
        }
      } else if (e.key === 'ArrowRight' && task.cues.length > 0) {
        e.preventDefault();
        const nextIdx =
          activeCueArrayIdx !== -1
            ? Math.min(task.cues.length - 1, activeCueArrayIdx + 1)
            : Math.max(0, task.cues.findIndex((c) => c.start_ms > curTimeMs));
        const target = task.cues[nextIdx];
        if (target && videoRef.current) {
          videoRef.current.currentTime = target.start_ms / 1000 + 0.05;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task.cues, activeCueArrayIdx, curTimeMs]);

  const sampleCues = useMemo(() => {
    const n = task.cues.length;
    if (n === 0) return [];
    if (n <= 4) return task.cues;
    return [
      task.cues[0],
      task.cues[Math.floor(n * 0.3)],
      task.cues[Math.floor(n * 0.62)],
      task.cues[n - 1],
    ];
  }, [task.cues]);

  const scale = stageHeight / 540;
  const st = task.style_config;
  const scaledTgtSize = Math.max(10, st.target_font_size * scale);
  const scaledSrcSize = Math.max(9, st.source_font_size * scale);
  const scaledGap = st.bilingual_gap * scale;
  const scaledBottom = (isFullscreen ? Math.max(st.bottom_margin, 44) : st.bottom_margin) * scale;
  const strokePx = Math.max(0, st.stroke_width * scale);

  const textOutlineShadow =
    st.bg_opacity <= 2 && strokePx > 0.2
      ? `0 0 ${Math.max(2, strokePx * 2)}px ${st.stroke_color}, 0 1px 4px rgba(0,0,0,0.92)`
      : '0 2px 7px rgba(0,0,0,0.88)';

  const isExtractingOrTranslating = [
    'queued',
    'downloading',
    'transcribing',
    'translating',
  ].includes(task.status);

  const activeVideoSrc =
    viewBurnedOutput && task.output_video_url ? task.output_video_url : task.video_url;

  return (
    <main
      style={{ backgroundColor: 'var(--app-stage)' }}
      className="flex-1 min-w-0 h-full flex flex-col justify-between px-4 lg:px-6 py-4 overflow-y-auto gap-3 transition-colors duration-200"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="text-sm font-semibold text-[var(--app-text)] truncate">
            {task.title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <LanguagePillPicker
            prefix={tKey(lang, 'targetLangPrefix')}
            value={task.target_lang}
            options={TARGET_LANGUAGES}
            onChange={(code) =>
              retranslateAllTask(task.id, code, task.llm_mode, task.llm_model)
            }
            uiLang={lang}
            searchPlaceholder={tKey(lang, 'searchLangPlaceholder')}
            accentHighlight
            alignRight
          />

          {task.status === 'completed' && task.output_video_url && (
            <div
              style={{
                backgroundColor: 'var(--app-rail)',
                borderColor: 'var(--app-border)',
              }}
              className="inline-flex rounded-xl p-0.5 border"
            >
              <button
                onClick={() => setViewBurnedOutput(false)}
                style={
                  !viewBurnedOutput
                    ? {
                        backgroundColor: 'var(--app-card)',
                        color: 'var(--app-accent-text)',
                      }
                    : undefined
                }
                className="px-2.5 py-1 rounded-[9px] text-xs cursor-pointer border-0 transition bg-transparent text-[var(--app-muted)] font-medium"
              >
                实时调参源片
              </button>
              <button
                onClick={() => setViewBurnedOutput(true)}
                className={`px-2.5 py-1 rounded-[9px] text-xs cursor-pointer border-0 transition ${
                  viewBurnedOutput
                    ? 'bg-emerald-500/20 text-emerald-400 font-semibold'
                    : 'bg-transparent text-[var(--app-muted)]'
                }`}
              >
                已合成成片
              </button>
            </div>
          )}

          {/* Fullscreen Quick Trigger */}
          {activeVideoSrc && (
            <button
              onClick={toggleFullscreen}
              title="全屏预览带双语字幕效果 (快捷键 F)"
              style={{
                backgroundColor: 'var(--app-card)',
                borderColor: 'var(--app-border)',
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs text-[var(--app-text)] hover:opacity-90 cursor-pointer transition"
            >
              <Maximize2 size={13} />
              <span>{tKey(lang, 'fullscreen')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Center Larger 16:9 Cinema Preview Stage (Supports Container Fullscreen WITH Subtitles!) */}
      <div className="my-auto w-full flex flex-col items-center justify-center flex-1 min-h-0">
        <div
          ref={stageBoxRef}
          onDoubleClick={toggleFullscreen}
          style={{
            aspectRatio: isFullscreen
              ? undefined
              : task.width && task.height
              ? `${task.width} / ${task.height}`
              : '16 / 9',
          }}
          className={`group relative w-full ${
            isFullscreen ? 'h-screen w-screen rounded-none border-0' : 'max-h-[75vh] rounded-2xl border'
          } overflow-hidden bg-[#0A0908] border-[rgba(245,238,228,0.15)] shadow-[0_24px_60px_rgba(0,0,0,0.5)] flex items-center justify-center`}
        >
          {activeVideoSrc ? (
            <video
              ref={videoRef}
              src={activeVideoSrc}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) setDuration(dur);
              }}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                setCurTime(t);
                setCurrentVideoTimeMs(Math.round(t * 1000));
              }}
              onVolumeChange={(e) => {
                setIsMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
                setVolume(e.currentTarget.volume);
              }}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (v.paused) v.play().catch(() => {});
                else v.pause();
              }}
              className="w-full h-full object-contain cursor-pointer"
            />
          ) : (
            <div className="text-center p-8 space-y-3">
              {task.status === 'failed' ? (
                <>
                  <AlertTriangle size={28} className="text-red-400 mx-auto" />
                  <div className="text-sm font-semibold text-red-300">视频获取失败</div>
                  <div className="text-xs text-[#A39A8E] max-w-md">{task.error_message}</div>
                  <button
                    onClick={() => retryTask(task.id)}
                    style={{
                      backgroundColor: 'var(--app-accent)',
                      color: 'var(--app-accent-fg)',
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold text-xs border-0 cursor-pointer"
                  >
                    <RotateCcw size={13} />
                    <span>重试当前步骤</span>
                  </button>
                </>
              ) : (
                <>
                  <Loader2
                    size={28}
                    style={{ color: 'var(--app-accent)' }}
                    className="animate-spin mx-auto"
                  />
                  <div className="text-sm font-medium text-[#F5F0EB]">
                    正在准备视频与双语字幕 ({task.progress}%)…
                  </div>
                </>
              )}
            </div>
          )}

          {/* Top-Right Resolution & Fullscreen Button Overlay on Hover */}
          {activeVideoSrc && (
            <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
              <span className="px-2.5 py-1 rounded-lg bg-black/60 border border-white/10 text-[11px] text-[#E5DDD3] mono-num pointer-events-none">
                {task.width || 1920} × {task.height || 1080}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFullscreen();
                }}
                title={isFullscreen ? '退出全屏 (Esc / F)' : '全屏预览 (双击画面或按 F)'}
                className="p-1.5 rounded-lg bg-black/65 hover:bg-black/85 border border-white/15 text-white cursor-pointer transition"
              >
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </div>
          )}

          {/* Processing Overlay Banner */}
          {activeVideoSrc && isExtractingOrTranslating && (
            <div className="absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-black/75 border border-white/15 flex items-center gap-2 text-xs text-amber-300">
              <Loader2 size={14} className="animate-spin" />
              <span>
                {task.status === 'downloading' && `正在拉取在线视频 ${task.progress}%`}
                {task.status === 'transcribing' &&
                  `${
                    (task.asr_mode || profile?.asr_mode) === 'cloud'
                      ? '云端 API 极速语音识别中'
                      : 'Whisper 本地语音识别中'
                  } ${task.progress}%${
                    task.cues.length > 0 ? `（已识别 ${task.cues.length} 句）` : ''
                  }`}
                {task.status === 'translating' && `正在翻译双语字幕 ${task.progress}%`}
                {task.status === 'queued' && '排队等待处理…'}
              </span>
            </div>
          )}

          {/* Error Banner */}
          {activeVideoSrc && task.status === 'failed' && (
            <div className="absolute top-12 left-3 right-3 px-3.5 py-2.5 rounded-xl bg-[#240F0F]/95 border border-red-400/45 shadow-xl flex items-center justify-between gap-3 text-xs text-red-100 z-10">
              <span className="leading-relaxed line-clamp-2 break-words flex-1">
                {task.error_message || '处理中断'}
              </span>
              <button
                onClick={() => retryTask(task.id)}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                }}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border-0 cursor-pointer transition"
              >
                <RotateCcw size={12} />
                <span>断点重试</span>
              </button>
            </div>
          )}

          {/* LIVE 1:1 BILINGUAL SUBTITLE OVERLAY WITH INDEPENDENT FONTS */}
          {!viewBurnedOutput && activeCue && (
            <div
              style={{ bottom: `${scaledBottom}px` }}
              className="absolute inset-x-6 flex flex-col items-center text-center pointer-events-none transition-[bottom] duration-75"
            >
              <div
                style={{
                  backgroundColor:
                    st.bg_opacity > 2
                      ? `rgba(12, 10, 9, ${(st.bg_opacity / 100).toFixed(2)})`
                      : 'transparent',
                  backdropFilter: st.bg_opacity > 2 ? 'blur(4px)' : 'none',
                }}
                className={`px-4 py-2 rounded-xl max-w-[92%] ${
                  activeGuideMetric ? 'ring-1 ring-dashed ring-amber-400/65' : ''
                }`}
              >
                {(() => {
                  const showTarget = st.display_mode !== 'source_only';
                  const showSource = st.display_mode !== 'target_only';

                  const tgtNode = showTarget ? (
                    <div
                      key="tgt"
                      style={{
                        fontSize: `${scaledTgtSize}px`,
                        color: st.target_color,
                        fontFamily: resolveFontCss(
                          st.target_font_family || st.font_family,
                          true
                        ),
                        lineHeight: 1.3,
                        textShadow: textOutlineShadow,
                      }}
                      className="font-semibold tracking-wide break-words"
                    >
                      {activeCue.target_text || (
                        <span className="opacity-60 italic">（等待译文…）</span>
                      )}
                    </div>
                  ) : null;

                  const srcNode = showSource ? (
                    <div
                      key="src"
                      style={{
                        fontSize: `${scaledSrcSize}px`,
                        color: st.source_color,
                        fontFamily: resolveFontCss(
                          st.source_font_family || st.font_family,
                          false
                        ),
                        lineHeight: 1.34,
                        textShadow: textOutlineShadow,
                      }}
                      className="font-medium break-words"
                    >
                      {activeCue.source_text}
                    </div>
                  ) : null;

                  const gapNode =
                    showTarget && showSource ? (
                      <div
                        key="gap"
                        style={{ height: `${scaledGap}px` }}
                        className="relative flex items-center justify-center w-full"
                      >
                        {activeGuideMetric === 'gap' && (
                          <>
                            <div className="w-full border-t border-dashed border-amber-300/60" />
                            <span
                              style={{
                                backgroundColor: 'var(--app-accent)',
                                color: 'var(--app-accent-fg)',
                              }}
                              className="absolute px-2 py-0.5 rounded-full text-[10px] font-bold mono-num whitespace-nowrap"
                            >
                              ↕ 双语间距 {st.bilingual_gap} px
                            </span>
                          </>
                        )}
                      </div>
                    ) : null;

                  return st.bilingual_order === 'source_top'
                    ? [srcNode, gapNode, tgtNode]
                    : [tgtNode, gapNode, srcNode];
                })()}
              </div>

              {activeGuideMetric === 'bottom' && (
                <div className="mt-1 px-2 py-0.5 rounded bg-black/80 border border-amber-400/50 text-[10.5px] text-amber-300 mono-num">
                  ↕ 距画面底部距离：{st.bottom_margin} px
                </div>
              )}
            </div>
          )}

          {/* Floating Mini Controls Inside Fullscreen Mode on Hover */}
          {isFullscreen && activeVideoSrc && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(720px,90vw)] px-4 py-2.5 rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 flex items-center gap-3 z-20"
            >
              <button
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (v.paused) v.play().catch(() => {});
                  else v.pause();
                }}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 border-0 cursor-pointer"
              >
                {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(duration, 0.1)}
                step={0.05}
                value={Math.min(curTime, Math.max(duration, 0.1))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCurTime(val);
                  if (videoRef.current) videoRef.current.currentTime = val;
                }}
                className="film-slider flex-1"
              />
              <span className="text-xs text-white/80 mono-num shrink-0">
                {formatSec(curTime)} / {formatSec(duration)}
              </span>
              <button
                onClick={toggleFullscreen}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white border-0 cursor-pointer shrink-0"
              >
                {tKey(lang, 'exitFullscreen')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Playback & Quick Cue Navigation Pill */}
      <div
        style={{
          backgroundColor: 'var(--app-card)',
          borderColor: 'var(--app-border)',
        }}
        className="rounded-2xl px-4 py-3 border space-y-2.5"
      >
        <div className="flex items-center gap-3.5">
          <button
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              if (v.paused) v.play().catch(() => {});
              else v.pause();
            }}
            disabled={!activeVideoSrc}
            style={{
              backgroundColor: 'var(--app-accent)',
              color: 'var(--app-accent-fg)',
            }}
            className="w-9 h-9 rounded-full disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer border-0 transition hover:opacity-90"
          >
            {isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          </button>

          <button
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              v.muted = !v.muted;
              setIsMuted(v.muted);
            }}
            disabled={!activeVideoSrc}
            title={isMuted ? '取消静音' : '静音'}
            style={{
              backgroundColor: 'var(--app-input)',
              borderColor: 'var(--app-border)',
            }}
            className="w-8 h-8 rounded-full border disabled:opacity-40 flex items-center justify-center shrink-0 cursor-pointer text-[var(--app-text)] hover:opacity-90 transition"
          >
            {isMuted || volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>

          <div className="flex-1 space-y-1">
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.05}
              value={Math.min(curTime, Math.max(duration, 0.1))}
              onChange={(e) => {
                const val = Number(e.target.value);
                setCurTime(val);
                if (videoRef.current) videoRef.current.currentTime = val;
              }}
              className="film-slider"
            />
            <div className="flex flex-wrap items-center justify-between text-[11.5px] text-[var(--app-muted)] mono-num">
              <span>
                {formatSec(curTime)} / {formatSec(duration)}
                {task.cues.length > 0 &&
                  ` · 第 ${activeCue ? activeCue.index : '-'} / ${task.cues.length} 句`}
              </span>
              <span>快捷键：Space 播放 · F 全屏（双击画面）· ←/→ 上下句 · Cmd+Z 撤销</span>
            </div>
          </div>
        </div>

        {sampleCues.length > 0 && (
          <div
            style={{ borderColor: 'var(--app-border)' }}
            className="pt-2 border-t flex items-center justify-between flex-wrap gap-2"
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-[var(--app-muted)] mr-1">快速抽查片段：</span>
              {sampleCues.map((sc) => {
                const isCur = activeCue?.index === sc.index;
                return (
                  <button
                    key={sc.index}
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.currentTime = sc.start_ms / 1000 + 0.05;
                      }
                    }}
                    style={
                      isCur
                        ? {
                            backgroundColor: 'var(--app-accent-soft)',
                            borderColor: 'var(--app-accent)',
                            color: 'var(--app-accent-text)',
                          }
                        : {
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'transparent',
                          }
                    }
                    className="px-2.5 py-1 rounded-lg text-xs mono-num cursor-pointer border transition text-[var(--app-muted)] hover:text-[var(--app-text)] font-medium"
                  >
                    {formatSec(sc.start_ms / 1000).slice(0, 5)}
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-emerald-500 truncate max-w-[220px]">
              ● 预览样式与合成引擎 1:1 同步
            </span>
          </div>
        )}
      </div>
    </main>
  );
};
