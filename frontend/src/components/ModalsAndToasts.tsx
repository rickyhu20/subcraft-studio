import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Cpu,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Info,
  Loader2,
  Palette,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { GITHUB_REPO_URL } from '../config';
import { applyThemeTokensToDOM, tKey } from '../i18n/translations';
import { useStudioStore } from '../store/useStudioStore';
import { AsrMode, SettingsTab, ThemeMode, UiLanguage } from '../types/studio';
import {
  CLOUD_ASR_PROVIDERS,
  CLOUD_PROVIDERS,
  LOCAL_PROVIDERS,
  ModelOption,
  RECOMMENDED_LOCAL_MODELS,
} from './ModelCatalog';

interface ScrollSelectOption {
  value: string;
  label: string;
  sub?: string;
  highlight?: boolean;
}

const ScrollSelect: React.FC<{
  value: string;
  displayLabel?: string;
  options: ScrollSelectOption[];
  onChange: (val: string) => void;
  allowCustomInput?: boolean;
  customPlaceholder?: string;
}> = ({
  value,
  displayLabel,
  options,
  onChange,
  allowCustomInput = false,
  customPlaceholder = '输入或筛选模型名称…',
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [filterText, setFilterText] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.sub && o.sub.toLowerCase().includes(q))
    );
  }, [options, filterText]);

  const currentOpt = options.find((o) => o.value === value);
  const shownText = displayLabel || currentOpt?.label || value || '请选择';

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open && wrapRef.current) {
            const rect = wrapRef.current.getBoundingClientRect();
            setOpenUpward(rect.bottom + 245 > window.innerHeight * 0.82);
          }
          setOpen((o) => !o);
          setFilterText('');
        }}
        style={{
          backgroundColor: 'var(--app-input)',
          borderColor: open ? 'var(--app-accent)' : 'var(--app-border-strong)',
        }}
        className="w-full px-3 py-2 rounded-xl border text-xs text-[var(--app-text)] flex items-center justify-between gap-2 cursor-pointer transition text-left"
      >
        <span className="truncate font-medium">{shownText}</span>
        <ChevronDown
          size={14}
          className={`text-[var(--app-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          style={{
            backgroundColor: 'var(--app-rail)',
            borderColor: 'var(--app-border-strong)',
          }}
          className={`absolute left-0 right-0 ${
            openUpward ? 'bottom-[calc(100%+5px)]' : 'top-[calc(100%+5px)]'
          } z-50 rounded-xl border shadow-2xl overflow-hidden`}
        >
          {allowCustomInput && (
            <div
              style={{ borderColor: 'var(--app-border)' }}
              className="p-1.5 border-b flex items-center gap-1.5"
            >
              <input
                type="text"
                autoFocus
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filterText.trim()) {
                    e.preventDefault();
                    onChange(filterText.trim());
                    setOpen(false);
                  }
                }}
                placeholder={customPlaceholder}
                style={{ backgroundColor: 'var(--app-card)' }}
                className="flex-1 px-2.5 py-1.5 rounded-lg text-xs text-[var(--app-text)] placeholder-[var(--app-subtle)] border-0 outline-none mono-num"
              />
              {filterText.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(filterText.trim());
                    setOpen(false);
                  }}
                  style={{
                    backgroundColor: 'var(--app-accent)',
                    color: 'var(--app-accent-fg)',
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold border-0 cursor-pointer shrink-0"
                >
                  使用
                </button>
              )}
            </div>
          )}

          {/* Smooth Up/Down Scrollable List */}
          <div className="max-h-[196px] overflow-y-auto p-1 space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-[11.5px] text-[var(--app-muted)] text-center">
                {filterText.trim()
                  ? `按回车直接使用自定义模型 "${filterText.trim()}"`
                  : '暂无匹配项'}
              </div>
            ) : (
              filtered.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--app-accent-soft)',
                            color: 'var(--app-accent-text)',
                          }
                        : undefined
                    }
                    className="w-full px-2.5 py-2 rounded-lg text-left border-0 cursor-pointer transition flex items-center justify-between gap-2 bg-transparent text-[var(--app-text)] hover:bg-[var(--app-card)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate flex items-center gap-1.5">
                        {opt.highlight && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </div>
                      {opt.sub && (
                        <div className="text-[11px] text-[var(--app-muted)] truncate mt-0.5">
                          {opt.sub}
                        </div>
                      )}
                    </div>
                    {active && <Check size={13} className="shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const SYSTEM_ACCENT_PRESETS = [
  { hex: '#F59E0B', label: '琥珀金' },
  { hex: '#3B82F6', label: '海洋蓝' },
  { hex: '#2563EB', label: '克莱因蓝' },
  { hex: '#10B981', label: '翡翠绿' },
  { hex: '#22C55E', label: '青柠绿' },
  { hex: '#06B6D4', label: '极光青' },
  { hex: '#8B5CF6', label: '电光紫' },
  { hex: '#F43F5E', label: '珊瑚粉' },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export const ModalsAndToasts: React.FC = () => {
  const {
    settingsOpen,
    settingsTab,
    setSettingsOpen,
    setSettingsTab,
    deleteConfirmTask,
    setDeleteConfirmTask,
    deleteTask,
    profile,
    health,
    updateProfile,
    refreshHealth,
    revealInFinder,
    pushToast,
    toasts,
    dismissToast,
  } = useStudioStore();

  const [displayName, setDisplayName] = useState('Local Workspace');
  const [avatarText, setAvatarText] = useState('SC');
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>('zh-CN');
  const [autoSynthesizeDefault, setAutoSynthesizeDefault] = useState(false);

  const [themeMode, setThemeMode] = useState<ThemeMode>('warm');
  const [accentColor, setAccentColor] = useState('#F59E0B');

  const [localProviderId, setLocalProviderId] = useState('ollama');
  const [localUrl, setLocalUrl] = useState('http://127.0.0.1:11434/v1');
  const [localModel, setLocalModel] = useState('qwen2:7b');
  const [showLocalUrlEdit, setShowLocalUrlEdit] = useState(false);

  const [cloudProviderId, setCloudProviderId] = useState('deepseek');
  const [cloudUrl, setCloudUrl] = useState('https://api.deepseek.com/v1');
  const [cloudKey, setCloudKey] = useState('');
  const [cloudModel, setCloudModel] = useState('deepseek-chat');
  const [showCloudUrlEdit, setShowCloudUrlEdit] = useState(false);

  const [defaultMode, setDefaultMode] = useState<'local' | 'cloud'>('local');
  const [whisperModel, setWhisperModel] = useState('base');
  const [asrMode, setAsrMode] = useState<AsrMode>('local');
  const [cloudAsrProviderId, setCloudAsrProviderId] = useState('groq_asr');
  const [cloudAsrUrl, setCloudAsrUrl] = useState('https://api.groq.com/openai/v1');
  const [cloudAsrKey, setCloudAsrKey] = useState('');
  const [cloudAsrModel, setCloudAsrModel] = useState('whisper-large-v3-turbo');
  const [showCloudAsrUrlEdit, setShowCloudAsrUrlEdit] = useState(false);
  const [testingAsr, setTestingAsr] = useState(false);
  const [asrTestMsg, setAsrTestMsg] = useState<string | null>(null);
  const [cookiesBrowser, setCookiesBrowser] = useState('');

  const [customExportDir, setCustomExportDir] = useState('');
  const [storageInfo, setStorageInfo] = useState<{
    effective_export_dir: string;
    default_export_dir: string;
    presets_paths: { label: string; path: string }[];
    cache_bytes: number;
    exports_bytes: number;
  } | null>(null);
  const [pickingFolder, setPickingFolder] = useState(false);

  const [testingLocal, setTestingLocal] = useState(false);
  const [localTestMsg, setLocalTestMsg] = useState<string | null>(null);
  const [testingCloud, setTestingCloud] = useState(false);
  const [cloudTestMsg, setCloudTestMsg] = useState<string | null>(null);

  const [alsoDeleteExports, setAlsoDeleteExports] = useState(false);

  const fetchStorageInfo = async () => {
    try {
      const r = await fetch('/api/system/storage-info');
      if (r.ok) setStorageInfo(await r.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (profile && settingsOpen) {
      setDisplayName(profile.display_name || 'Local Workspace');
      setAvatarText(profile.avatar_text || 'SC');
      setUiLanguage(profile.ui_language || 'zh-CN');
      setAutoSynthesizeDefault(Boolean(profile.auto_synthesize_default));
      setThemeMode(profile.theme_mode || 'warm');
      setAccentColor(profile.accent_color || '#F59E0B');
      const savedLocalUrl = profile.local_llm_base_url || 'http://127.0.0.1:11434/v1';
      setLocalUrl(savedLocalUrl);
      const matchedLocalProv = LOCAL_PROVIDERS.find(
        (p) => p.id !== 'custom_local' && p.baseUrl === savedLocalUrl
      );
      setLocalProviderId(matchedLocalProv ? matchedLocalProv.id : 'custom_local');
      setShowLocalUrlEdit(!matchedLocalProv);
      setLocalModel(profile.local_llm_model || 'qwen2:7b');

      const savedCloudUrl = profile.cloud_api_base_url || 'https://api.deepseek.com/v1';
      setCloudUrl(savedCloudUrl);
      const matchedCloudProv = CLOUD_PROVIDERS.find(
        (p) => p.id !== 'custom_cloud' && p.baseUrl === savedCloudUrl
      );
      setCloudProviderId(matchedCloudProv ? matchedCloudProv.id : 'custom_cloud');
      setShowCloudUrlEdit(!matchedCloudProv);
      setCloudKey(profile.cloud_api_key_masked || '');
      setCloudModel(profile.cloud_api_model || 'deepseek-chat');
      setDefaultMode(profile.default_llm_mode || 'local');
      setWhisperModel(profile.whisper_model || 'base');
      setAsrMode(profile.asr_mode || 'local');
      const savedAsrUrl = profile.cloud_asr_base_url || 'https://api.groq.com/openai/v1';
      setCloudAsrUrl(savedAsrUrl);
      const matchedAsrProv = CLOUD_ASR_PROVIDERS.find(
        (p) => p.id !== 'custom_asr' && p.baseUrl === savedAsrUrl
      );
      setCloudAsrProviderId(matchedAsrProv ? matchedAsrProv.id : 'custom_asr');
      setShowCloudAsrUrlEdit(!matchedAsrProv);
      setCloudAsrKey(profile.cloud_asr_api_key_masked || '');
      setCloudAsrModel(profile.cloud_asr_model || 'whisper-large-v3-turbo');
      setCookiesBrowser(profile.cookies_browser || '');
      setCustomExportDir(profile.custom_export_dir || '');
      setLocalTestMsg(null);
      setCloudTestMsg(null);
      setAsrTestMsg(null);
      refreshHealth();
      fetchStorageInfo();
    }
  }, [profile, settingsOpen]);

  useEffect(() => {
    setAlsoDeleteExports(false);
  }, [deleteConfirmTask?.id]);

  // Live theme preview while picking inside Settings!
  const previewAndSetTheme = (nextMode: ThemeMode, nextAccent: string) => {
    setThemeMode(nextMode);
    setAccentColor(nextAccent);
    applyThemeTokensToDOM(nextMode, nextAccent);
  };

  const handleCloseCancel = () => {
    // Revert unsaved visual preview back to stored profile if cancelled
    if (profile) {
      applyThemeTokensToDOM(profile.theme_mode || 'warm', profile.accent_color || '#F59E0B');
    }
    setSettingsOpen(false);
  };

  const handleSaveAll = async () => {
    await updateProfile({
      display_name: displayName,
      avatar_text: avatarText,
      ui_language: uiLanguage,
      auto_synthesize_default: autoSynthesizeDefault,
      theme_mode: themeMode,
      accent_color: accentColor,
      local_llm_base_url: localUrl,
      local_llm_model: localModel,
      cloud_api_base_url: cloudUrl,
      cloud_api_key: cloudKey,
      cloud_api_model: cloudModel,
      default_llm_mode: defaultMode,
      whisper_model: whisperModel,
      asr_mode: asrMode,
      cloud_asr_base_url: cloudAsrUrl,
      cloud_asr_api_key: cloudAsrKey,
      cloud_asr_model: cloudAsrModel,
      cookies_browser: cookiesBrowser,
      custom_export_dir: customExportDir,
    });
    setSettingsOpen(false);
  };

  const handlePickNativeFolder = async () => {
    setPickingFolder(true);
    try {
      const r = await fetch('/api/system/pick-folder', { method: 'POST' });
      if (r.ok) {
        const data = await r.json();
        if (!data.cancelled && data.path) {
          setCustomExportDir(data.path);
        }
      }
    } catch {
      pushToast('error', '打开系统文件夹选择器失败，可直接手动输入路径');
    } finally {
      setPickingFolder(false);
    }
  };

  const handleClearTempCache = async () => {
    const r = await fetch('/api/system/clear-cache', { method: 'POST' });
    if (r.ok) {
      const data = await r.json();
      pushToast('success', `已清理临时缓存（释放 ${formatBytes(data.freed_bytes)}）`);
      fetchStorageInfo();
    }
  };

  const handleTestLlm = async (mode: 'local' | 'cloud') => {
    if (mode === 'local') {
      setTestingLocal(true);
      setLocalTestMsg(null);
    } else {
      setTestingCloud(true);
      setCloudTestMsg(null);
    }

    try {
      const res = await fetch('/api/system/test-llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llm_mode: mode,
          base_url: mode === 'local' ? localUrl : cloudUrl,
          api_key: mode === 'cloud' ? cloudKey : undefined,
          model: mode === 'local' ? localModel : cloudModel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const msg = data.message || data.detail || `请求异常 (HTTP ${res.status})`;
      const prefix = data.ok ? '✓ ' : '✕ ';
      if (mode === 'local') setLocalTestMsg(prefix + msg);
      else setCloudTestMsg(prefix + msg);
    } catch {
      if (mode === 'local') setLocalTestMsg('✕ 连接测试请求失败');
      else setCloudTestMsg('✕ 连接测试请求失败');
    } finally {
      if (mode === 'local') setTestingLocal(false);
      else setTestingCloud(false);
    }
  };

  const handleTestCloudAsr = async () => {
    setTestingAsr(true);
    setAsrTestMsg(null);
    try {
      const res = await fetch('/api/system/test-asr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_url: cloudAsrUrl,
          api_key: cloudAsrKey,
          model: cloudAsrModel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const msg = data.message || data.detail || `请求异常 (HTTP ${res.status})`;
      setAsrTestMsg((data.ok ? '✓ ' : '✕ ') + msg);
    } catch {
      setAsrTestMsg('✕ 语音接口连接测试失败');
    } finally {
      setTestingAsr(false);
    }
  };

  const navItems: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: tKey(uiLanguage, 'tabGeneral'), icon: <SlidersHorizontal size={15} /> },
    { id: 'appearance', label: tKey(uiLanguage, 'tabAppearance'), icon: <Palette size={15} /> },
    { id: 'models', label: tKey(uiLanguage, 'tabModels'), icon: <Cpu size={15} /> },
    { id: 'storage', label: tKey(uiLanguage, 'tabStorage'), icon: <HardDrive size={15} /> },
    { id: 'guide', label: tKey(uiLanguage, 'tabGuide'), icon: <BookOpen size={15} /> },
  ];

  return (
    <>
      {/* Top-Right Toast Feedback Stack */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{
              backgroundColor: 'var(--app-card)',
              borderColor: 'var(--app-border-strong)',
              color: 'var(--app-text)',
            }}
            className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-2xl text-xs"
          >
            {t.type === 'success' && <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />}
            {t.type === 'error' && <AlertCircle size={15} className="text-red-400 shrink-0" />}
            {t.type === 'info' && (
              <Info size={15} style={{ color: 'var(--app-accent)' }} className="shrink-0" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="text-[var(--app-muted)] hover:text-[var(--app-text)] bg-transparent border-0 cursor-pointer p-0"
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>

      {/* ChatGPT-Style 2-Pane Multi-Tab Settings Modal */}
      {settingsOpen && (
        <div
          onClick={handleCloseCancel}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'var(--app-stage)',
              borderColor: 'var(--app-border-strong)',
              color: 'var(--app-text)',
            }}
            className="w-full max-w-[740px] h-[min(560px,88vh)] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div
              style={{ borderColor: 'var(--app-border)' }}
              className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
            >
              <span className="text-sm font-semibold">{tKey(uiLanguage, 'settingsEntry')}</span>
              <button
                onClick={handleCloseCancel}
                style={{ backgroundColor: 'var(--app-card)' }}
                className="p-1.5 rounded-lg text-[var(--app-muted)] hover:text-[var(--app-text)] border-0 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            {/* Modal 2-Column Body (ChatGPT Settings Layout) */}
            <div className="flex-1 min-h-0 flex">
              {/* Left Settings Category Sidebar */}
              <nav
                style={{
                  backgroundColor: 'var(--app-rail)',
                  borderColor: 'var(--app-border)',
                }}
                className="w-[190px] shrink-0 border-r p-3 space-y-1"
              >
                {navItems.map((item) => {
                  const active = settingsTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSettingsTab(item.id)}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--app-accent-soft)',
                              color: 'var(--app-accent-text)',
                            }
                          : undefined
                      }
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs cursor-pointer border-0 transition text-left ${
                        active
                          ? 'font-semibold'
                          : 'bg-transparent text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-card)]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              {/* Right Active Category Content Pane */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* -------------------------------------------------
                    TAB 1: 通用设置 (General & Language)
                    ------------------------------------------------- */}
                {settingsTab === 'general' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold">通用与界面语言</h4>
                      <p className="text-xs text-[var(--app-muted)] mt-0.5">
                        管理软件界面显示语言与默认自动化合成偏好（纯本地运行，免注册登录）
                      </p>
                    </div>

                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3.5"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold">界面显示语言 (Language)</div>
                          <div className="text-[11.5px] text-[var(--app-muted)] mt-0.5">
                            切换应用菜单、按钮与工作台界面文案语言
                          </div>
                        </div>
                        <select
                          value={uiLanguage}
                          onChange={(e) => setUiLanguage(e.target.value as UiLanguage)}
                          style={{
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'var(--app-border-strong)',
                          }}
                          className="px-3 py-1.5 rounded-xl border text-xs text-[var(--app-text)] outline-none cursor-pointer"
                        >
                          <option value="zh-CN">简体中文</option>
                          <option value="en">English</option>
                          <option value="es">Español</option>
                          <option value="ja">日本語</option>
                        </select>
                      </div>

                      <div
                        style={{ borderColor: 'var(--app-border)' }}
                        className="pt-3 border-t flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs font-semibold">导入后全自动合成视频</div>
                          <div className="text-[11.5px] text-[var(--app-muted)] mt-0.5">
                            关闭时（推荐）将在翻译完成后停在「待预览确认」，供你调好样式再合成
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={autoSynthesizeDefault}
                          onChange={(e) => setAutoSynthesizeDefault(e.target.checked)}
                          style={{ accentColor: 'var(--app-accent)' }}
                          className="w-4 h-4 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------
                    TAB 2: 外观与主题色 (Appearance & System Accent Color)
                    ------------------------------------------------- */}
                {settingsTab === 'appearance' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold">系统主题风格与强调色</h4>
                      <p className="text-xs text-[var(--app-muted)] mt-0.5">
                        自由切换明暗底色风格，以及自定义软件主色调（如蓝色、绿色、琥珀金、紫色等）
                      </p>
                    </div>

                    {/* Theme Base Mode Cards */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3"
                    >
                      <div className="text-xs font-semibold">界面底色主题</div>
                      <div className="grid grid-cols-3 gap-2.5">
                        {(
                          [
                            ['warm', '暖炭暗色', '#1B1815', '#F5F0EB'],
                            ['obsidian', '深邃曜石黑', '#11141B', '#F3F4F6'],
                            ['light', '清爽浅色', '#F7F8FA', '#111827'],
                          ] as [ThemeMode, string, string, string][]
                        ).map(([mKey, label, bgHex, fgHex]) => {
                          const active = themeMode === mKey;
                          return (
                            <button
                              key={mKey}
                              onClick={() => previewAndSetTheme(mKey, accentColor)}
                              style={{
                                borderColor: active ? 'var(--app-accent)' : 'var(--app-border)',
                                backgroundColor: active
                                  ? 'var(--app-accent-soft)'
                                  : 'var(--app-input)',
                              }}
                              className="p-2.5 rounded-xl border cursor-pointer text-left space-y-2 transition"
                            >
                              <div
                                style={{ backgroundColor: bgHex, color: fgHex }}
                                className="h-11 rounded-lg border border-black/20 p-2 flex items-end justify-between"
                              >
                                <span className="text-[10px] font-semibold">Aa</span>
                                <span
                                  style={{ backgroundColor: accentColor }}
                                  className="w-3.5 h-3.5 rounded-full"
                                />
                              </div>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[var(--app-text)]">{label}</span>
                                {active && (
                                  <Check size={13} style={{ color: 'var(--app-accent)' }} />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Accent Color Picker */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold">软件主题强调色</div>
                          <div className="text-[11.5px] text-[var(--app-muted)] mt-0.5">
                            控制全站按钮、滑块、Logo 与激活高亮颜色
                          </div>
                        </div>
                        <label
                          style={{
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'var(--app-border-strong)',
                          }}
                          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border cursor-pointer text-xs mono-num"
                        >
                          <span>自定义 {accentColor.toUpperCase()}</span>
                          <input
                            type="color"
                            value={accentColor}
                            onChange={(e) => previewAndSetTheme(themeMode, e.target.value)}
                            className="w-4 h-4 rounded cursor-pointer bg-transparent border-0 p-0"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-4 gap-2 pt-1">
                        {SYSTEM_ACCENT_PRESETS.map((ap) => {
                          const isSel = accentColor.toUpperCase() === ap.hex;
                          return (
                            <button
                              key={ap.hex}
                              onClick={() => previewAndSetTheme(themeMode, ap.hex)}
                              style={{
                                backgroundColor: isSel
                                  ? 'var(--app-accent-soft)'
                                  : 'var(--app-input)',
                                borderColor: isSel ? ap.hex : 'var(--app-border)',
                              }}
                              className="flex items-center gap-2 px-2.5 py-2 rounded-xl border cursor-pointer transition"
                            >
                              <span
                                style={{ backgroundColor: ap.hex }}
                                className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                              />
                              <span className="text-xs text-[var(--app-text)] truncate">
                                {ap.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------
                    TAB 3: 模型与引擎设置 (Scrollable Local & Cloud Providers/Models)
                    ------------------------------------------------- */}
                {settingsTab === 'models' && (
                  <div className="space-y-3.5">
                    <div>
                      <h4 className="text-sm font-semibold">大模型与语音识别引擎</h4>
                      <p className="text-xs text-[var(--app-muted)] mt-0.5">
                        上下滚动选择本地或云端服务商及模型名称，点击「测试连通性」即可验证
                      </p>
                    </div>

                    {/* Local LLM Card */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor:
                          defaultMode === 'local' ? 'var(--app-accent-border)' : 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="radio"
                            name="defaultLlm"
                            checked={defaultMode === 'local'}
                            onChange={() => setDefaultMode('local')}
                            style={{ accentColor: 'var(--app-accent)' }}
                          />
                          <span>本地大模型（免费离线 · 设为默认）</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowLocalUrlEdit((v) => !v)}
                            className="text-[11px] text-[var(--app-muted)] hover:text-[var(--app-text)] bg-transparent border-0 cursor-pointer"
                          >
                            {showLocalUrlEdit ? '收起端口' : '修改端口'}
                          </button>
                          <button
                            onClick={() => handleTestLlm('local')}
                            disabled={testingLocal}
                            style={{
                              backgroundColor: 'var(--app-input)',
                              borderColor: 'var(--app-border-strong)',
                              color: 'var(--app-accent-text)',
                            }}
                            className="px-2.5 py-1 rounded-lg border text-[11.5px] cursor-pointer inline-flex items-center gap-1"
                          >
                            {testingLocal && <Loader2 size={11} className="animate-spin" />}
                            <span>测试连通性</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            本地模型服务商（上下滚动选择）
                          </label>
                          <ScrollSelect
                            value={localProviderId}
                            options={LOCAL_PROVIDERS.map((p) => ({
                              value: p.id,
                              label: p.name,
                              sub: p.badge,
                            }))}
                            onChange={(pid) => {
                              setLocalProviderId(pid);
                              const found = LOCAL_PROVIDERS.find((x) => x.id === pid);
                              if (found && pid !== 'custom_local') {
                                setLocalUrl(found.baseUrl);
                                setShowLocalUrlEdit(false);
                              } else {
                                setShowLocalUrlEdit(true);
                              }
                            }}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            本地模型名称（向下滚动或输入）
                          </label>
                          <ScrollSelect
                            value={localModel}
                            displayLabel={localModel}
                            allowCustomInput
                            customPlaceholder="搜索或输入其他本地模型名…"
                            options={(() => {
                              const installed = health?.local_models || [];
                              const installedOpts: ScrollSelectOption[] = installed.map((m) => ({
                                value: m,
                                label: `${m}`,
                                sub: '本机已安装就绪',
                                highlight: true,
                              }));
                              const recOpts: ScrollSelectOption[] = RECOMMENDED_LOCAL_MODELS.filter(
                                (rm) => !installed.includes(rm.id)
                              ).map((rm) => ({
                                value: rm.id,
                                label: rm.id,
                                sub: rm.desc,
                              }));
                              return [...installedOpts, ...recOpts];
                            })()}
                            onChange={(m) => setLocalModel(m)}
                          />
                        </div>
                      </div>

                      {(showLocalUrlEdit || localProviderId === 'custom_local') && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            本地接口地址 (Base URL)
                          </label>
                          <input
                            type="text"
                            value={localUrl}
                            onChange={(e) => setLocalUrl(e.target.value)}
                            placeholder="http://127.0.0.1:11434/v1"
                            style={{
                              backgroundColor: 'var(--app-input)',
                              borderColor: 'var(--app-border-strong)',
                            }}
                            className="w-full px-3 py-1.5 rounded-xl border text-xs mono-num outline-none text-[var(--app-text)]"
                          />
                        </div>
                      )}

                      {localTestMsg && (
                        <div
                          className={`text-xs ${
                            localTestMsg.startsWith('✓') ? 'text-emerald-500' : 'text-red-400'
                          }`}
                        >
                          {localTestMsg}
                        </div>
                      )}
                    </div>

                    {/* Cloud API Card */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor:
                          defaultMode === 'cloud' ? 'var(--app-accent-border)' : 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="radio"
                            name="defaultLlm"
                            checked={defaultMode === 'cloud'}
                            onChange={() => setDefaultMode('cloud')}
                            style={{ accentColor: 'var(--app-accent)' }}
                          />
                          <span>云端大模型 API（设为默认）</span>
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowCloudUrlEdit((v) => !v)}
                            className="text-[11px] text-[var(--app-muted)] hover:text-[var(--app-text)] bg-transparent border-0 cursor-pointer"
                          >
                            {showCloudUrlEdit ? '收起地址' : '自定义地址'}
                          </button>
                          <button
                            onClick={() => handleTestLlm('cloud')}
                            disabled={testingCloud}
                            style={{
                              backgroundColor: 'var(--app-input)',
                              borderColor: 'var(--app-border-strong)',
                              color: 'var(--app-accent-text)',
                            }}
                            className="px-2.5 py-1 rounded-lg border text-[11.5px] cursor-pointer inline-flex items-center gap-1"
                          >
                            {testingCloud && <Loader2 size={11} className="animate-spin" />}
                            <span>测试连通性</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            云端服务商（上下滚动选择）
                          </label>
                          <ScrollSelect
                            value={cloudProviderId}
                            options={CLOUD_PROVIDERS.map((p) => ({
                              value: p.id,
                              label: p.name,
                              sub: p.badge,
                            }))}
                            onChange={(pid) => {
                              setCloudProviderId(pid);
                              const found = CLOUD_PROVIDERS.find((x) => x.id === pid);
                              if (found && pid !== 'custom_cloud') {
                                setCloudUrl(found.baseUrl);
                                if (found.models.length > 0) {
                                  setCloudModel(found.models[0].id);
                                }
                                setShowCloudUrlEdit(false);
                              } else {
                                setShowCloudUrlEdit(true);
                              }
                            }}
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            模型名称（向下滚动或输入）
                          </label>
                          <ScrollSelect
                            value={cloudModel}
                            displayLabel={cloudModel}
                            allowCustomInput
                            customPlaceholder="搜索或直接输入任意模型 ID…"
                            options={(() => {
                              const curProv = CLOUD_PROVIDERS.find((p) => p.id === cloudProviderId);
                              const list: ModelOption[] =
                                curProv && curProv.models.length > 0
                                  ? curProv.models
                                  : CLOUD_PROVIDERS.flatMap((p) => p.models);
                              return list.map((m) => ({
                                value: m.id,
                                label: m.id,
                                sub: m.desc,
                              }));
                            })()}
                            onChange={(m) => setCloudModel(m)}
                          />
                        </div>
                      </div>

                      {(showCloudUrlEdit || cloudProviderId === 'custom_cloud') && (
                        <div className="space-y-1">
                          <label className="text-[11px] text-[var(--app-muted)]">
                            API 接口地址 (Base URL)
                          </label>
                          <input
                            type="text"
                            value={cloudUrl}
                            onChange={(e) => setCloudUrl(e.target.value)}
                            placeholder="https://api.openai.com/v1"
                            style={{
                              backgroundColor: 'var(--app-input)',
                              borderColor: 'var(--app-border-strong)',
                            }}
                            className="w-full px-3 py-1.5 rounded-xl border text-xs mono-num outline-none text-[var(--app-text)]"
                          />
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-[11px] text-[var(--app-muted)]">API Key 密钥</label>
                        <input
                          type="password"
                          value={cloudKey}
                          onChange={(e) => setCloudKey(e.target.value)}
                          placeholder="粘贴对应服务商的 API Key (如 sk-...)"
                          style={{
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'var(--app-border-strong)',
                          }}
                          className="w-full px-3 py-1.5 rounded-xl border text-xs mono-num outline-none text-[var(--app-text)]"
                        />
                      </div>

                      {cloudTestMsg && (
                        <div
                          className={`text-xs ${
                            cloudTestMsg.startsWith('✓') ? 'text-emerald-500' : 'text-red-400'
                          }`}
                        >
                          {cloudTestMsg}
                        </div>
                      )}
                    </div>

                    {/* Speech Recognition (ASR): Cloud API vs Local Whisper */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor:
                          asrMode === 'cloud' ? 'var(--app-accent-border)' : 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[var(--app-text)]">
                            语音识别引擎（无原生字幕时提取原声对白）
                          </div>
                          <div className="text-[11px] text-[var(--app-muted)] mt-0.5">
                            电脑跑不动本地模型或处理长视频时，强烈建议切换为「云端语音识别 API」（零本机 CPU 负担）
                          </div>
                        </div>

                        <div
                          style={{
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'var(--app-border-strong)',
                          }}
                          className="inline-flex rounded-xl p-0.5 border"
                        >
                          <button
                            type="button"
                            onClick={() => setAsrMode('cloud')}
                            style={
                              asrMode === 'cloud'
                                ? {
                                    backgroundColor: 'var(--app-accent)',
                                    color: 'var(--app-accent-fg)',
                                  }
                                : undefined
                            }
                            className="px-3 py-1.5 rounded-[9px] text-xs font-semibold cursor-pointer border-0 transition bg-transparent text-[var(--app-muted)]"
                          >
                            云端语音 API（极速免算力）
                          </button>
                          <button
                            type="button"
                            onClick={() => setAsrMode('local')}
                            style={
                              asrMode === 'local'
                                ? {
                                    backgroundColor: 'var(--app-accent)',
                                    color: 'var(--app-accent-fg)',
                                  }
                                : undefined
                            }
                            className="px-3 py-1.5 rounded-[9px] text-xs font-semibold cursor-pointer border-0 transition bg-transparent text-[var(--app-muted)]"
                          >
                            本地离线 Whisper
                          </button>
                        </div>
                      </div>

                      {asrMode === 'cloud' ? (
                        <div className="space-y-3 pt-1">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] text-[var(--app-muted)]">
                                云端语音服务商（上下滚动选择）
                              </label>
                              <ScrollSelect
                                value={cloudAsrProviderId}
                                options={CLOUD_ASR_PROVIDERS.map((p) => ({
                                  value: p.id,
                                  label: p.name,
                                  sub: p.badge,
                                }))}
                                onChange={(pid) => {
                                  setCloudAsrProviderId(pid);
                                  const found = CLOUD_ASR_PROVIDERS.find((x) => x.id === pid);
                                  if (found && pid !== 'custom_asr') {
                                    setCloudAsrUrl(found.baseUrl);
                                    if (found.models.length > 0) {
                                      setCloudAsrModel(found.models[0].id);
                                    }
                                    setShowCloudAsrUrlEdit(false);
                                  } else {
                                    setShowCloudAsrUrlEdit(true);
                                  }
                                }}
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] text-[var(--app-muted)]">
                                语音识别模型（可搜索或自定义输入）
                              </label>
                              <ScrollSelect
                                value={cloudAsrModel}
                                displayLabel={cloudAsrModel}
                                allowCustomInput
                                customPlaceholder="输入模型 ID (如 whisper-large-v3-turbo)…"
                                options={(() => {
                                  const curProv = CLOUD_ASR_PROVIDERS.find(
                                    (p) => p.id === cloudAsrProviderId
                                  );
                                  const list: ModelOption[] =
                                    curProv && curProv.models.length > 0
                                      ? curProv.models
                                      : CLOUD_ASR_PROVIDERS.flatMap((p) => p.models);
                                  return list.map((m) => ({
                                    value: m.id,
                                    label: m.id,
                                    sub: m.desc,
                                  }));
                                })()}
                                onChange={(m) => setCloudAsrModel(m)}
                              />
                            </div>
                          </div>

                          {(showCloudAsrUrlEdit || cloudAsrProviderId === 'custom_asr') && (
                            <div className="space-y-1">
                              <label className="text-[11px] text-[var(--app-muted)]">
                                语音 API 接口地址 (Base URL)
                              </label>
                              <input
                                type="text"
                                value={cloudAsrUrl}
                                onChange={(e) => setCloudAsrUrl(e.target.value)}
                                placeholder="https://api.groq.com/openai/v1"
                                style={{
                                  backgroundColor: 'var(--app-input)',
                                  borderColor: 'var(--app-border-strong)',
                                }}
                                className="w-full px-3 py-1.5 rounded-xl border text-xs mono-num outline-none text-[var(--app-text)]"
                              />
                            </div>
                          )}

                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[11px] text-[var(--app-muted)] truncate">
                                语音识别 API Key（同服务商可留空复用）
                              </label>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setShowCloudAsrUrlEdit((v) => !v)}
                                  className="text-[11px] text-[var(--app-muted)] hover:text-[var(--app-text)] bg-transparent border-0 cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  {showCloudAsrUrlEdit ? '收起地址' : '自定义地址'}
                                </button>
                                <button
                                  type="button"
                                  onClick={handleTestCloudAsr}
                                  disabled={testingAsr}
                                  style={{
                                    backgroundColor: 'var(--app-input)',
                                    borderColor: 'var(--app-border-strong)',
                                    color: 'var(--app-accent-text)',
                                  }}
                                  className="px-2.5 py-1 rounded-lg border text-[11.5px] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                >
                                  {testingAsr && <Loader2 size={11} className="animate-spin" />}
                                  <span>测试语音接口</span>
                                </button>
                              </div>
                            </div>
                            <input
                              type="password"
                              value={cloudAsrKey}
                              onChange={(e) => setCloudAsrKey(e.target.value)}
                              placeholder="粘贴对应语音服务商 API Key (如 gsk_... 或 sk-...)"
                              style={{
                                backgroundColor: 'var(--app-input)',
                                borderColor: 'var(--app-border-strong)',
                              }}
                              className="w-full px-3 py-1.5 rounded-xl border text-xs mono-num outline-none text-[var(--app-text)]"
                            />
                          </div>

                          {asrTestMsg && (
                            <div
                              className={`text-xs ${
                                asrTestMsg.startsWith('✓') ? 'text-emerald-500' : 'text-red-400'
                              }`}
                            >
                              {asrTestMsg}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <div className="space-y-1">
                            <label className="text-[11px] text-[var(--app-muted)]">
                              本地离线 Whisper 模型体积
                            </label>
                            <ScrollSelect
                              value={whisperModel}
                              options={[
                                { value: 'tiny', label: 'tiny', sub: '超轻省资源 · 老电脑应急可用' },
                                { value: 'base', label: 'base', sub: '轻量极速 · 日常短片推荐' },
                                { value: 'small', label: 'small', sub: '均衡准确 · 占用算力中等' },
                                { value: 'medium', label: 'medium', sub: '高精度 · 需较强电脑性能' },
                              ]}
                              onChange={(val) => setWhisperModel(val)}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] text-[var(--app-muted)]">
                              在线平台辅助 Cookies (YouTube / B站 / X 等)
                            </label>
                            <ScrollSelect
                              value={cookiesBrowser}
                              options={[
                                { value: '', label: '默认直连', sub: '公开视频无需读取浏览器' },
                                { value: 'chrome', label: 'Chrome 浏览器', sub: '受限视频自动回退读取' },
                                { value: 'safari', label: 'Safari 浏览器', sub: '受限视频自动回退读取' },
                                { value: 'edge', label: 'Edge 浏览器', sub: '受限视频自动回退读取' },
                              ]}
                              onChange={(val) => setCookiesBrowser(val)}
                            />
                          </div>
                        </div>
                      )}

                      {asrMode === 'cloud' && (
                        <div
                          style={{ borderColor: 'var(--app-border)' }}
                          className="pt-2.5 border-t flex items-center justify-between gap-3"
                        >
                          <span className="text-[11px] text-[var(--app-muted)]">
                            在线平台辅助 Cookies (YouTube / B站 / X 等受限视频可选)
                          </span>
                          <div className="w-[210px]">
                            <ScrollSelect
                              value={cookiesBrowser}
                              options={[
                                { value: '', label: '默认直连', sub: '公开视频无需读取浏览器' },
                                { value: 'chrome', label: 'Chrome 浏览器', sub: '受限视频自动回退读取' },
                                { value: 'safari', label: 'Safari 浏览器', sub: '受限视频自动回退读取' },
                                { value: 'edge', label: 'Edge 浏览器', sub: '受限视频自动回退读取' },
                              ]}
                              onChange={(val) => setCookiesBrowser(val)}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------
                    TAB 4: 存储位置与空间管理 (Storage & Export Paths)
                    ------------------------------------------------- */}
                {settingsTab === 'storage' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold">视频与字幕存储位置</h4>
                      <p className="text-xs text-[var(--app-muted)] mt-0.5">
                        自定义合成后的成品 MP4 与 SRT / ASS 字幕保存路径，或清理临时音频缓存
                      </p>
                    </div>

                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3.5"
                    >
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold block">
                          成品视频与字幕导出目录
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={customExportDir}
                            onChange={(e) => setCustomExportDir(e.target.value)}
                            placeholder={
                              storageInfo?.default_export_dir ||
                              '留空则使用应用默认 workspace/exports 目录'
                            }
                            style={{
                              backgroundColor: 'var(--app-input)',
                              borderColor: 'var(--app-border-strong)',
                            }}
                            className="flex-1 px-3 py-2 rounded-xl border text-xs mono-num text-[var(--app-text)] outline-none"
                          />
                          <button
                            type="button"
                            disabled={pickingFolder}
                            onClick={handlePickNativeFolder}
                            style={{
                              backgroundColor: 'var(--app-accent)',
                              color: 'var(--app-accent-fg)',
                            }}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold border-0 cursor-pointer shrink-0 hover:opacity-90"
                          >
                            {pickingFolder ? '选择中…' : '浏览选择文件夹…'}
                          </button>
                        </div>
                      </div>

                      {storageInfo?.presets_paths && (
                        <div className="space-y-1.5">
                          <span className="text-[11px] text-[var(--app-muted)] block">
                            快捷常用位置：
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {storageInfo.presets_paths.map((pp) => {
                              const active = customExportDir === pp.path;
                              return (
                                <button
                                  key={pp.label}
                                  onClick={() => setCustomExportDir(pp.path)}
                                  style={
                                    active
                                      ? {
                                          backgroundColor: 'var(--app-accent-soft)',
                                          borderColor: 'var(--app-accent)',
                                          color: 'var(--app-accent-text)',
                                        }
                                      : {
                                          backgroundColor: 'var(--app-input)',
                                          borderColor: 'var(--app-border)',
                                        }
                                  }
                                  className="px-2.5 py-1 rounded-lg border text-[11.5px] text-[var(--app-text)] cursor-pointer"
                                >
                                  {pp.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div
                        style={{ borderColor: 'var(--app-border)' }}
                        className="pt-3 border-t flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="text-[var(--app-muted)]">当前实际生效路径：</div>
                          <div className="mono-num text-[11px] text-[var(--app-text)] truncate mt-0.5">
                            {customExportDir || storageInfo?.effective_export_dir || '默认导出目录'}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            revealInFinder(customExportDir || storageInfo?.effective_export_dir)
                          }
                          style={{
                            backgroundColor: 'var(--app-input)',
                            borderColor: 'var(--app-border-strong)',
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs text-[var(--app-text)] cursor-pointer shrink-0"
                        >
                          <FolderOpen size={13} />
                          <span>在 Finder 打开</span>
                        </button>
                      </div>
                    </div>

                    {/* Storage Space & Temp Cache Cleanup */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="font-semibold">本地磁盘占用统计</div>
                        <div className="text-[var(--app-muted)] mono-num">
                          已导出成品：{formatBytes(storageInfo?.exports_bytes || 0)} · 原素材与临时缓存：
                          {formatBytes(storageInfo?.cache_bytes || 0)}
                        </div>
                      </div>
                      <button
                        onClick={handleClearTempCache}
                        style={{
                          backgroundColor: 'var(--app-input)',
                          borderColor: 'var(--app-border-strong)',
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs text-[var(--app-text)] hover:text-red-400 cursor-pointer shrink-0"
                      >
                        <Trash2 size={13} />
                        <span>清理临时缓存</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* -------------------------------------------------
                    TAB 5: 用户操作指南 (User Guide & Capabilities)
                    ------------------------------------------------- */}
                {settingsTab === 'guide' && (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold">SubCraft Studio 用户操作指南</h4>
                        <p className="text-xs text-[var(--app-muted)] mt-0.5">
                          纯本地运行、免登录、所见即所得的双语视频字幕翻译与合成工作台
                        </p>
                      </div>
                      <a
                        href={GITHUB_REPO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          backgroundColor: 'var(--app-card)',
                          borderColor: 'var(--app-border-strong)',
                          color: 'var(--app-accent-text)',
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium no-underline shrink-0 hover:opacity-90"
                      >
                        <span>访问 GitHub 开源地址</span>
                        <ExternalLink size={12} />
                      </a>
                    </div>

                    {/* Section 1: What This App Can Do */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-3"
                    >
                      <div className="text-xs font-semibold">一、这个应用可以做什么？</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div
                          style={{ backgroundColor: 'var(--app-input)' }}
                          className="p-3 rounded-xl space-y-1"
                        >
                          <div style={{ color: 'var(--app-accent-text)' }} className="font-semibold">
                            1. 多平台在线链接与本地视频导入
                          </div>
                          <p className="text-[var(--app-muted)] leading-relaxed">
                            不局限于 YouTube，支持 B站、TikTok、抖音、X (Twitter)、Vimeo、TED 等主流平台视频链接批量下载，也可直接拖入本地视频及 .srt 字幕。
                          </p>
                        </div>

                        <div
                          style={{ backgroundColor: 'var(--app-input)' }}
                          className="p-3 rounded-xl space-y-1"
                        >
                          <div style={{ color: 'var(--app-accent-text)' }} className="font-semibold">
                            2. 原声语言自动识别与 36+ 目标语言互译
                          </div>
                          <p className="text-[var(--app-muted)] leading-relaxed">
                            无需手动指定源视频语言，系统自动识别英、日、韩、西、法、德、中、粤等任意语种原声并生成精准时间轴，一键翻译为 36+ 种目标语言。
                          </p>
                        </div>

                        <div
                          style={{ backgroundColor: 'var(--app-input)' }}
                          className="p-3 rounded-xl space-y-1"
                        >
                          <div style={{ color: 'var(--app-accent-text)' }} className="font-semibold">
                            3. 本地模型与云端 API 双通道翻译
                          </div>
                          <p className="text-[var(--app-muted)] leading-relaxed">
                            自由选择本机 Ollama 免费离线翻译，或接入 DeepSeek / OpenAI / Gemini API 翻译为中、西、日等多国语言。
                          </p>
                        </div>

                        <div
                          style={{ backgroundColor: 'var(--app-input)' }}
                          className="p-3 rounded-xl space-y-1"
                        >
                          <div style={{ color: 'var(--app-accent-text)' }} className="font-semibold">
                            4. 1:1 实时排版、全屏预览与合成
                          </div>
                          <p className="text-[var(--app-muted)] leading-relaxed">
                            独立调节译/原文字体、14+ 色彩、字号与双语间距，支持全屏预览与逐句改字，满意后再合成 MP4 与字幕。
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Section 2: How to Use Step by Step */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-2.5 text-xs"
                    >
                      <div className="font-semibold">二、快速上手操作步骤</div>
                      <ol className="space-y-2 text-[var(--app-muted)] leading-relaxed list-decimal pl-4">
                        <li>
                          <strong className="text-[var(--app-text)]">先配模型与存储目录</strong>：在当前设置弹窗切到「模型与引擎」，选好本地 Ollama 模型或填入云端 API Key（点“测试连通性”确认正常）；可在「存储位置」自定义导出文件夹。
                        </li>
                        <li>
                          <strong className="text-[var(--app-text)]">导入单条或批量视频</strong>：在左侧点「新建视频翻译」，粘贴 YouTube / B站 / TikTok / X / Vimeo 等视频链接（每行一条可批量排队）或拖入本地视频，直接选择目标语言（原声语言全自动识别）后点击「开始提取并预览」。
                        </li>
                        <li>
                          <strong className="text-[var(--app-text)]">实时调样式与校对文本</strong>：翻译完成后进入预览画面，在右侧调整译/原文字体、颜色、字号、上下顺序和双语间距（双击画面或按 <code className="mono-num">F</code> 可全屏查看）；切到「双语字幕微调」可逐句改字或单句 AI 重译。
                        </li>
                        <li>
                          <strong className="text-[var(--app-text)]">确认合成或批量免预览直出</strong>：点右下角「确认预览效果 · 开始合成视频」即可导出高清硬字幕 MP4 与 .srt / .ass 字幕。若已保存满意的预设、想多视频免预览直接合成，只需在「通用设置」或「批量队列」勾选全自动合成开关。
                        </li>
                      </ol>
                    </div>

                    {/* Section 3: Keyboard Shortcuts */}
                    <div
                      style={{
                        backgroundColor: 'var(--app-card)',
                        borderColor: 'var(--app-border)',
                      }}
                      className="p-4 rounded-2xl border space-y-2 text-xs"
                    >
                      <div className="font-semibold">三、常用快捷键</div>
                      <div className="grid grid-cols-2 gap-2 text-[var(--app-muted)]">
                        <div>
                          <span className="mono-num px-1.5 py-0.5 rounded bg-[var(--app-input)] text-[var(--app-text)]">
                            Space
                          </span>{' '}
                          播放 / 暂停预览视频
                        </div>
                        <div>
                          <span className="mono-num px-1.5 py-0.5 rounded bg-[var(--app-input)] text-[var(--app-text)]">
                            F
                          </span>{' '}
                          或双击画面：全屏预览
                        </div>
                        <div>
                          <span className="mono-num px-1.5 py-0.5 rounded bg-[var(--app-input)] text-[var(--app-text)]">
                            ← / →
                          </span>{' '}
                          快速跳转上 / 下一句字幕
                        </div>
                        <div>
                          <span className="mono-num px-1.5 py-0.5 rounded bg-[var(--app-input)] text-[var(--app-text)]">
                            Cmd + Z
                          </span>{' '}
                          撤销样式或字幕修改
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                backgroundColor: 'var(--app-rail)',
                borderColor: 'var(--app-border)',
              }}
              className="px-5 py-3 border-t flex items-center justify-end gap-2.5 shrink-0"
            >
              <button
                onClick={handleCloseCancel}
                style={{ backgroundColor: 'var(--app-card)' }}
                className="px-4 py-1.5 rounded-xl text-xs text-[var(--app-muted)] hover:text-[var(--app-text)] border-0 cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleSaveAll}
                style={{
                  backgroundColor: 'var(--app-accent)',
                  color: 'var(--app-accent-fg)',
                }}
                className="px-5 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer hover:opacity-90"
              >
                保存全部设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Delete Confirmation Modal */}
      {deleteConfirmTask && (
        <div
          onClick={() => setDeleteConfirmTask(null)}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'var(--app-stage)',
              borderColor: 'var(--app-border-strong)',
              color: 'var(--app-text)',
            }}
            className="w-full max-w-[400px] rounded-2xl border p-5 shadow-2xl space-y-4"
          >
            <div className="text-sm font-semibold">
              确认移除任务《{deleteConfirmTask.title}》？
            </div>
            <p className="text-xs text-[var(--app-muted)] leading-relaxed">
              移除后将清理该任务的队列记录与临时缓存文件。
            </p>
            {deleteConfirmTask.status === 'completed' && (
              <label
                style={{ backgroundColor: 'var(--app-card)' }}
                className="flex items-center gap-2 text-xs cursor-pointer p-2.5 rounded-xl"
              >
                <input
                  type="checkbox"
                  checked={alsoDeleteExports}
                  onChange={(e) => setAlsoDeleteExports(e.target.checked)}
                  className="accent-red-500 cursor-pointer"
                />
                <span>同时删除本地已导出的成品 MP4 与字幕文件</span>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirmTask(null)}
                style={{ backgroundColor: 'var(--app-card)' }}
                className="px-3.5 py-1.5 rounded-xl text-xs text-[var(--app-muted)] border-0 cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={() => deleteTask(deleteConfirmTask.id, alsoDeleteExports)}
                className="px-4 py-1.5 rounded-xl bg-red-500 hover:bg-red-400 text-white text-xs font-semibold border-0 cursor-pointer"
              >
                确认移除
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
