export interface ModelOption {
  id: string;
  desc?: string;
}

export interface ProviderCatalogItem {
  id: string;
  name: string;
  badge?: string;
  baseUrl: string;
  models: ModelOption[];
}

// 9 款主流本地大模型服务商（均兼容 OpenAI 本地接口协议）
export const LOCAL_PROVIDERS: ProviderCatalogItem[] = [
  {
    id: 'ollama',
    name: 'Ollama',
    badge: '最常用 · 跨平台',
    baseUrl: 'http://127.0.0.1:11434/v1',
    models: [],
  },
  {
    id: 'lmstudio',
    name: 'LM Studio',
    badge: '桌面图形客户端',
    baseUrl: 'http://127.0.0.1:1234/v1',
    models: [],
  },
  {
    id: 'jan',
    name: 'Jan (Jan.ai)',
    badge: '开源离线桌面端',
    baseUrl: 'http://127.0.0.1:1337/v1',
    models: [],
  },
  {
    id: 'mlx',
    name: 'MLX-LM Server',
    badge: 'Apple M 芯片加速',
    baseUrl: 'http://127.0.0.1:8080/v1',
    models: [],
  },
  {
    id: 'llamacpp',
    name: 'llama.cpp Server',
    badge: '轻量 C++ 原生引擎',
    baseUrl: 'http://127.0.0.1:8080/v1',
    models: [],
  },
  {
    id: 'gpt4all',
    name: 'GPT4All Local Server',
    badge: '免配置桌面推理',
    baseUrl: 'http://127.0.0.1:4891/v1',
    models: [],
  },
  {
    id: 'vllm',
    name: 'vLLM (本地 / 局域网)',
    badge: '高吞吐 GPU 推理',
    baseUrl: 'http://127.0.0.1:8000/v1',
    models: [],
  },
  {
    id: 'textgen',
    name: 'LocalAI / Text-Gen-WebUI',
    badge: '自建兼容接口',
    baseUrl: 'http://127.0.0.1:5000/v1',
    models: [],
  },
  {
    id: 'custom_local',
    name: '自定义本地服务商',
    badge: '自定义端口地址',
    baseUrl: 'http://127.0.0.1:11434/v1',
    models: [],
  },
];

// 22 款主流本地开源多语种翻译模型推荐库（可上下滑动选择）
export const RECOMMENDED_LOCAL_MODELS: ModelOption[] = [
  { id: 'qwen2.5:7b', desc: '通义千问 2.5 (7B · 日常中英日西均衡首选)' },
  { id: 'qwen2.5:14b', desc: '通义千问 2.5 (14B · 高质量长视频字幕推荐)' },
  { id: 'qwen2.5:32b', desc: '通义千问 2.5 (32B · 旗舰级翻译准确度)' },
  { id: 'qwen2.5:3b', desc: '通义千问 2.5 (3B · 极速低内存占用)' },
  { id: 'qwen3:8b', desc: '通义千问 3 (8B · 新一代多语模型)' },
  { id: 'qwen3:14b', desc: '通义千问 3 (14B · 进阶推理与地道表达)' },
  { id: 'qwen3:32b', desc: '通义千问 3 (32B · 大参数高质量译文)' },
  { id: 'qwen2:7b', desc: '通义千问 2 (7B · 经典稳定版)' },
  { id: 'gemma3:12b', desc: 'Google Gemma 3 (12B · 多语种表现优异)' },
  { id: 'gemma3:4b', desc: 'Google Gemma 3 (4B · 轻量快速)' },
  { id: 'gemma2:9b', desc: 'Google Gemma 2 (9B · 西语/日语自然流畅)' },
  { id: 'aya-expanse:8b', desc: 'Cohere Aya Expanse (8B · 专攻 23 国语言互译)' },
  { id: 'aya-expanse:32b', desc: 'Cohere Aya Expanse (32B · 专业多语种翻译)' },
  { id: 'llama3.1:8b', desc: 'Meta Llama 3.1 (8B · 欧美语系理解强)' },
  { id: 'llama3.2:3b', desc: 'Meta Llama 3.2 (3B · 超轻量响应)' },
  { id: 'llama3.3:70b', desc: 'Meta Llama 3.3 (70B · 大内存工作站级)' },
  { id: 'mistral-nemo:12b', desc: 'Mistral Nemo (12B · 西语/法语/德语强项)' },
  { id: 'mistral:7b', desc: 'Mistral (7B · 经典欧洲多语模型)' },
  { id: 'deepseek-r1:14b', desc: 'DeepSeek R1 蒸馏版 (14B)' },
  { id: 'deepseek-r1:8b', desc: 'DeepSeek R1 蒸馏版 (8B)' },
  { id: 'yi:9b', desc: '零一万物 Yi (9B · 中英双语地道)' },
  { id: 'phi4:14b', desc: 'Microsoft Phi-4 (14B · 科技专业术语强)' },
];

// 18 家国内外主流云端大模型供应商与各自热门模型列表
export const CLOUD_PROVIDERS: ProviderCatalogItem[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek (深度求索)',
    badge: '高性价比 · 字幕首选',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', desc: 'DeepSeek-V3 (速度快、双语字幕首选)' },
      { id: 'deepseek-reasoner', desc: 'DeepSeek-R1 (深度推理模型)' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    badge: '全球标杆 · 多语地道',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4.1-mini', desc: 'GPT-4.1 Mini (新一代快速高性价比)' },
      { id: 'gpt-4.1', desc: 'GPT-4.1 (旗舰长上下文精准翻译)' },
      { id: 'gpt-4.1-nano', desc: 'GPT-4.1 Nano (超低成本批量翻译)' },
      { id: 'gpt-4o-mini', desc: 'GPT-4o Mini (均衡稳定轻量版)' },
      { id: 'gpt-4o', desc: 'GPT-4o (多语种口语化表现极佳)' },
      { id: 'o4-mini', desc: 'o4-mini (推理增强版)' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: '多语种强 · 含免费额度',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: [
      { id: 'gemini-2.5-flash', desc: 'Gemini 2.5 Flash (极速高质 · 推荐)' },
      { id: 'gemini-2.5-pro', desc: 'Gemini 2.5 Pro (复杂专业术语旗舰)' },
      { id: 'gemini-2.0-flash', desc: 'Gemini 2.0 Flash (高速稳定)' },
      { id: 'gemini-2.0-flash-lite', desc: 'Gemini 2.0 Flash Lite (大批量轻量)' },
      { id: 'gemini-1.5-pro', desc: 'Gemini 1.5 Pro' },
      { id: 'gemini-1.5-flash', desc: 'Gemini 1.5 Flash' },
    ],
  },
  {
    id: 'dashscope',
    name: '阿里云百炼 (通义千问 Qwen)',
    badge: '含专属机器翻译模型',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'qwen-plus', desc: 'Qwen-Plus (综合效果与速度均衡首选)' },
      { id: 'qwen-max', desc: 'Qwen-Max (千问旗舰最高质量)' },
      { id: 'qwen-turbo', desc: 'Qwen-Turbo (高速低价批量处理)' },
      { id: 'qwen-mt-plus', desc: 'Qwen-MT-Plus (阿里专为多语翻译优化)' },
      { id: 'qwen-mt-turbo', desc: 'Qwen-MT-Turbo (极速机器翻译专用)' },
      { id: 'qwen2.5-72b-instruct', desc: 'Qwen2.5-72B-Instruct (开源旗舰)' },
      { id: 'qwen2.5-32b-instruct', desc: 'Qwen2.5-32B-Instruct' },
    ],
  },
  {
    id: 'siliconflow',
    name: '硅基流动 (SiliconFlow)',
    badge: '国内高速开源模型聚合',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: [
      { id: 'deepseek-ai/DeepSeek-V3', desc: 'DeepSeek-V3 (满血高速版)' },
      { id: 'Qwen/Qwen2.5-72B-Instruct', desc: 'Qwen2.5-72B-Instruct' },
      { id: 'Qwen/Qwen2.5-32B-Instruct', desc: 'Qwen2.5-32B-Instruct' },
      { id: 'Qwen/Qwen2.5-14B-Instruct', desc: 'Qwen2.5-14B-Instruct' },
      { id: 'Qwen/Qwen2.5-7B-Instruct', desc: 'Qwen2.5-7B-Instruct (免费/极低价)' },
      { id: 'THUDM/glm-4-9b-chat', desc: 'GLM-4-9B-Chat' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    badge: '一个 Key 调全球全模型',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'deepseek/deepseek-chat-v3-0324', desc: 'DeepSeek V3' },
      { id: 'google/gemini-2.5-flash', desc: 'Google Gemini 2.5 Flash' },
      { id: 'anthropic/claude-sonnet-4', desc: 'Anthropic Claude Sonnet 4' },
      { id: 'anthropic/claude-3.7-sonnet', desc: 'Anthropic Claude 3.7 Sonnet' },
      { id: 'openai/gpt-4.1-mini', desc: 'OpenAI GPT-4.1 Mini' },
      { id: 'openai/gpt-4o', desc: 'OpenAI GPT-4o' },
      { id: 'qwen/qwen-2.5-72b-instruct', desc: 'Qwen 2.5 72B Instruct' },
      { id: 'meta-llama/llama-3.3-70b-instruct', desc: 'Llama 3.3 70B Instruct' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    badge: '人文语气极自然',
    baseUrl: 'https://api.anthropic.com/v1',
    models: [
      { id: 'claude-sonnet-4-20250514', desc: 'Claude Sonnet 4 (文风细腻地道)' },
      { id: 'claude-3-7-sonnet-latest', desc: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-sonnet-latest', desc: 'Claude 3.5 Sonnet' },
      { id: 'claude-3-5-haiku-latest', desc: 'Claude 3.5 Haiku (快速轻量)' },
    ],
  },
  {
    id: 'moonshot',
    name: '月之暗面 (Moonshot / Kimi)',
    badge: '长上下文中文极佳',
    baseUrl: 'https://api.moonshot.cn/v1',
    models: [
      { id: 'kimi-k2-0711-preview', desc: 'Kimi K2 (新一代主力模型)' },
      { id: 'moonshot-v1-8k', desc: 'Moonshot v1 8K (常规字幕分批首选)' },
      { id: 'moonshot-v1-32k', desc: 'Moonshot v1 32K' },
      { id: 'moonshot-v1-128k', desc: 'Moonshot v1 128K' },
    ],
  },
  {
    id: 'zhipu',
    name: '智谱 AI (Zhipu GLM)',
    badge: '含 GLM-4-Flash 免费层',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    models: [
      { id: 'glm-4-flash', desc: 'GLM-4-Flash (官方免费高速模型)' },
      { id: 'glm-4-air', desc: 'GLM-4-Air (高性价比主力)' },
      { id: 'glm-4-plus', desc: 'GLM-4-Plus (旗舰高准确度)' },
      { id: 'glm-4-long', desc: 'GLM-4-Long (长文本优化)' },
    ],
  },
  {
    id: 'volcengine',
    name: '字节火山方舟 (豆包 Doubao)',
    badge: '高并发低延迟',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    models: [
      { id: 'doubao-1-5-pro-32k-250115', desc: 'Doubao 1.5 Pro 32K' },
      { id: 'doubao-1-5-lite-32k-250115', desc: 'Doubao 1.5 Lite 32K (极速轻量)' },
      { id: 'deepseek-v3-250324', desc: '火山托管 DeepSeek-V3' },
    ],
  },
  {
    id: 'groq',
    name: 'Groq Cloud',
    badge: 'LPU 闪电级推理速度',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'llama-3.3-70b-versatile', desc: 'Llama 3.3 70B Versatile' },
      { id: 'llama-3.1-8b-instant', desc: 'Llama 3.1 8B Instant (毫秒级响应)' },
      { id: 'gemma2-9b-it', desc: 'Gemma 2 9B IT' },
      { id: 'qwen-qwq-32b', desc: 'Qwen QwQ 32B' },
    ],
  },
  {
    id: 'xai',
    name: 'xAI (Grok)',
    badge: '口语俚语理解出色',
    baseUrl: 'https://api.x.ai/v1',
    models: [
      { id: 'grok-3-mini', desc: 'Grok 3 Mini (快速高性价比)' },
      { id: 'grok-3', desc: 'Grok 3 (旗舰模型)' },
      { id: 'grok-2-latest', desc: 'Grok 2' },
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral AI',
    badge: '西语/法语/欧语系专家',
    baseUrl: 'https://api.mistral.ai/v1',
    models: [
      { id: 'mistral-small-latest', desc: 'Mistral Small (多语高性价比)' },
      { id: 'mistral-large-latest', desc: 'Mistral Large (欧洲多语旗舰)' },
      { id: 'open-mistral-nemo', desc: 'Mistral Nemo' },
    ],
  },
  {
    id: 'yi',
    name: '零一万物 (01.AI / Yi)',
    badge: '中英互译流畅',
    baseUrl: 'https://api.lingyiwanwu.com/v1',
    models: [
      { id: 'yi-lightning', desc: 'Yi-Lightning (极速高性价比)' },
      { id: 'yi-large', desc: 'Yi-Large (旗舰模型)' },
      { id: 'yi-medium', desc: 'Yi-Medium' },
    ],
  },
  {
    id: 'hunyuan',
    name: '腾讯混元 (Hunyuan)',
    badge: '国内稳定接入',
    baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1',
    models: [
      { id: 'hunyuan-turbos-latest', desc: 'Hunyuan TurboS' },
      { id: 'hunyuan-pro', desc: 'Hunyuan Pro' },
      { id: 'hunyuan-lite', desc: 'Hunyuan Lite (免费额度友好)' },
    ],
  },
  {
    id: 'qianfan',
    name: '百度智能云千帆 (ERNIE)',
    badge: '文心大模型兼容接口',
    baseUrl: 'https://qianfan.baidubce.com/v2',
    models: [
      { id: 'ernie-4.0-turbo-8k', desc: 'ERNIE 4.0 Turbo' },
      { id: 'ernie-3.5-8k', desc: 'ERNIE 3.5' },
      { id: 'ernie-speed-128k', desc: 'ERNIE Speed' },
    ],
  },
  {
    id: 'minimax',
    name: 'MiniMax (海螺 AI)',
    badge: '自然口语对话感强',
    baseUrl: 'https://api.minimax.chat/v1',
    models: [
      { id: 'MiniMax-Text-01', desc: 'MiniMax-Text-01 (超长上下文主力)' },
      { id: 'abab6.5s-chat', desc: 'abab6.5s-chat (极速轻量)' },
    ],
  },
  {
    id: 'together',
    name: 'Together AI',
    badge: '海外主流开源模型云',
    baseUrl: 'https://api.together.xyz/v1',
    models: [
      { id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo', desc: 'Llama 3.3 70B Turbo' },
      { id: 'Qwen/Qwen2.5-72B-Instruct-Turbo', desc: 'Qwen 2.5 72B Turbo' },
      { id: 'deepseek-ai/DeepSeek-V3', desc: 'DeepSeek V3' },
    ],
  },
  {
    id: 'custom_cloud',
    name: '自定义 OpenAI 兼容服务商',
    badge: '任意中转站或私有网关',
    baseUrl: '',
    models: [],
  },
];

// 10 款主流云端语音识别 (Speech-to-Text / ASR) 服务商（零本机算力占用）
export const CLOUD_ASR_PROVIDERS: ProviderCatalogItem[] = [
  {
    id: 'doubao_asr',
    name: '豆包语音识别大模型 (火山引擎)',
    badge: '国内直连极速版 · 单 API Key · 精准时间轴',
    baseUrl: 'https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash',
    models: [
      { id: 'volc.bigasr.auc_turbo', desc: '豆包录音文件识别大模型 · 极速版 (默认推荐)' },
      { id: 'volc.seedasr.auc_turbo', desc: '豆包 Seed-ASR 2.0 · 极速版' },
      { id: 'volc.bigasr.auc', desc: '豆包录音文件识别大模型 · 标准资源 ID' },
      { id: 'volc.seedasr.auc', desc: '豆包 Seed-ASR 2.0 · 标准资源 ID' },
    ],
  },
  {
    id: 'groq_asr',
    name: 'Groq Cloud (极速 Whisper)',
    badge: '强烈推荐 · 200x 实时极速 · 含免费额度',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'whisper-large-v3-turbo', desc: 'Whisper Large v3 Turbo (长视频几十秒转完 · 首选)' },
      { id: 'whisper-large-v3', desc: 'Whisper Large v3 (旗舰最高精度 · 99+ 语种)' },
    ],
  },
  {
    id: 'siliconflow_asr',
    name: '硅基流动 SiliconFlow',
    badge: '国内直连免魔法 · SenseVoice 极速免费',
    baseUrl: 'https://api.siliconflow.cn/v1',
    models: [
      { id: 'FunAudioLLM/SenseVoiceSmall', desc: '阿里通义 SenseVoiceSmall (免费极速 · 中英日韩粤)' },
      { id: 'TeleAI/TeleSpeechASR', desc: '电信星辰 TeleSpeechASR (中文与多方言识别)' },
    ],
  },
  {
    id: 'openai_asr',
    name: 'OpenAI 官方语音 API',
    badge: '官方原生 Whisper / GPT-4o 语音转写',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { id: 'whisper-1', desc: 'Whisper-1 (精准时间轴分段 · 稳定主力)' },
      { id: 'gpt-4o-mini-transcribe', desc: 'GPT-4o Mini Transcribe (新一代轻量高速转写)' },
      { id: 'gpt-4o-transcribe', desc: 'GPT-4o Transcribe (旗舰高精度语音转写)' },
    ],
  },
  {
    id: '302ai_asr',
    name: '302.AI (国内直连网关)',
    badge: '国内直连调用 OpenAI Whisper',
    baseUrl: 'https://api.302.ai/v1',
    models: [
      { id: 'whisper-1', desc: 'Whisper-1 (国内直连分段识别)' },
      { id: 'gpt-4o-mini-transcribe', desc: 'GPT-4o Mini Transcribe' },
    ],
  },
  {
    id: 'aihubmix_asr',
    name: 'AiHubMix (国内直连网关)',
    badge: '国内直连支持 Whisper Turbo',
    baseUrl: 'https://aihubmix.com/v1',
    models: [
      { id: 'whisper-large-v3-turbo', desc: 'Whisper Large v3 Turbo (极速高性价比)' },
      { id: 'whisper-1', desc: 'OpenAI Whisper-1' },
    ],
  },
  {
    id: 'deepinfra_asr',
    name: 'DeepInfra',
    badge: '海外高性价比 Whisper 云推理',
    baseUrl: 'https://api.deepinfra.com/v1/openai',
    models: [
      { id: 'openai/whisper-large-v3-turbo', desc: 'Whisper Large v3 Turbo' },
      { id: 'openai/whisper-large-v3', desc: 'Whisper Large v3' },
    ],
  },
  {
    id: 'fireworks_asr',
    name: 'Fireworks AI',
    badge: '低延迟专用语音云',
    baseUrl: 'https://audio-prod.us-virginia-1.direct.fireworks.ai/v1',
    models: [
      { id: 'whisper-v3-turbo', desc: 'Whisper v3 Turbo' },
      { id: 'whisper-v3', desc: 'Whisper v3' },
    ],
  },
  {
    id: 'lemonfox_asr',
    name: 'Lemonfox.ai',
    badge: '超低价兼容 Whisper 接口',
    baseUrl: 'https://api.lemonfox.ai/v1',
    models: [{ id: 'whisper-1', desc: 'Whisper v3 兼容模型' }],
  },
  {
    id: 'custom_asr',
    name: '自定义 OpenAI 兼容语音接口',
    badge: '任意支持 /audio/transcriptions 的网关',
    baseUrl: '',
    models: [],
  },
];
