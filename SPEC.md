# SubCraft Studio - 工程规格说明书（SPEC）

## 1. 项目定位与目标场景
- **核心价值**：一站式解决外语视频（含无原生字幕的纯口播视频）的字幕提取、大模型双语翻译、**所见即所得样式与间距实时预览**及高清硬字幕合成，彻底告别传统开源视频翻译工具界面杂乱与“盲调参数反复重压”的割裂体验。
- **目标用户与使用场景**：需要将 YouTube 英文视频或本地外语视频快速转化为带精致双语/单语字幕（中文、西班牙语、日语等）的工作者、内容创作者与学习者；支持单视频精细排版预览后再合成，也支持多视频批量排队处理。
- **运行形态**：本地桌面级 Web 工作台（React 现代浏览器前端 + Python FastAPI 本地轻量后端，音视频下载、语音识别与压制 100% 在本机完成，后续可平滑封装为独立桌面 App）。

---

## 2. MVP 核心用户路径（Step-by-Step）
1. **极简首页启动（两栏模式）**：打开应用，默认呈现「第一栏左侧个人与导航栏 + 第二栏全宽居中类 ChatGPT 大圆角导入框」（此时**默认隐藏第三栏**）；后台静默完成本机环境健康检测（FFmpeg、yt-dlp、Whisper、本地 Ollama 连接状态）并在左下角以状态指示点反馈。
2. **导入视频与创建队列**：用户在中央导入框粘贴一个或多个 YouTube 视频链接，或拖入/上传本地视频文件（`.mp4` / `.mov` / `.mkv`），可选附带上传已有原文字幕（`.srt` / `.vtt`）；确认翻译模型（本地大模型或云端 API）与目标语言（如简体中文 / 西班牙语 / 日语）后提交。
3. **后台串行提取与翻译（两段式暂停或全自动）**：任务进入左侧「当前队列」按串行依次处理：
   - 若用户附带上传了英文字幕 → 直接解析时间轴；
   - 若为 YouTube 链接且未上传字幕 → 调用 `yt-dlp` 下载视频并优先拉取平台英文字幕；
   - 若视频无任何字幕（纯英文口播）→ 自动提取音轨并调用本地 Whisper 语音识别生成精确时间轴英文字幕；
   - 调用选定的本地大模型或云端 API 按上下文分块翻译为目标语言，持久化写入本地 SQLite，并默认停在 **`待预览确认`** 状态（若开启了队列「套用预设全自动压制到底」开关，则自动进入合成步骤）。
4. **实时排版预览与轻量校对（自动展开第三栏）**：用户点击左侧任一 `待预览确认`（或已完成翻译）的任务，中央切换为 16:9 实时视频预览主舞台，同时**右侧平滑展开第三栏「样式与间距 / 双语字幕微调」面板**：
   - 实时拖动调整**字幕字体、译文/原文颜色、译文/原文字号、双语间距（译文 ↔ 原文间距）、行距、距画面底部距离、背景底框浓度**，或切换显示组合（双语对照 / 仅译文 / 仅原文）；
   - 切到「双语字幕微调」标签可点击任意一句跳转视频时间点，并直接修改错别字或断句，中央画面实时无延迟同步。
5. **确认合成与多格式导出**：预览满意后，在第三栏底部确认导出分辨率/画质（原画质 / 1080p / 720p）与附加导出项（同步生成双语/单语 `.srt` 与 `.ass` 字幕文件），点击「确认预览效果 · 开始合成视频」（或在队列触发批量合成）；后端按预览参数 1:1 换算生成 ASS 样式脚本并调用 FFmpeg 烧录输出成品 MP4，完成后支持在线回放、直接下载或一键在 Finder 中定位成品目录。

---

## 3. 明确不做什么（Anti-Scope）
- **不做远程账号服务器与跨设备云同步**：第一栏左下角的「个人登录/账户」采用本地个人工作区资料持久化方案（免注册开箱即用，API Key 与预设安全存储在本机）。
- **不做 AI 语音配音（TTS）与音色克隆/对口型**：第一版专注字幕提取、高质量文本翻译、视觉排版与硬字幕压制。
- **不做多轨道视频剪辑时间线**：不提供视频画面分割裁剪、转场特效、贴纸或多音轨混音功能。
- **不做重度多视频并行同时压制**：批量队列后台采用串行执行（同一时刻只跑 1 个重算力转写/FFmpeg 合成任务），防止跑满本机内存与显存导致卡死。
- **不做手机移动端适配**：专注桌面与笔记本宽屏（macOS / PC 桌面浏览器）操作体验。

---

## 4. 数据结构定义

### 实体 1：`VideoTask`（视频翻译任务）
| 字段名 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | `string` | 是 | 任务唯一标识（UUID） |
| `title` | `string` | 是 | 视频标题（本地文件名或 YouTube 解析标题） |
| `source_type` | `'local' \| 'youtube'` | 是 | 视频来源类型 |
| `source_url` | `string \| null` | 否 | 在线视频原始 URL（本地上传为空） |
| `video_path` | `string \| null` | 否 | 本地工作区原视频存储相对路径 |
| `duration_sec` | `number` | 否 | 视频总时长（秒） |
| `width` / `height` | `number` | 否 | 原视频宽高像素（用于字幕比例 1:1 换算） |
| `status` | `string` | 是 | `'queued' \| 'downloading' \| 'transcribing' \| 'translating' \| 'ready_to_preview' \| 'synthesizing' \| 'completed' \| 'failed'` |
| `progress` | `number` | 是 | 当前阶段进度百分比 `0 ~ 100` |
| `failed_stage` | `string \| null` | 否 | 失败所在步骤（用于单任务断点续跑重试） |
| `error_message` | `string \| null` | 否 | 面向用户的可读错误原因 |
| `source_lang` | `string` | 是 | 原文语言代码（默认 `'en'`） |
| `target_lang` | `string` | 是 | 目标翻译语言代码（如 `'zh-CN'` / `'es'` / `'ja'`） |
| `llm_mode` | `'local' \| 'cloud'` | 是 | 本任务选用的大模型通道 |
| `llm_model` | `string` | 是 | 具体模型名称（如 `'qwen2.5:14b'` 或 `'deepseek-chat'`） |
| `cues_json` | `SubtitleCue[]` | 是 | 双语字幕数组：`{ index, start_ms, end_ms, source_text, target_text }` |
| `style_config_json` | `StyleConfig` | 是 | 当前任务绑定的字幕视觉与间距参数快照 |
| `export_options_json` | `ExportOptions` | 是 | 导出设置：`{ resolution: 'original' \| '1080p' \| '720p', quality: 'high' \| 'standard', export_srt: boolean, export_ass: boolean }` |
| `auto_synthesize` | `boolean` | 是 | 翻译完成后是否跳过暂停直接自动合成 |
| `output_video_path` | `string \| null` | 否 | 合成后的成品 MP4 路径 |
| `output_sub_paths` | `string[]` | 否 | 同步导出的 `.srt` / `.ass` 文件路径列表 |
| `created_at` | `string` | 是 | ISO 创建时间 |
| `updated_at` | `string` | 是 | ISO 更新时间 |

### 实体 2：`StylePreset`（字幕样式预设）
| 字段名 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | `string` | 是 | 预设唯一标识 |
| `name` | `string` | 是 | 预设名称（内置“影院双语”“暖黄胶片”“无框极简”，支持用户另存自定义预设） |
| `is_builtin` | `boolean` | 是 | 是否为系统内置预设 |
| `display_mode` | `'bilingual' \| 'target_only' \| 'source_only'` | 是 | 双语对照 / 仅译文 / 仅原文 |
| `bilingual_order` | `'target_top' \| 'source_top'` | 是 | 双语上下排列顺序（默认译文在上、原文在下） |
| `font_family` | `string` | 是 | 字体标识（如 `'PingFang SC'`、`'Songti SC'` 等本机可用字体） |
| `target_font_size` | `number` | 是 | 译文字号（基于 1080p 画布基准像素，默认 `24` ~ `42` 映射） |
| `source_font_size` | `number` | 是 | 原文字号（默认小于译文） |
| `target_color` | `string` | 是 | 译文 Hex 颜色（如 `'#FFFFFF'` / `'#FDE047'`） |
| `source_color` | `string` | 是 | 原文 Hex 颜色（如 `'#E7E0D6'`） |
| `stroke_color` | `string` | 是 | 描边颜色（默认 `'#000000'`） |
| `stroke_width` | `number` | 是 | 描边粗细（`0 ~ 4`） |
| `bg_opacity` | `number` | 是 | 半透明字幕底框浓度（`0 ~ 90` 百分比） |
| `bilingual_gap` | `number` | 是 | **双语间距**（译文与原文之间的垂直像素间距，`0 ~ 32`） |
| `line_spacing` | `number` | 是 | 同语种多行折行间距 |
| `bottom_margin` | `number` | 是 | 字幕整体距画面底部的垂直边距 |

### 实体 3：`WorkspaceProfile`（本地个人资料与全局引擎配置）
| 字段名 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `id` | `number` | 是 | 单例主键 `1` |
| `display_name` | `string` | 是 | 左下角展示的个人昵称 |
| `avatar_text` | `string` | 是 | 头像缩写字符（或本地头像图路径） |
| `is_logged_in` | `boolean` | 是 | 本地个人工作区登录激活态 |
| `local_llm_base_url` | `string` | 是 | 本地大模型地址（默认 `'http://127.0.0.1:11434/v1'`） |
| `local_llm_model` | `string` | 是 | 默认本地模型名（如 `'qwen2.5:14b'`） |
| `cloud_api_base_url` | `string` | 是 | 云端 OpenAI 兼容接口 Base URL（如 `'https://api.deepseek.com/v1'`） |
| `cloud_api_key` | `string` | 否 | 云端 API Key（仅存本机 SQLite，前端回显脱敏） |
| `cloud_api_model` | `string` | 是 | 默认云端模型名（如 `'deepseek-chat'` / `'gpt-4o-mini'`） |
| `whisper_model` | `string` | 是 | 本地 Whisper 规格（默认 `'small'`，可选 `'base' \| 'medium' \| 'large-v3-turbo'`） |
| `cookies_browser` | `string \| null` | 否 | 可选读取本机浏览器 Cookies（`'chrome' \| 'safari' \| null`）辅助 `yt-dlp` 下载 |

**存储方案**：本地 SQLite 数据库文件 `backend/data/subcraft.db`（包含 `video_tasks`、`style_presets`、`workspace_profile` 三张表），配合本地媒体目录 `backend/workspace/{uploads,downloads,temp,exports}` 存储音视频与成品。

**示例数据（JSON）**：
```json
{
  "id": "task_9f82c1",
  "title": "How Transformers Actually Work",
  "source_type": "youtube",
  "source_url": "https://www.youtube.com/watch?v=wjZofJX0v4M",
  "status": "ready_to_preview",
  "progress": 100,
  "source_lang": "en",
  "target_lang": "zh-CN",
  "llm_mode": "cloud",
  "llm_model": "deepseek-chat",
  "style_config_json": {
    "display_mode": "bilingual",
    "bilingual_order": "target_top",
    "font_family": "PingFang SC",
    "target_font_size": 24,
    "source_font_size": 15,
    "target_color": "#FFFFFF",
    "source_color": "#E7E0D6",
    "stroke_color": "#000000",
    "stroke_width": 1.5,
    "bg_opacity": 58,
    "bilingual_gap": 8,
    "line_spacing": 4,
    "bottom_margin": 34
  },
  "export_options_json": {
    "resolution": "original",
    "quality": "high",
    "export_srt": true,
    "export_ass": true
  }
}
```

---

## 5. 外部依赖与默认假设
- **本地系统与开源依赖**：
  - `FFmpeg` & `FFprobe`：负责音轨提取、ASS 样式字幕硬烧录及导出分辨率压制（启动时通过环境自检接口检测路径）。
  - `yt-dlp`：负责解析并下载 YouTube 等在线视频及平台自带字幕。
  - `faster-whisper`：负责无字幕视频的本地离线英文语音识别（ASR）与时间戳对齐。
  - **大模型接口**：统一通过 OpenAI 兼容协议驱动——本地通道对接 Ollama / LM Studio，云端通道对接任意兼容 OpenAI `chat/completions` 的服务商。
- **默认假设与工程前置约定**：
  - **预览与合成 1:1 视觉对齐**：前端预览播放器以视频画框高度为基准按比例实时计算 `px`，后端生成 `.ass` 字幕时固定 `PlayResX: 1920, PlayResY: 1080`，将译文/原文拆为上下锚点精确计算 `MarginV`（或双层 Style `MarginV` 差值 = 原文行高 + `bilingual_gap`），保证压制成片与预览画面一致。
  - **YouTube 风控说明**：公开无限制视频可直接拉取；遇到需登录/年龄限制或人机校验的 YouTube 视频时，绝不静默降级，直接提示用户在设置中开启“读取本机浏览器 Cookies”或改传本地已下载视频。

---

## 6. 界面布局与视觉规范
- **视觉基准来源**：已锁定的可交互视觉预览稿 `ui-design-proposals.html`（**ChatGPT 式无顶栏通高布局 × 方案 C Warm Filmroom 暖炭放映室配色**）。
- **参考风格与组件底座**：ChatGPT 桌面端极简空间留白 + 暖调影像工作室暗色质感 + Tailwind CSS 无冗余线框组件。
- **配色系统（精确 Hex）**：
  - 第一栏（左侧导航栏底色）：`#12100E`
  - 第二栏（中央主舞台底色）：`#1B1815`
  - 第三栏（右侧参数精调栏底色）：`#151310`
  - 悬浮卡片 / 输入框 / 控件表面色：`#24201C`（悬停态 `#2E2924`）
  - 视频预览纯黑托底：`#0A0908`
  - 弱分隔边框色：`rgba(245, 238, 228, 0.08)`（聚焦/强调边框 `rgba(245, 238, 228, 0.15)`）
  - 主强调色（琥珀暖金）：`#F59E0B`（主按钮文字 `#17120A`，柔和浅底 `rgba(245, 158, 11, 0.14)`，高亮文字 `#FCD34D`）
  - 文字主色：`#F5F0EB` / 次级说明色：`#A39A8E` / 弱占位色：`#787066`
  - 状态色：就绪/完成 `#10B981`、处理中 `#38BDF8`、待预览 `#F59E0B`、失败 `#EF4444`
- **排版、层级与渐进式披露**：
  - **字体栈**：界面采用 `-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif`；时间轴与滑块数值统一使用等宽字体并开启 `tabular-nums`。
  - **字号与圆角规范**：首页居中引导标题 `24px/600`、面板标题 `14px/600`、导航与正文 `13px/500`、参数标签与时间戳 `12px/400`；中央导入大输入框圆角 `24px`，视频画框与弹窗圆角 `16px`，参数分组块圆角 `14px`，按钮与列表项圆角 `10px`。
  - **动态两栏 ↔ 三栏渐进式披露（核心排版约束）**：
    - 取消传统横跨屏幕顶部的繁杂工具条，三栏全部通高到底；
    - **新建任务首页态**：仅展示「第一栏 + 第二栏居中类 ChatGPT 导入框」，**默认隐藏第三栏**；
    - **视频预览调参态**：点击或进入具体视频任务时，自动展开右侧第三栏（宽 `324px`）；
    - 低频配置（API Key、Ollama 地址、Whisper 模型大小、Cookies 选项、默认导出路径）统一收口至第一栏最底部的「个人账户 / 模型与系统设置」弹窗中。
- **图标与图像资产清单**：
  - 统一使用 `lucide-react` 矢量图标库（严禁在按钮、菜单或提示气泡中使用系统 Emoji 充当图标）；
  - 品牌标志：琥珀金圆角方块内嵌极简双行字幕矢量 SVG Logo。
- **页面骨架与交互微习惯**：
  - 第一栏（宽 `252px`，支持一键收起）：顶部 Logo + 收起按钮 → 核心功能按钮（`新建视频翻译`、`字幕样式预设库`、`批量队列`、`已合成成品库`）→ 分组任务列表（`当前队列`、`最近完成`）→ 底部固定「模型与系统设置」与「个人工作区登录卡片」；
  - 第二栏（自适应主区）：左上角放置类 ChatGPT「翻译模型切换器」，右上角放置「字幕语言对」胶囊；中央展示 16:9 实时字幕叠加播放器与圆角悬浮进度/切句控制条；
  - 第三栏（仅预览态展开，宽 `324px`）：顶部分段切换「样式与间距 / 双语字幕微调」，底部固定导出画质选择、SRT/ASS 勾选与琥珀金主按钮「确认预览效果 · 开始合成视频」；
  - **快捷键**：`Space` 播放/暂停视频预览、`← / →` 逐句跳转上下条字幕（输入框未聚焦时生效）、`Cmd/Ctrl + Z` 撤销最近一次样式或字幕文本修改、`Esc` 关闭弹窗。
- **响应式要求**：专注桌面宽屏工作台（`>= 1280px` 完整展开三栏，`1024px ~ 1279px` 自动支持折叠左侧栏让出视频预览空间）。

---

## 7. 交互细节与边界状态
- **空状态（Empty State）**：首次启动无历史任务时，左侧列表区轻提示“暂无翻译记录”，中央直接呈现「今天想翻译哪一段视频？」与大圆角导入框；若检测到本机未安装 `ffmpeg` 或 `yt-dlp`，左下角状态点变为琥珀色并弹出清晰的一键安装命令指引，不静默崩溃。
- **错误与异常输入（Validation & Error）**：
  - 输入框为空或链接格式无效时禁用提交并给出行内提示；
  - 模型连接超时、API Key 无效、或 YouTube 视频拉取失败时，任务状态置为 `failed` 并记录 `failed_stage`，界面展示可读原因与「断点重试当前步骤」按钮（例如翻译阶段报错重试时，直接复用已下载的视频与已转写的英文字幕，无需重头再跑），且自动继续执行队列中的下一个任务。
- **误操作挽回（Undo / Confirm）**：
  - 样式面板提供「恢复默认」按钮，并维护最近 20 步样式/字幕文本修改栈支持 `Cmd/Ctrl + Z` 撤销；
  - 删除任务时弹出轻量二次确认，默认仅删除任务记录与临时缓存，保留用户已导出的成品 MP4 与字幕文件（除非用户主动勾选同时删除本地成品）。
- **成功反馈（Feedback）**：视频合成完成后弹出温和完成通知，左侧任务圆点变为翠绿色，中央/右侧支持一键预览带硬字幕的最终成片、下载 `.mp4` / `.srt` / `.ass` 或在系统文件管理器中打开所在文件夹。

---

## 8. 技术栈与目录结构建议
- **技术栈**：
  - **前端**：`React 18` + `TypeScript` + `Vite` + `Tailwind CSS` + `lucide-react` + `Zustand`
  - **后端**：`Python 3.11+` + `FastAPI` + `SQLite (aiosqlite / SQLAlchemy)` + `yt-dlp` + `faster-whisper` + `openai`（统一驱动云端 API 与本地 Ollama/LM Studio）+ `FFmpeg`
- **建议目录结构**（在当前工作区下创建独立子目录 `subcraft-studio/`，与工作区现有其他项目完全隔离）：
```text
subcraft-studio/
├── SPEC.md
├── README.md
├── start.sh                      # 一键检查环境并同时启动前后端的本地快捷脚本
├── backend/
│   ├── pyproject.toml            # 或 requirements.txt
│   ├── main.py                   # FastAPI 入口与静态媒体流挂载
│   ├── db/
│   │   ├── database.py           # SQLite 初始化与连接管理
│   │   └── models.py             # VideoTask / StylePreset / WorkspaceProfile 表模型
│   ├── api/
│   │   ├── tasks.py              # 任务导入、批量队列查询、字幕修改、触发合成、断点重试
│   │   ├── presets.py            # 字幕样式预设 CRUD
│   │   └── system.py             # 本地个人资料、模型连通性测试、FFmpeg/yt-dlp 环境自检
│   ├── services/
│   │   ├── queue_worker.py       # 后台串行任务队列调度器
│   │   ├── downloader.py         # yt-dlp 视频与原生字幕拉取封装
│   │   ├── transcriber.py        # faster-whisper 无字幕语音转写服务
│   │   ├── translator.py         # Ollama 本地模型 + OpenAI 兼容 API 双通道上下文字幕翻译
│   │   └── synthesizer.py        # SRT/ASS 双语字幕生成与 FFmpeg 1:1 样式烧录服务
│   ├── data/                     # subcraft.db 存储目录
│   └── workspace/                # uploads / downloads / temp / exports 本地媒体目录
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx               # ChatGPT 式动态两栏/三栏根布局
        ├── store/useStudioStore.ts
        ├── components/
        │   ├── SidebarRail.tsx   # 第一栏：关键入口、队列列表、底部个人登录与设置
        │   ├── HomeComposer.tsx  # 第二栏（首页态）：类 ChatGPT 居中导入框（隐藏第三栏）
        │   ├── PreviewStage.tsx  # 第二栏（预览态）：顶部模型切换 + 16:9 实时双语预览画布
        │   ├── StyleInspector.tsx# 第三栏：样式预设、颜色、字号、双语间距与合成控制
        │   ├── SubtitleEditor.tsx# 第三栏 Tab 2：双语字幕逐句微调列表
        │   └── SettingsModal.tsx # 个人资料、本地/云端模型配置与环境自检弹窗
        └── types/studio.ts
```

---

## 9. 验收清单（Acceptance Criteria）
- [ ] **动态两栏/三栏布局符合规范**：点击「新建视频翻译」或无选中任务时呈现类 ChatGPT 两栏居中导入首页（默认隐藏第三栏）；进入具体视频预览态时自动平滑展开第三栏调参面板。
- [ ] **配色与视觉质感达标**：严格落地 Warm Filmroom 暖炭三层底色（`#12100E` / `#1B1815` / `#151310`）与琥珀金（`#F59E0B`）点缀，无横跨全局的笨重顶栏，全站统一使用 `lucide-react` 矢量图标且无系统 Emoji 按钮。
- [ ] **双源导入与字幕提取跑通**：支持上传本地视频（含可选附带上传 `.srt`/`.vtt` 字幕）与粘贴 YouTube 链接；对无原生字幕的英文视频能自动完成语音转写生成精确时间轴英文字幕。
- [ ] **双通道翻译可选且可测**：可在本地大模型（Ollama / LM Studio）与云端 OpenAI 兼容 API 之间自由切换并测试连通性，能翻译为中文、西班牙语、日语等目标语言。
- [ ] **所见即所得实时预览与轻量校对**：拖动译文/原文字号、双语间距、底边距、底框浓度、切换颜色/字体及编辑译文文本时，中央视频预览画面实时无延迟更新，无需等待重新渲染。
- [ ] **两段式批量队列与断点重试**：支持一次添加多个任务串行排队，默认跑完翻译后停在 `待预览确认`（且支持“全自动压制到底”开关）；单任务中途失败可从失败步骤断点重试且不阻塞后续队列。
- [ ] **1:1 合成压制与多格式交付**：点击合成后导出的 MP4 硬字幕位置、颜色、字号比例与双语间距同预览画面保持一致，支持导出分辨率选择及同步导出 `.srt` / `.ass` 字幕文件，刷新页面后所有任务、个人资料与自定义预设持久化不丢失。
- [ ] **边界与挽回机制完备**：包含启动环境依赖自检提示、样式/文案修改 `Cmd/Ctrl + Z` 撤销与恢复默认、以及删除任务二次确认保护；未引入第 3 节 Anti-Scope 中的冗余功能。
