export type DisplayMode = 'bilingual' | 'target_only' | 'source_only';
export type BilingualOrder = 'target_top' | 'source_top';
export type LlmMode = 'local' | 'cloud';
export type AsrMode = 'local' | 'cloud';
export type UiLanguage = 'zh-CN' | 'en' | 'es' | 'ja';
export type ThemeMode = 'warm' | 'obsidian' | 'light';

export type TaskStatus =
  | 'queued'
  | 'downloading'
  | 'transcribing'
  | 'translating'
  | 'ready_to_preview'
  | 'queued_synthesize'
  | 'synthesizing'
  | 'completed'
  | 'failed';

export interface SubtitleCue {
  index: number;
  start_ms: number;
  end_ms: number;
  source_text: string;
  target_text: string;
}

export interface StyleConfig {
  display_mode: DisplayMode;
  bilingual_order: BilingualOrder;
  font_family: string;
  target_font_family: string;
  source_font_family: string;
  target_font_size: number;
  source_font_size: number;
  target_color: string;
  source_color: string;
  stroke_color: string;
  stroke_width: number;
  bg_opacity: number;
  bilingual_gap: number;
  line_spacing: number;
  bottom_margin: number;
}

export interface ExportOptions {
  resolution: 'original' | '1080p' | '720p';
  quality: 'high' | 'standard';
  export_srt: boolean;
  export_ass: boolean;
}

export interface OutputSubFile {
  name: string;
  path: string;
  url: string;
}

export interface VideoTask {
  id: string;
  title: string;
  source_type: 'local' | 'youtube';
  source_url: string | null;
  video_path: string | null;
  video_url: string | null;
  duration_sec: number;
  width: number;
  height: number;
  status: TaskStatus;
  progress: number;
  failed_stage: string | null;
  error_message: string | null;
  source_lang: string;
  target_lang: string;
  asr_mode?: AsrMode | '';
  llm_mode: LlmMode;
  llm_model: string;
  cues: SubtitleCue[];
  style_config: StyleConfig;
  export_options: ExportOptions;
  auto_synthesize: boolean;
  output_video_path: string | null;
  output_video_url: string | null;
  output_sub_paths: string[];
  output_sub_files: OutputSubFile[];
  created_at: string;
  updated_at: string;
}

export interface StylePreset extends StyleConfig {
  id: string;
  name: string;
  is_builtin: boolean;
  updated_at: string;
}

export interface WorkspaceProfile {
  id: number;
  display_name: string;
  avatar_text: string;
  is_logged_in: boolean;
  local_llm_base_url: string;
  local_llm_model: string;
  cloud_api_base_url: string;
  cloud_api_key_masked: string;
  has_cloud_api_key: boolean;
  cloud_api_model: string;
  default_llm_mode: LlmMode;
  whisper_model: string;
  asr_mode: AsrMode;
  cloud_asr_base_url: string;
  cloud_asr_api_key_masked: string;
  has_cloud_asr_api_key: boolean;
  cloud_asr_model: string;
  cookies_browser: string;
  default_preset_id: string;
  auto_synthesize_default: boolean;
  ui_language: UiLanguage;
  theme_mode: ThemeMode;
  accent_color: string;
  custom_export_dir: string;
}

export interface SystemHealth {
  ffmpeg: boolean;
  ffmpeg_path: string | null;
  ffprobe: boolean;
  yt_dlp: boolean;
  whisper: boolean;
  ollama_reachable: boolean;
  local_models: string[];
  exports_dir: string;
  default_exports_dir?: string;
  all_core_ready: boolean;
}

export type ActiveNav = 'home' | 'presets' | 'queue' | 'exports' | 'preview';
export type InspectorTab = 'style' | 'subtitles';
export type SettingsTab = 'general' | 'appearance' | 'models' | 'storage' | 'guide';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
