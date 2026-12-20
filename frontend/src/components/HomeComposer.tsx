import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  Cpu,
  FileText,
  Link2,
  Upload,
  X,
} from 'lucide-react';
import { tKey } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import { AsrMode, LlmMode } from '../types/studio';
import {
  LanguagePillPicker,
  TARGET_LANGUAGES,
} from './LanguageCatalog';

export const HomeComposer: React.FC = () => {
  const {
    presets,
    profile,
    health,
    updateProfile,
    setSettingsOpen,
    pushToast,
    pollTasks,
    selectTaskForPreview,
    setActiveNav,
  } = useStudioStore();

  const lang = profile?.ui_language || 'zh-CN';

  const [urlsText, setUrlsText] = useState('');
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [subFile, setSubFile] = useState<File | null>(null);
  const [targetLang, setTargetLang] = useState('zh-CN');
  const [asrMode, setAsrMode] = useState<AsrMode>(profile?.asr_mode || 'local');
  const [llmMode, setLlmMode] = useState<LlmMode>(profile?.default_llm_mode || 'local');
  const [presetId, setPresetId] = useState(profile?.default_preset_id || 'preset_cinema');
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (profile) {
      setLlmMode(profile.default_llm_mode || 'local');
      setAsrMode(profile.asr_mode || 'local');
      if (profile.default_preset_id) setPresetId(profile.default_preset_id);
    }
  }, [profile?.default_llm_mode, profile?.asr_mode, profile?.default_preset_id]);

  const parsedUrls = urlsText
    .split(/[\r\n]+/)
    .map((u) => u.trim())
    .filter(Boolean);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    const vids: File[] = [];
    let srt: File | null = null;
    for (const f of dropped) {
      const low = f.name.toLowerCase();
      if (low.endsWith('.srt') || low.endsWith('.vtt')) {
        srt = f;
      } else if (/\.(mp4|mov|mkv|webm|m4v)$/i.test(low)) {
        vids.push(f);
      } else {
        pushToast('error', `不支持的文件类型：${f.name}`);
      }
    }
    if (vids.length > 0) setVideoFiles((prev) => [...prev, ...vids]);
    if (srt) setSubFile(srt);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (parsedUrls.length === 0 && videoFiles.length === 0) {
      pushToast('error', '请先粘贴在线视频链接（YouTube / B站 / TikTok / X / Vimeo 等），或选择本地视频文件。');
      return;
    }

    for (const u of parsedUrls) {
      if (!/^https?:\/\/\S+$/i.test(u)) {
        pushToast('error', `链接格式不正确：${u}`);
        return;
      }
    }

    if (asrMode === 'cloud' && !subFile && profile && !profile.has_cloud_asr_api_key) {
      pushToast('info', '请先配置云端语音识别 API Key（推荐 Groq 或硅基流动，零电脑算力负担）');
      setSettingsOpen(true, 'models');
      return;
    }

    setSubmitting(true);
    try {
      const buildFormData = () => {
        const fd = new FormData();
        fd.append('urls_text', urlsText);
        fd.append('source_lang', 'auto');
        fd.append('target_lang', targetLang);
        fd.append('asr_mode', asrMode);
        fd.append('llm_mode', llmMode);
        fd.append(
          'llm_model',
          llmMode === 'local'
            ? profile?.local_llm_model || 'qwen2:7b'
            : profile?.cloud_api_model || 'deepseek-chat'
        );
        fd.append('preset_id', presetId);
        fd.append('auto_synthesize', String(Boolean(profile?.auto_synthesize_default)));

        for (const vf of videoFiles) {
          fd.append('video_files', vf);
        }
        if (subFile) {
          fd.append('subtitle_file', subFile);
        }
        return fd;
      };

      let res: Response | null = null;
      let lastErr: unknown = null;
      const retryDelays = [0, 1400, 2200];
      for (const delayMs of retryDelays) {
        if (delayMs > 0) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
        try {
          res = await fetch('/api/tasks/import', {
            method: 'POST',
            body: buildFormData(),
          });
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!res) {
        throw lastErr || new Error('Network unreachable');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        pushToast('error', err.detail || '导入任务失败');
        return;
      }

      const data = await res.json();
      await pollTasks();
      setUrlsText('');
      setVideoFiles([]);
      setSubFile(null);

      if (data.count === 1 && data.created?.[0]?.id) {
        pushToast('success', '已创建翻译任务，正在后台提取字幕与翻译…');
        selectTaskForPreview(data.created[0].id);
      } else {
        pushToast('success', `已批量加入 ${data.count} 个视频到串行队列`);
        setActiveNav('queue');
      }
    } catch {
      pushToast('error', '提交失败，请检查本地后端服务状态');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      style={{ backgroundColor: 'var(--app-stage)' }}
      className="flex-1 min-w-0 h-full flex flex-col justify-between px-6 lg:px-10 py-5 relative overflow-y-auto transition-colors duration-200"
    >
      {/* Top Minimal ChatGPT-style Bar */}
      <div className="flex flex-wrap items-center justify-end gap-3 min-h-[28px]">
        {health && !health.all_core_ready && (
          <button
            onClick={() => setSettingsOpen(true, 'models')}
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border)',
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs text-amber-400 cursor-pointer transition hover:opacity-90"
          >
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>本地音视频组件待检查 →</span>
          </button>
        )}
      </div>

      {/* Center Hero Composer */}
      <div className="max-w-[830px] w-full mx-auto my-auto py-8 space-y-6">
        <div className="text-center space-y-2.5">
          <div
            style={{
              backgroundColor: 'var(--app-accent-soft)',
              borderColor: 'var(--app-accent-border)',
              color: 'var(--app-accent-text)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-medium"
          >
            {tKey(lang, 'homeBadge')}
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--app-text)]">
            {tKey(lang, 'homeTitle')}
          </h1>
          <p className="text-[13.5px] text-[var(--app-muted)]">{tKey(lang, 'homeSub')}</p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--app-card)',
            borderColor: isDragging ? 'var(--app-accent)' : 'var(--app-border-strong)',
          }}
          className="rounded-[24px] p-5 border transition shadow-xl space-y-4"
        >
          <div className="flex items-start gap-3">
            <Link2
              size={18}
              style={{ color: 'var(--app-accent)' }}
              className="mt-1 shrink-0"
            />
            <textarea
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              rows={parsedUrls.length > 1 ? Math.min(4, parsedUrls.length) : 2}
              placeholder={tKey(lang, 'urlPlaceholder')}
              className="w-full bg-transparent border-0 outline-none resize-none text-[14px] text-[var(--app-text)] placeholder-[var(--app-subtle)] leading-relaxed"
            />
            {parsedUrls.length > 0 && (
              <span className="shrink-0 text-[11.5px] px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-500 font-medium">
                已识别 {parsedUrls.length} 条链接
              </span>
            )}
          </div>

          {(videoFiles.length > 0 || subFile) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {videoFiles.map((vf, idx) => (
                <span
                  key={`${vf.name}_${idx}`}
                  style={{
                    backgroundColor: 'var(--app-input)',
                    borderColor: 'var(--app-border)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs text-[var(--app-text)]"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--app-accent)' }}
                  />
                  <span className="max-w-[210px] truncate">{vf.name}</span>
                  <button
                    onClick={() => setVideoFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--app-muted)] hover:text-red-400 bg-transparent border-0 cursor-pointer p-0"
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
              {subFile && (
                <span
                  style={{
                    backgroundColor: 'var(--app-accent-soft)',
                    borderColor: 'var(--app-accent-border)',
                    color: 'var(--app-accent-text)',
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs"
                >
                  <FileText size={12} />
                  <span className="max-w-[200px] truncate">{subFile.name}</span>
                  <button
                    onClick={() => setSubFile(null)}
                    className="opacity-80 hover:opacity-100 bg-transparent border-0 cursor-pointer p-0 text-current"
                  >
                    <X size={13} />
                  </button>
                </span>
              )}
            </div>
          )}

          <input
            ref={videoInputRef}
            type="file"
            multiple
            accept=".mp4,.mov,.mkv,.webm,.m4v,video/*"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) setVideoFiles((prev) => [...prev, ...files]);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={subInputRef}
            type="file"
            accept=".srt,.vtt"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              if (f) setSubFile(f);
              e.target.value = '';
            }}
            className="hidden"
          />

          <div
            style={{ borderColor: 'var(--app-border)' }}
            className="pt-3 border-t flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                style={{
                  backgroundColor: 'var(--app-hover)',
                  borderColor: 'var(--app-border-strong)',
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs text-[var(--app-text)] cursor-pointer transition whitespace-nowrap hover:opacity-90"
              >
                <Upload size={13} />
                <span>{tKey(lang, 'uploadLocalVideo')}</span>
              </button>

              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                style={{ borderColor: 'var(--app-border-strong)' }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-transparent hover:bg-[var(--app-hover)] border text-xs text-[var(--app-muted)] hover:text-[var(--app-text)] cursor-pointer transition whitespace-nowrap"
              >
                <FileText size={13} />
                <span>{tKey(lang, 'attachSrt')}</span>
              </button>

              <LanguagePillPicker
                prefix={tKey(lang, 'targetLangPrefix')}
                value={targetLang}
                options={TARGET_LANGUAGES}
                onChange={setTargetLang}
                uiLang={lang}
                searchPlaceholder={tKey(lang, 'searchLangPlaceholder')}
                accentHighlight
              />

              <button
                type="button"
                title="点击切换「云端语音识别 API（不占电脑性能）」与「本地离线 Whisper」"
                onClick={async () => {
                  const next: AsrMode = asrMode === 'cloud' ? 'local' : 'cloud';
                  setAsrMode(next);
                  await updateProfile({ asr_mode: next });
                  if (next === 'cloud' && profile && !profile.has_cloud_asr_api_key) {
                    pushToast('info', '已切换至云端语音识别，请填写语音服务商 API Key 保存即可');
                    setSettingsOpen(true, 'models');
                  }
                }}
                style={{
                  borderColor:
                    asrMode === 'cloud' ? 'var(--app-accent-border)' : 'var(--app-border)',
                  backgroundColor:
                    asrMode === 'cloud' ? 'var(--app-accent-soft)' : 'transparent',
                  color: asrMode === 'cloud' ? 'var(--app-accent-text)' : 'var(--app-muted)',
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer transition whitespace-nowrap hover:opacity-90"
              >
                {asrMode === 'cloud' ? <Cloud size={12} /> : <Cpu size={12} />}
                <span>语音: {asrMode === 'cloud' ? '云端 API' : '本地离线'}</span>
              </button>

              <div
                style={{ borderColor: 'var(--app-border)' }}
                className="inline-flex items-center px-3 py-1.5 rounded-full bg-transparent border text-xs text-[var(--app-muted)]"
              >
                <span className="mr-1">{tKey(lang, 'presetLabel')}</span>
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  className="bg-transparent text-[var(--app-text)] outline-none border-0 cursor-pointer text-xs"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#1B1815] text-[#F5F0EB]">
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              style={{
                backgroundColor: 'var(--app-accent)',
                color: 'var(--app-accent-fg)',
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full disabled:opacity-50 font-bold text-xs cursor-pointer border-0 shadow-md transition whitespace-nowrap hover:opacity-90"
            >
              <span>
                {submitting ? tKey(lang, 'importingBtn') : tKey(lang, 'startExtractBtn')}
              </span>
              <ArrowRight size={14} strokeWidth={2.4} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border)',
            }}
            className="rounded-2xl p-3.5 border opacity-90"
          >
            <div className="text-xs font-semibold text-[var(--app-text)] mb-1">
              多平台链接与多语种转写
            </div>
            <div className="text-xs text-[var(--app-muted)] leading-relaxed">
              支持 YouTube、B站、TikTok、X、Vimeo 等平台链接，无字幕自动识别任意语种原声
            </div>
          </div>
          <div
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border)',
            }}
            className="rounded-2xl p-3.5 border opacity-90"
          >
            <div className="text-xs font-semibold text-[var(--app-text)] mb-1">
              独立译/原文字体与调色
            </div>
            <div className="text-xs text-[var(--app-muted)] leading-relaxed">
              支持译文与原文分别指定专属字体、丰富色彩与上下顺序
            </div>
          </div>
          <div
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border)',
            }}
            className="rounded-2xl p-3.5 border opacity-90"
          >
            <div className="text-xs font-semibold text-[var(--app-text)] mb-1">
              全屏实时预览后再合成
            </div>
            <div className="text-xs text-[var(--app-muted)] leading-relaxed">
              支持全屏查看 1:1 双语字幕与间距效果，满意后再压制导出至指定目录
            </div>
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-[var(--app-subtle)]">
        所有音视频下载、语音识别与 FFmpeg 压制均在你的 Mac 本地运行 · 进入视频预览后自动展开右侧样式精调栏
      </div>
    </main>
  );
};
