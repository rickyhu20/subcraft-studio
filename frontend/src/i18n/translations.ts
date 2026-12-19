import { UiLanguage } from '../types/studio';

export const UI_DICT: Record<UiLanguage, Record<string, string>> = {
  'zh-CN': {
    newTranslation: '新建视频翻译',
    presetsLib: '字幕样式预设库',
    batchQueue: '批量队列',
    exportsLib: '已合成成品库',
    currentQueue: '当前队列',
    recentlyCompleted: '最近完成',
    settingsEntry: '系统设置',
    githubRepo: 'GitHub 开源主页',
    emptyHistory: '暂无翻译记录。在右侧粘贴链接或上传本地视频即可开始。',
    homeBadge: '所见即所得双语视频翻译工作台',
    homeTitle: '今天想翻译哪一段视频？',
    homeSub: '粘贴 YouTube、B站、TikTok、X、Vimeo 等在线视频链接（支持多语种自动识别），或直接拖入本地视频与字幕文件',
    urlPlaceholder: '粘贴 YouTube / B站 / TikTok / X / Vimeo / TED 等视频链接（支持每行一条批量排队），或拖入本地 MP4 / MOV…',
    uploadLocalVideo: '上传本地视频',
    attachSrt: '附带原文字幕 (.srt)',
    sourceLangPrefix: '源语言：',
    targetLangPrefix: '目标语言：',
    searchLangPlaceholder: '搜索 36+ 种语言 (如 西班牙语 / 日语)…',
    openLeftSidebar: '打开左侧边栏',
    closeLeftSidebar: '收起左侧边栏',
    presetLabel: '预设：',
    startExtractBtn: '开始提取并预览',
    importingBtn: '正在导入…',
    styleAndSpacing: '样式与间距',
    proofreadSubs: '双语字幕微调',
    targetTop: '译文在上',
    sourceTop: '原文在上',
    bilingualMode: '双语对照',
    targetOnly: '仅译文',
    sourceOnly: '仅原文',
    targetFont: '译文字体',
    sourceFont: '原文字体',
    targetColor: '译文颜色',
    sourceColor: '原文颜色',
    targetSize: '译文字号',
    sourceSize: '原文字号',
    bilingualGap: '双语间距（译文 ↔ 原文）',
    bottomMargin: '距画面底部间距',
    bgOpacity: '半透明底框浓度',
    strokeWidth: '文字描边粗细',
    confirmSynthesize: '确认预览效果 · 开始合成视频',
    fullscreen: '全屏预览',
    exitFullscreen: '退出全屏',
    expandInspector: '展开右侧调参栏',
    collapseInspector: '收起右侧调参栏',
    tabGeneral: '通用设置',
    tabAppearance: '外观与主题色',
    tabModels: '模型与引擎',
    tabStorage: '存储位置',
    tabGuide: '用户操作指南',
  },
  en: {
    newTranslation: 'New Video Translation',
    presetsLib: 'Subtitle Style Presets',
    batchQueue: 'Batch Queue',
    exportsLib: 'Exported Videos',
    currentQueue: 'Active Queue',
    recentlyCompleted: 'Recently Completed',
    settingsEntry: 'Settings',
    workspaceLogged: 'Local Workspace · Active',
    emptyHistory: 'No translation tasks yet. Paste a URL or drop a video on the right.',
    homeBadge: 'WYSIWYG Bilingual Video Subtitle Studio',
    homeTitle: 'Which video would you like to translate?',
    homeSub: 'Paste any online video URL (YouTube, Bilibili, TikTok, X, Vimeo, TED — auto-detects any language) or drop local files',
    urlPlaceholder: 'Paste online video URLs (YouTube, Bilibili, TikTok, X, Vimeo — one per line for batch), or drop MP4 / MOV files...',
    uploadLocalVideo: 'Upload Video',
    attachSrt: 'Attach Source .SRT',
    sourceLangPrefix: 'Source:',
    targetLangPrefix: 'Target:',
    searchLangPlaceholder: 'Search 36+ languages…',
    openLeftSidebar: 'Open sidebar',
    closeLeftSidebar: 'Close sidebar',
    presetLabel: 'Preset:',
    startExtractBtn: 'Extract & Preview',
    importingBtn: 'Importing…',
    styleAndSpacing: 'Style & Spacing',
    proofreadSubs: 'Edit Subtitles',
    targetTop: 'Translated Top',
    sourceTop: 'Original Top',
    bilingualMode: 'Bilingual',
    targetOnly: 'Translated',
    sourceOnly: 'Original',
    targetFont: 'Translated Font',
    sourceFont: 'Original Font',
    targetColor: 'Translated Color',
    sourceColor: 'Original Color',
    targetSize: 'Translated Size',
    sourceSize: 'Original Size',
    bilingualGap: 'Bilingual Gap',
    bottomMargin: 'Bottom Margin',
    bgOpacity: 'Box Opacity',
    strokeWidth: 'Outline Width',
    confirmSynthesize: 'Confirm Preview · Burn Video',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit Fullscreen',
    expandInspector: 'Expand Inspector',
    collapseInspector: 'Collapse Inspector',
    tabGeneral: 'General',
    tabAppearance: 'Appearance & Theme',
    tabModels: 'AI Models',
    tabStorage: 'Storage & Paths',
    tabGuide: 'User Guide',
    githubRepo: 'GitHub Repository',
  },
  es: {
    newTranslation: 'Nueva Traducción',
    presetsLib: 'Plantillas de Estilo',
    batchQueue: 'Cola por Lotes',
    exportsLib: 'Videos Exportados',
    currentQueue: 'Cola Actual',
    recentlyCompleted: 'Completados',
    settingsEntry: 'Configuración',
    workspaceLogged: 'Espacio Local · Activo',
    emptyHistory: 'Sin tareas aún. Pega un enlace de video en línea o sube un video local.',
    homeBadge: 'Estudio Bilingüe de Subtítulos en Tiempo Real',
    homeTitle: '¿Qué video quieres traducir hoy?',
    homeSub: 'Pega un enlace de YouTube, TikTok, X, Vimeo, Bilibili o arrastra archivos locales',
    urlPlaceholder: 'Pega enlaces de video en línea (uno por línea) o arrastra archivos MP4 / MOV aquí...',
    uploadLocalVideo: 'Subir Video',
    attachSrt: 'Adjuntar .SRT Original',
    sourceLangPrefix: 'Origen:',
    targetLangPrefix: 'Destino:',
    searchLangPlaceholder: 'Buscar entre 36+ idiomas…',
    openLeftSidebar: 'Abrir barra lateral',
    closeLeftSidebar: 'Cerrar barra lateral',
    presetLabel: 'Estilo:',
    startExtractBtn: 'Extraer y Previsualizar',
    importingBtn: 'Importando…',
    styleAndSpacing: 'Estilo y Espacio',
    proofreadSubs: 'Editar Texto',
    targetTop: 'Traducción Arriba',
    sourceTop: 'Original Arriba',
    bilingualMode: 'Bilingüe',
    targetOnly: 'Traducción',
    sourceOnly: 'Original',
    targetFont: 'Fuente Traducción',
    sourceFont: 'Fuente Original',
    targetColor: 'Color Traducción',
    sourceColor: 'Color Original',
    targetSize: 'Tamaño Traducción',
    sourceSize: 'Tamaño Original',
    bilingualGap: 'Espacio Bilingüe',
    bottomMargin: 'Margen Inferior',
    bgOpacity: 'Fondo Opacidad',
    strokeWidth: 'Grosor Borde',
    confirmSynthesize: 'Confirmar y Sintetizar MP4',
    fullscreen: 'Pantalla Completa',
    exitFullscreen: 'Salir',
    expandInspector: 'Abrir Panel',
    collapseInspector: 'Cerrar Panel',
    tabGeneral: 'General',
    tabAppearance: 'Tema y Color',
    tabModels: 'Modelos IA',
    tabStorage: 'Almacenamiento',
    tabGuide: 'Guía de Uso',
    githubRepo: 'Repositorio GitHub',
  },
  ja: {
    newTranslation: '新規動画翻訳',
    presetsLib: '字幕スタイル一覧',
    batchQueue: 'バッチキュー',
    exportsLib: '書き出し済み動画',
    currentQueue: '処理キュー',
    recentlyCompleted: '最近完了',
    settingsEntry: 'システム設定',
    workspaceLogged: 'ローカルワークスペース',
    emptyHistory: '履歴がありません。動画URLを貼り付けるかローカル動画をドロップしてください。',
    homeBadge: 'リアルタイム二言語字幕スタジオ',
    homeTitle: '今日はどの動画を翻訳しますか？',
    homeSub: 'YouTube・Bilibili・TikTok・X・Vimeo等のURLを貼り付け（多言語自動認識）、または動画をドロップ',
    urlPlaceholder: 'オンライン動画URL（複数行で一括登録可）を貼り付け、またはMP4/MOVをドロップ...',
    uploadLocalVideo: 'ローカル動画を選択',
    attachSrt: '原語字幕 (.srt) 添付',
    sourceLangPrefix: '原語:',
    targetLangPrefix: '翻訳先:',
    searchLangPlaceholder: '36以上の言語を検索…',
    openLeftSidebar: 'サイドバーを開く',
    closeLeftSidebar: 'サイドバーを閉じる',
    presetLabel: 'プリセット:',
    startExtractBtn: '抽出してプレビュー',
    importingBtn: '読み込み中…',
    styleAndSpacing: 'スタイルと間隔',
    proofreadSubs: '字幕テキスト校正',
    targetTop: '訳文を上段に',
    sourceTop: '原文を上段に',
    bilingualMode: '二言語併記',
    targetOnly: '訳文のみ',
    sourceOnly: '原文のみ',
    targetFont: '訳文フォント',
    sourceFont: '原文フォント',
    targetColor: '訳文カラー',
    sourceColor: '原文カラー',
    targetSize: '訳文サイズ',
    sourceSize: '原文サイズ',
    bilingualGap: '二言語間の間隔',
    bottomMargin: '下端からの余白',
    bgOpacity: '背景ボックス濃度',
    strokeWidth: '縁取りの太さ',
    confirmSynthesize: 'プレビュー確定・動画を合成',
    fullscreen: '全画面プレビュー',
    exitFullscreen: '全画面終了',
    expandInspector: '右パネルを開く',
    collapseInspector: '右パネルを閉じる',
    tabGeneral: '一般設定',
    tabAppearance: '外観とテーマ色',
    tabModels: 'AIモデル設定',
    tabStorage: '保存先と容量',
    tabGuide: '使い方ガイド',
    githubRepo: 'GitHub リポジトリ',
  },
};

export function tKey(lang: UiLanguage | undefined, key: string): string {
  const dict = UI_DICT[lang || 'zh-CN'] || UI_DICT['zh-CN'];
  return dict[key] || UI_DICT['zh-CN'][key] || key;
}

export function applyThemeTokensToDOM(themeMode: string, accentHex: string) {
  const root = document.documentElement;
  const mode = themeMode || 'warm';
  root.setAttribute('data-theme-mode', mode);

  const hex = (accentHex || '#F59E0B').replace('#', '').trim();
  const fullHex =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex.length === 6
      ? hex
      : 'F59E0B';

  const r = parseInt(fullHex.slice(0, 2), 16) || 245;
  const g = parseInt(fullHex.slice(2, 4), 16) || 158;
  const b = parseInt(fullHex.slice(4, 6), 16) || 11;

  // Relative luminance to pick crisp button foreground text (#141210 vs #FFFFFF)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const fg = lum > 0.62 ? '#141210' : '#FFFFFF';

  // Readable accent highlight text on dark vs light surfaces
  let tr = r,
    tg = g,
    tb = b;
  if (mode === 'light') {
    tr = Math.max(0, Math.round(r * 0.78));
    tg = Math.max(0, Math.round(g * 0.78));
    tb = Math.max(0, Math.round(b * 0.78));
  } else {
    tr = Math.min(255, Math.round(r + (255 - r) * 0.34));
    tg = Math.min(255, Math.round(g + (255 - g) * 0.34));
    tb = Math.min(255, Math.round(b + (255 - b) * 0.34));
  }

  root.style.setProperty('--app-accent', `#${fullHex}`);
  root.style.setProperty('--app-accent-fg', fg);
  root.style.setProperty('--app-accent-soft', `rgba(${r}, ${g}, ${b}, 0.15)`);
  root.style.setProperty('--app-accent-border', `rgba(${r}, ${g}, ${b}, 0.40)`);
  root.style.setProperty('--app-accent-text', `rgb(${tr}, ${tg}, ${tb})`);
}
