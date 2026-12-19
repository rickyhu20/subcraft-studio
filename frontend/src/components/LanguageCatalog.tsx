import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { UiLanguage } from '../types/studio';

export interface LangOption {
  code: string;
  label: string;
  enName: string;
  native: string;
}

export const TARGET_LANGUAGES: LangOption[] = [
  { code: 'zh-CN', label: '简体中文', enName: 'Simplified Chinese', native: '简体中文 · Simplified Chinese' },
  { code: 'zh-TW', label: '繁體中文', enName: 'Traditional Chinese', native: '繁體中文 · Traditional Chinese' },
  { code: 'yue', label: '粤语', enName: 'Cantonese', native: '粵語 · Cantonese' },
  { code: 'en', label: '英语', enName: 'English', native: 'English' },
  { code: 'ja', label: '日语', enName: 'Japanese', native: '日本語 · Japanese' },
  { code: 'ko', label: '韩语', enName: 'Korean', native: '한국어 · Korean' },
  { code: 'es', label: '西班牙语', enName: 'Spanish', native: 'Español · Spanish' },
  { code: 'fr', label: '法语', enName: 'French', native: 'Français · French' },
  { code: 'de', label: '德语', enName: 'German', native: 'Deutsch · German' },
  { code: 'ru', label: '俄语', enName: 'Russian', native: 'Русский · Russian' },
  { code: 'pt', label: '葡萄牙语', enName: 'Portuguese', native: 'Português · Portuguese' },
  { code: 'it', label: '意大利语', enName: 'Italian', native: 'Italiano · Italian' },
  { code: 'ar', label: '阿拉伯语', enName: 'Arabic', native: 'العربية · Arabic' },
  { code: 'th', label: '泰语', enName: 'Thai', native: 'ไทย · Thai' },
  { code: 'vi', label: '越南语', enName: 'Vietnamese', native: 'Tiếng Việt · Vietnamese' },
  { code: 'id', label: '印尼语', enName: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ms', label: '马来语', enName: 'Malay', native: 'Bahasa Melayu' },
  { code: 'hi', label: '印地语', enName: 'Hindi', native: 'हिन्दी · Hindi' },
  { code: 'tr', label: '土耳其语', enName: 'Turkish', native: 'Türkçe · Turkish' },
  { code: 'nl', label: '荷兰语', enName: 'Dutch', native: 'Nederlands · Dutch' },
  { code: 'pl', label: '波兰语', enName: 'Polish', native: 'Polski · Polish' },
  { code: 'sv', label: '瑞典语', enName: 'Swedish', native: 'Svenska · Swedish' },
  { code: 'da', label: '丹麦语', enName: 'Danish', native: 'Dansk · Danish' },
  { code: 'fi', label: '芬兰语', enName: 'Finnish', native: 'Suomi · Finnish' },
  { code: 'no', label: '挪威语', enName: 'Norwegian', native: 'Norsk · Norwegian' },
  { code: 'uk', label: '乌克兰语', enName: 'Ukrainian', native: 'Українська · Ukrainian' },
  { code: 'cs', label: '捷克语', enName: 'Czech', native: 'Čeština · Czech' },
  { code: 'el', label: '希腊语', enName: 'Greek', native: 'Ελληνικά · Greek' },
  { code: 'he', label: '希伯来语', enName: 'Hebrew', native: 'עברית · Hebrew' },
  { code: 'fa', label: '波斯语', enName: 'Persian', native: 'فارسی · Persian' },
  { code: 'hu', label: '匈牙利语', enName: 'Hungarian', native: 'Magyar · Hungarian' },
  { code: 'ro', label: '罗马尼亚语', enName: 'Romanian', native: 'Română · Romanian' },
  { code: 'bg', label: '保加利亚语', enName: 'Bulgarian', native: 'Български · Bulgarian' },
  { code: 'bn', label: '孟加拉语', enName: 'Bengali', native: 'বাংলা · Bengali' },
  { code: 'ur', label: '乌尔都语', enName: 'Urdu', native: 'اردو · Urdu' },
  { code: 'tl', label: '菲律宾语', enName: 'Filipino', native: 'Filipino · Tagalog' },
];

export const SOURCE_LANGUAGES: LangOption[] = [
  {
    code: 'auto',
    label: '自动识别',
    enName: 'Auto Detect',
    native: 'Auto Detect · 自动识别原声语言',
  },
  ...TARGET_LANGUAGES,
];

export function getLangLabel(
  code: string,
  isSource = false,
  uiLang: UiLanguage = 'zh-CN'
): string {
  const list = isSource ? SOURCE_LANGUAGES : TARGET_LANGUAGES;
  const found = list.find((l) => l.code === code);
  if (!found) return code;
  return uiLang === 'en' || uiLang === 'es' ? found.enName : found.label;
}

export const LanguagePillPicker: React.FC<{
  prefix: string;
  value: string;
  options: LangOption[];
  onChange: (code: string) => void;
  uiLang?: UiLanguage;
  searchPlaceholder?: string;
  accentHighlight?: boolean;
  alignRight?: boolean;
}> = ({
  prefix,
  value,
  options,
  onChange,
  uiLang = 'zh-CN',
  searchPlaceholder = '搜索语言 (如 西班牙语 / 日语 / en)…',
  accentHighlight = false,
  alignRight = false,
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.enName.toLowerCase().includes(q) ||
        o.native.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q)
    );
  }, [options, query]);

  const selected = options.find((o) => o.code === value);
  const displaySelected = selected
    ? uiLang === 'en' || uiLang === 'es'
      ? selected.enName
      : selected.label
    : value;

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          if (!open && wrapRef.current) {
            const rect = wrapRef.current.getBoundingClientRect();
            setOpenUpward(rect.bottom + 280 > window.innerHeight);
          }
          setOpen((o) => !o);
          setQuery('');
        }}
        style={
          accentHighlight
            ? {
                backgroundColor: 'var(--app-accent-soft)',
                borderColor: 'var(--app-accent-border)',
                color: 'var(--app-accent-text)',
              }
            : {
                backgroundColor: 'transparent',
                borderColor: 'var(--app-border-strong)',
                color: 'var(--app-text)',
              }
        }
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer transition hover:opacity-90 whitespace-nowrap"
      >
        <span className="text-[var(--app-muted)] font-normal">{prefix}</span>
        <span className="font-semibold">{displaySelected}</span>
        <ChevronDown
          size={13}
          className={`opacity-75 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          style={{
            backgroundColor: 'var(--app-rail)',
            borderColor: 'var(--app-border-strong)',
          }}
          className={`absolute ${alignRight ? 'right-0' : 'left-0'} ${
            openUpward ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'
          } w-[245px] rounded-2xl border shadow-2xl z-50 overflow-hidden`}
        >
          <div
            style={{ borderColor: 'var(--app-border)' }}
            className="p-1.5 border-b"
          >
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{ backgroundColor: 'var(--app-card)' }}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs text-[var(--app-text)] placeholder-[var(--app-subtle)] border-0 outline-none"
            />
          </div>

          <div className="max-h-[225px] overflow-y-auto p-1 space-y-0.5">
            {filtered.map((opt) => {
              const active = opt.code === value;
              const primaryLabel =
                uiLang === 'en' || uiLang === 'es' ? opt.enName : opt.label;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    onChange(opt.code);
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
                  className="w-full px-2.5 py-2 rounded-xl text-left border-0 cursor-pointer transition flex items-center justify-between gap-2 bg-transparent text-[var(--app-text)] hover:bg-[var(--app-card)]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{primaryLabel}</div>
                    <div className="text-[10.5px] text-[var(--app-muted)] truncate">
                      {opt.native}
                    </div>
                  </div>
                  {active && <Check size={13} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
