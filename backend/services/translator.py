import asyncio
import json
import re
from typing import Any, Callable, Dict, List
import httpx
from openai import AsyncOpenAI

LANG_NAMES: Dict[str, str] = {
    "zh-CN": "简体中文 (Simplified Chinese)",
    "zh-TW": "繁體中文 (Traditional Chinese)",
    "yue": "粤语口语 (Cantonese)",
    "en": "英语 (English)",
    "ja": "日语 (Japanese)",
    "ko": "韩语 (Korean)",
    "es": "西班牙语 (Spanish)",
    "fr": "法语 (French)",
    "de": "德语 (German)",
    "ru": "俄语 (Russian)",
    "pt": "葡萄牙语 (Portuguese)",
    "it": "意大利语 (Italian)",
    "ar": "阿拉伯语 (Arabic)",
    "th": "泰语 (Thai)",
    "vi": "越南语 (Vietnamese)",
    "id": "印尼语 (Indonesian)",
    "ms": "马来语 (Malay)",
    "hi": "印地语 (Hindi)",
    "tr": "土耳其语 (Turkish)",
    "nl": "荷兰语 (Dutch)",
    "pl": "波兰语 (Polish)",
    "sv": "瑞典语 (Swedish)",
    "da": "丹麦语 (Danish)",
    "fi": "芬兰语 (Finnish)",
    "no": "挪威语 (Norwegian)",
    "uk": "乌克兰语 (Ukrainian)",
    "cs": "捷克语 (Czech)",
    "el": "希腊语 (Greek)",
    "he": "希伯来语 (Hebrew)",
    "fa": "波斯语 (Persian)",
    "hu": "匈牙利语 (Hungarian)",
    "ro": "罗马尼亚语 (Romanian)",
    "bg": "保加利亚语 (Bulgarian)",
    "bn": "孟加拉语 (Bengali)",
    "ur": "乌尔都语 (Urdu)",
    "tl": "菲律宾语 (Filipino/Tagalog)",
}


async def resolve_llm_client(
    llm_mode: str, profile: Dict[str, Any], override_model: str = ""
) -> tuple[AsyncOpenAI, str]:
    if llm_mode == "local":
        base_url = (profile.get("local_llm_base_url") or "http://127.0.0.1:11434/v1").strip().rstrip("/")
        desired_model = (override_model or profile.get("local_llm_model") or "qwen2:7b").strip()
        try:
            async with httpx.AsyncClient(timeout=2.5) as hc:
                r = await hc.get(f"{base_url}/models")
                if r.status_code == 200:
                    all_installed = [m.get("id") for m in r.json().get("data", []) if m.get("id")]
                    embed_keywords = ("embed", "bge-", "bge:", "nomic-embed", "mxbai-embed", "all-minilm")
                    chat_installed = [
                        m for m in all_installed if not any(ek in m.lower() for ek in embed_keywords)
                    ] or all_installed
                    if chat_installed and desired_model not in chat_installed:
                        family = re.sub(r"[\d.].*$", "", desired_model.split(":")[0])
                        matched = next(
                            (m for m in chat_installed if family and m.lower().startswith(family.lower())),
                            chat_installed[0],
                        )
                        desired_model = matched
                    elif not all_installed:
                        raise RuntimeError(
                            "本机 Ollama 已启动但尚未下载任何模型。请在终端运行 `ollama pull qwen2:7b`，或在设置中切换为云端 API。"
                        )
        except httpx.RequestError as exc:
            raise RuntimeError(
                "未连接到本机 Ollama 服务（127.0.0.1:11434）。请先打开 Ollama 应用或在终端运行 `ollama serve`，也可以在左下角设置中切换为云端大模型 API。"
            ) from exc

        client = AsyncOpenAI(base_url=base_url, api_key="ollama", timeout=180.0)
        return client, desired_model
    else:
        base_url = (profile.get("cloud_api_base_url") or "https://api.deepseek.com/v1").strip()
        api_key = (profile.get("cloud_api_key") or "").strip()
        model = (override_model or profile.get("cloud_api_model") or "deepseek-chat").strip()
        if not api_key:
            raise RuntimeError(
                "尚未配置云端大模型 API Key。请点击左下角「模型与系统设置」填写 API Key，或在左上角切换为本地 Ollama 模型。"
            )
        client = AsyncOpenAI(base_url=base_url, api_key=api_key, timeout=180.0)
        return client, model


def build_llm_client(llm_mode: str, profile: Dict[str, Any], override_model: str = "") -> tuple[AsyncOpenAI, str]:
    if llm_mode == "local":
        base_url = (profile.get("local_llm_base_url") or "http://127.0.0.1:11434/v1").strip()
        model = (override_model or profile.get("local_llm_model") or "qwen2:7b").strip()
        client = AsyncOpenAI(base_url=base_url, api_key="ollama", timeout=180.0)
        return client, model
    else:
        base_url = (profile.get("cloud_api_base_url") or "https://api.deepseek.com/v1").strip()
        api_key = (profile.get("cloud_api_key") or "").strip()
        model = (override_model or profile.get("cloud_api_model") or "deepseek-chat").strip()
        if not api_key:
            raise RuntimeError(
                "尚未配置云端大模型 API Key。请点击左下角「模型与系统设置」填写 API Key，或在左上角切换为本地 Ollama 模型。"
            )
        client = AsyncOpenAI(base_url=base_url, api_key=api_key, timeout=180.0)
        return client, model


def _extract_json_map(raw_text: str) -> Dict[str, str]:
    """
    Resilient parser for {"1": "译文", ...} LLM responses:
    1. Strips markdown code fences and trailing commas (e.g. `,\n}` which breaks strict json.loads).
    2. Falls back to line-by-line regex extraction if inner unescaped quotes break strict JSON.
    """
    cleaned = (raw_text or "").strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_start = cleaned.find("{")
        brace_end = cleaned.rfind("}")
        if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
            cleaned = cleaned[brace_start : brace_end + 1]

    # Fix trailing commas before closing brace/bracket: `,\n}` -> `\n}`
    no_trailing_comma = re.sub(r",\s*([}\]])", r"\1", cleaned)

    for candidate in (cleaned, no_trailing_comma):
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return {str(k).strip(): str(v).strip() for k, v in parsed.items() if v is not None}
        except Exception:
            pass

    # Fallback: line-by-line key-value extraction (handles unescaped inner double quotes!)
    fallback_map: Dict[str, str] = {}
    line_pattern = re.compile(r'^\s*["\']?(\d+)["\']?\s*:\s*["\'](.*)["\']\s*,?\s*$')
    for line in cleaned.splitlines():
        m = line_pattern.match(line)
        if m:
            k, val = m.group(1), m.group(2)
            val = val.replace('\\"', '"').replace("\\n", " ").strip()
            if val:
                fallback_map[k] = val

    return fallback_map


async def _call_chat_json(
    client: AsyncOpenAI,
    model_name: str,
    system_prompt: str,
    user_prompt: str,
    prefer_json_mode: bool,
) -> str:
    kwargs: Dict[str, Any] = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.25,
    }
    if prefer_json_mode:
        try:
            resp = await client.chat.completions.create(
                **kwargs,
                response_format={"type": "json_object"},
            )
            return resp.choices[0].message.content or "{}"
        except Exception:
            # Fallback if provider/model does not support response_format=json_object
            pass

    resp = await client.chat.completions.create(**kwargs)
    return resp.choices[0].message.content or "{}"


async def translate_cues_batch(
    cues: List[Dict[str, Any]],
    target_lang: str,
    llm_mode: str,
    llm_model: str,
    profile: Dict[str, Any],
    on_progress: Callable[[int, List[Dict[str, Any]]], Any],
) -> List[Dict[str, Any]]:
    if not cues:
        return []

    client, model_name = await resolve_llm_client(llm_mode, profile, llm_model)
    target_label = LANG_NAMES.get(target_lang, target_lang)

    batch_size = 20
    updated_cues = [dict(c) for c in cues]
    total = len(updated_cues)

    # Identify only cues that still need translation (supports instant breakpoint resume!)
    pending_indices = [
        i for i, c in enumerate(updated_cues) if not (c.get("target_text") or "").strip()
    ]
    if not pending_indices:
        await on_progress(100, updated_cues)
        return updated_cues

    system_prompt = (
        f"你是一位专业的影视与科技视频双语字幕译者。请将输入的字幕逐条自然、地道、紧凑地翻译为【{target_label}】。\n"
        "严格遵守以下规则：\n"
        "1. 必须保持条目数字编号一一对应，严禁合并、遗漏或拆分句子；\n"
        "2. 字幕单句精炼通顺，专有名词保持前后一致，译文内部如需引用请使用中文引号「」避免破坏 JSON 双引号；\n"
        "3. 仅输出标准合法的 JSON 对象（最后一个键值对末尾不要加逗号），键为输入编号字符串，值为对应译文。"
    )

    # Group pending indices into contiguous batches
    batches: List[List[int]] = [
        pending_indices[i : i + batch_size] for i in range(0, len(pending_indices), batch_size)
    ]

    # Cloud APIs handle 3 concurrent batches easily (3x faster on long videos); keep local Ollama at 1
    concurrency = 3 if llm_mode == "cloud" else 1
    sem = asyncio.Semaphore(concurrency)
    lock = asyncio.Lock()

    async def process_one_batch(idx_list: List[int]) -> None:
        async with sem:
            payload = {str(updated_cues[i]["index"]): updated_cues[i]["source_text"] for i in idx_list}

            first_pos = idx_list[0]
            context_lines = ""
            if first_pos > 0:
                prev_slice = updated_cues[max(0, first_pos - 2) : first_pos]
                ctx_pairs = [
                    f"{p['source_text']}" for p in prev_slice if p.get("source_text")
                ]
                if ctx_pairs:
                    context_lines = "前文语境参考（无需翻译前文）：" + " / ".join(ctx_pairs) + "\n\n"

            user_prompt = (
                f"{context_lines}请将以下 JSON 中的每条字幕翻译为 {target_label}，返回相同编号键的 JSON 对象：\n"
                f"{json.dumps(payload, ensure_ascii=False)}"
            )

            mapping: Dict[str, str] = {}
            last_err: Exception | None = None
            for attempt in range(2):
                try:
                    raw = await _call_chat_json(
                        client,
                        model_name,
                        system_prompt,
                        user_prompt,
                        prefer_json_mode=(llm_mode == "cloud"),
                    )
                    mapping = _extract_json_map(raw)
                    if mapping:
                        last_err = None
                        break
                except Exception as exc:
                    last_err = exc
                    await asyncio.sleep(0.8 * (attempt + 1))

            if last_err is not None and not mapping:
                mode_name = "本地大模型 (Ollama/LM Studio)" if llm_mode == "local" else "云端大模型 API"
                raise RuntimeError(f"{mode_name} 调用失败（模型 {model_name}）：{last_err}") from last_err

            # Fill translated text & fallback single-line translate for any missing key
            for pos in idx_list:
                cue_item = updated_cues[pos]
                key = str(cue_item["index"])
                if key in mapping and mapping[key]:
                    cue_item["target_text"] = mapping[key]
                else:
                    single_resp = await client.chat.completions.create(
                        model=model_name,
                        messages=[
                            {
                                "role": "system",
                                "content": f"将用户给出的视频字幕直接翻译成{target_label}，只输出译文本身，不要加引号或解释。",
                            },
                            {"role": "user", "content": cue_item["source_text"]},
                        ],
                        temperature=0.2,
                    )
                    cue_item["target_text"] = (single_resp.choices[0].message.content or "").strip()

            async with lock:
                done_count = sum(1 for c in updated_cues if (c.get("target_text") or "").strip())
                pct = int(min(100, max(3, round((done_count / total) * 100))))
                await on_progress(pct, updated_cues)

    await asyncio.gather(*(process_one_batch(b) for b in batches))
    return updated_cues


async def retranslate_single_cue(
    source_text: str,
    target_lang: str,
    llm_mode: str,
    llm_model: str,
    profile: Dict[str, Any],
) -> str:
    client, model_name = await resolve_llm_client(llm_mode, profile, llm_model)
    target_label = LANG_NAMES.get(target_lang, target_lang)
    resp = await client.chat.completions.create(
        model=model_name,
        messages=[
            {
                "role": "system",
                "content": f"你是专业视频字幕译者。请将这句话重新润色翻译为地道精炼的{target_label}字幕，只输出一句译文，不要加引号或解释。",
            },
            {"role": "user", "content": source_text},
        ],
        temperature=0.4,
    )
    return (resp.choices[0].message.content or "").strip()
