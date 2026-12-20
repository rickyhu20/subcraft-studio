# SubCraft Studio

<p align="left">
  <img src="frontend/public/app-icon.png" width="76" alt="SubCraft Studio Icon" />
</p>

**SubCraft Studio** 是一款纯本地运行、免注册登录、所见即所得的双语视频字幕翻译与实时排版合成工作台。同时支持 **macOS 原生桌面客户端（`.app`）** 与 **本地 Web 工作台** 两种运行形态，100% 开源免费（MIT License）。

- 开源仓库主页：<https://github.com/rickyhu20/subcraft-studio>

---

## 核心特性

1. **ChatGPT 式极简动态两栏 ↔ 三栏工作台**
   - 首页聚焦视频导入；进入具体视频预览后自动展开右侧「样式与间距 / 双语字幕微调」面板，左右两栏均配备 ChatGPT 同款折叠图标细栏，把最大视野留给视频画面。
2. **多平台在线视频 URL + 本地视频双源导入**
   - 不局限于 YouTube，支持 **YouTube、Bilibili (B站)、TikTok、抖音、X (Twitter)、Vimeo、TED、Twitch** 等主流在线视频链接（支持多行粘贴批量排队），也支持直接拖入本地 `MP4 / MOV / MKV / WebM` 视频与 `.srt / .vtt` 字幕文件。
3. **云端极速语音识别 API / 本地 Whisper 双选 + 36+ 种目标语言互译**
   - 无需手动指定源视频语种：有原生字幕自动提取；无原生字幕既可调用 **豆包语音识别大模型 / Groq / 硅基流动 (SenseVoice) / OpenAI 等 10+ 家云端语音识别 API**（零本机算力占用，数小时长视频几十秒转完），也可调用本机 `faster-whisper` 免费离线识别；
   - 支持一键翻译为 **简体中文、繁體中文、粤语、英语、日语、韩语、西班牙语、法语、德语、俄语、葡萄牙语、阿拉伯语、泰语、越南语** 等 **36 种目标语言**（支持上下滚动与关键词搜索）。
4. **本地免费大模型 + 云端大模型 API 双通道**
   - **本地免费离线**：支持 `Ollama`、`LM Studio`、`Jan`、`MLX-LM`、`llama.cpp`、`GPT4All`、`vLLM` 等 9 大本地推理框架与 22+ 款开源模型；
   - **云端高速 API**：支持 `DeepSeek`、`OpenAI`、`Google Gemini`、`阿里云百炼 (通义千问)`、`硅基流动`、`OpenRouter`、`Anthropic Claude`、`Kimi`、`智谱 GLM`、`火山方舟 (豆包)`、`Groq` 等 19 家服务商。
5. **独立译/原文字体、14+ 色调色盘、带字幕全屏预览与 1:1 FFmpeg 压制**
   - 译文与原文可分别指定专属字体、颜色、字号、显示模式（双语 / 仅译文 / 仅原文）、上下顺序（译文在上 / 原文在上）与双语间距；
   - 支持双击画面或按 `F` 进入带实时双语字幕的全屏预览，逐句校对时间轴与译文；确认满意后调用本机 `FFmpeg (libass)` 1:1 压制导出高清硬字幕 `MP4` 及独立 `.srt / .ass` 字幕文件至自定义存储目录。

---

## 环境准备

在 macOS（推荐 Apple Silicon / Intel）上运行前，请确保已安装：

- **FFmpeg**（需包含 `libass` 字幕渲染支持）：`brew install ffmpeg`
- **Python 3.11+** 与 **[uv](https://docs.astral.sh/uv/)**：`brew install uv`
- **Node.js 18+** 与 `npm`：`brew install node`
- *（可选）* 本地离线大模型推理服务：[Ollama](https://ollama.com/)（例如 `ollama pull qwen2.5:7b`）

---

## 快速开始

### 方式一：构建并运行 macOS 原生桌面客户端（推荐）

桌面版基于 Apple 原生 Swift（`AppKit` + `WKWebView`）构建，打开应用自动拉起本地音视频引擎，无需手动开终端或浏览器：

```bash
git clone https://github.com/rickyhu20/subcraft-studio.git
cd subcraft-studio

# 1. 初始化后端 Python 虚拟环境与前端依赖
cd backend && uv sync && cd ..
cd frontend && npm install && cd ..

# 2. 一键打包生成 dist/SubCraft Studio.app（加 --dmg 可同时生成 DMG 安装镜像）
./desktop/build_macos_app.sh

# 3. 直接打开桌面客户端（也可将 dist/SubCraft Studio.app 拖入 Mac「应用程序」文件夹）
open "dist/SubCraft Studio.app"
```

> **提示**：由于未进行商业付费开发者公证（0 元开源 Ad-hoc 签名），其他 Mac 用户若下载预编译的 `.dmg` / `.app` 首次打开遇到系统安全提示，只需**右键点击图标选择「打开」**，或在终端执行一次 `xattr -cr "/Applications/SubCraft Studio.app"` 即可。

### 方式二：本地 Web 工作台开发模式

```bash
git clone https://github.com/rickyhu20/subcraft-studio.git
cd subcraft-studio

cd backend && uv sync && cd ..
cd frontend && npm install && cd ..

./start.sh
```

启动后在浏览器（推荐 Chrome / Safari）打开 `http://127.0.0.1:5173`（或单端口模式 `http://127.0.0.1:8765`）即可使用。

---

## 目录结构

```text
subcraft-studio/
├── backend/                # FastAPI 本地音视频引擎 (yt-dlp + faster-whisper + OpenAI兼容翻译 + FFmpeg libass)
│   ├── api/                # REST 接口 (任务导入/队列/预设/系统健康与存储目录选择)
│   ├── db/                 # SQLite 本地持久化 Schema 与内置字幕预设
│   ├── services/           # 多平台下载、语音转写、并发断点续译、ASS 1:1 渲染与压制
│   └── main.py             # FastAPI 入口与静态前端挂载
├── frontend/               # React + TypeScript + Tailwind CSS + Zustand 三栏工作台
│   ├── public/             # 应用高清图标资源
│   └── src/                # 三栏界面、1:1 实时字幕预览画布、多语言与设置中心
├── desktop/                # macOS 原生 Swift + WKWebView 桌面客户端源码与一键构建脚本
├── SPEC.md                 # 应用产品规格与架构设计文档
└── start.sh                # 本地开发一键启动脚本
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎自由使用、修改与提交 PR / Issue。
