import type { HighlightColor, ReaderThemeConfig, ReadingSettings, ThemeId } from '../types';

export const READER_THEMES: Record<ThemeId, ReaderThemeConfig> = {
  paper: {
    id: 'paper',
    name: '素纸白',
    shortName: '素白',
    isDark: false,
    bg: '#faf9f6',
    surface: '#ffffff',
    surfaceMuted: '#f2efe9',
    border: '#e7e2d9',
    text: '#22201d',
    textMuted: '#6f6a61',
    accent: '#9c5a2b',
    accentSoft: 'rgba(156, 90, 43, 0.12)',
  },
  parchment: {
    id: 'parchment',
    name: '羊皮护眼',
    shortName: '羊皮',
    isDark: false,
    bg: '#f4ecd8',
    surface: '#fbf6e9',
    surfaceMuted: '#eadec2',
    border: '#dfd0ae',
    text: '#32291c',
    textMuted: '#786951',
    accent: '#8c4f1d',
    accentSoft: 'rgba(140, 79, 29, 0.14)',
  },
  sage: {
    id: 'sage',
    name: '豆沙护眼绿',
    shortName: '护眼绿',
    isDark: false,
    bg: '#dcebd9',
    surface: '#eaf4e8',
    surfaceMuted: '#cce0c8',
    border: '#b8d1b3',
    text: '#1e2f21',
    textMuted: '#4e6852',
    accent: '#2c6e49',
    accentSoft: 'rgba(44, 110, 73, 0.14)',
  },
  tea: {
    id: 'tea',
    name: '温润茶纸',
    shortName: '茶纸',
    isDark: false,
    bg: '#ede4d8',
    surface: '#f6f0e8',
    surfaceMuted: '#e1d4c3',
    border: '#d3c2ac',
    text: '#2f2620',
    textMuted: '#726256',
    accent: '#8b4513',
    accentSoft: 'rgba(139, 69, 19, 0.13)',
  },
  mist: {
    id: 'mist',
    name: '淡雅烟灰',
    shortName: '烟灰',
    isDark: false,
    bg: '#eceef1',
    surface: '#f6f7f9',
    surfaceMuted: '#dfe3e8',
    border: '#cfd5dd',
    text: '#1f242c',
    textMuted: '#5f6875',
    accent: '#3b5bdb',
    accentSoft: 'rgba(59, 91, 219, 0.12)',
  },
  midnight: {
    id: 'midnight',
    name: '深海夜读',
    shortName: '深蓝',
    isDark: true,
    bg: '#131b26',
    surface: '#1b2636',
    surfaceMuted: '#223044',
    border: '#2c3d55',
    text: '#d4dce7',
    textMuted: '#8899ae',
    accent: '#6fa8ff',
    accentSoft: 'rgba(111, 168, 255, 0.18)',
  },
  oled: {
    id: 'oled',
    name: '午夜墨黑',
    shortName: '墨黑',
    isDark: true,
    bg: '#121212',
    surface: '#1b1b1b',
    surfaceMuted: '#252525',
    border: '#2f2f2f',
    text: '#cfcbc4',
    textMuted: '#88837b',
    accent: '#d69e5c',
    accentSoft: 'rgba(214, 158, 92, 0.18)',
  },
};

export const THEME_LIST: ReaderThemeConfig[] = Object.values(READER_THEMES);

export const FONT_OPTIONS: {
  id: ReadingSettings['fontFamily'];
  label: string;
  preview: string;
  stack: string;
}[] = [
  {
    id: 'serif',
    label: '宋体衬线',
    preview: '宋',
    stack:
      '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", "SimSun", Georgia, Cambria, serif',
  },
  {
    id: 'sans',
    label: '现代黑体',
    preview: '黑',
    stack:
      '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif',
  },
  {
    id: 'kaiti',
    label: '典雅楷体',
    preview: '楷',
    stack:
      '"Kaiti SC", "STKaiti", "KaiTi", "FangSong", "LXGW WenKai", Georgia, serif',
  },
  {
    id: 'mono',
    label: '等宽书稿',
    preview: '码',
    stack:
      '"JetBrains Mono", "SFMono-Regular", "Menlo", "PingFang SC", monospace',
  },
];

export const DEFAULT_SETTINGS: ReadingSettings = {
  theme: 'parchment',
  readingMode: 'scroll',
  columnMode: 'single',
  fontFamily: 'serif',
  fontSize: 19,
  fontWeight: 400,
  lineHeight: 1.9,
  paragraphSpacing: 16,
  maxWidth: 780,
  indentParagraph: true,
  brightness: 100,
  conversion: 'none',
  showStatusBar: true,
  pageAnimation: true,
  autoScrollSpeed: 3,
  ttsRate: 1.0,
  ttsPitch: 1.0,
  ttsVoiceURI: '',
};

export const COVER_PALETTES: {
  from: string;
  to: string;
  accent: string;
  text: string;
  tag: string;
}[] = [
  { from: '#263849', to: '#15202b', accent: '#d8b482', text: '#f6efe4', tag: '墨蓝' },
  { from: '#4b2c20', to: '#24140e', accent: '#e3b878', text: '#fbf3e4', tag: '檀木' },
  { from: '#244138', to: '#11221d', accent: '#b7d5b5', text: '#eff7f0', tag: '青黛' },
  { from: '#4d2b3b', to: '#26131c', accent: '#e7b9c4', text: '#fdf2f5', tag: '绛紫' },
  { from: '#3d3929', to: '#1e1c13', accent: '#d4c38e', text: '#f8f4e6', tag: '古铜' },
  { from: '#29354d', to: '#131926', accent: '#9bb8e8', text: '#f0f5fc', tag: '靛青' },
  { from: '#5c3c24', to: '#2e1d10', accent: '#ebd09e', text: '#fcf5e8', tag: '赭石' },
  { from: '#2c3d3f', to: '#151f20', accent: '#a4d1cf', text: '#eff7f7', tag: '松烟' },
];

export const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  { label: string; dot: string; bgLight: string; bgDark: string; border: string }
> = {
  amber: {
    label: '暖黄',
    dot: '#e6a82e',
    bgLight: 'rgba(245, 194, 66, 0.34)',
    bgDark: 'rgba(245, 194, 66, 0.24)',
    border: '#d99a1e',
  },
  emerald: {
    label: '青绿',
    dot: '#2f9e69',
    bgLight: 'rgba(56, 178, 118, 0.28)',
    bgDark: 'rgba(56, 178, 118, 0.22)',
    border: '#2f9e69',
  },
  sky: {
    label: '晴蓝',
    dot: '#3682e6',
    bgLight: 'rgba(66, 149, 245, 0.26)',
    bgDark: 'rgba(66, 149, 245, 0.24)',
    border: '#3682e6',
  },
  rose: {
    label: '绛粉',
    dot: '#df5a78',
    bgLight: 'rgba(232, 99, 128, 0.26)',
    bgDark: 'rgba(232, 99, 128, 0.24)',
    border: '#df5a78',
  },
};

export const DEFAULT_CATEGORIES = ['默认书架', '玄幻奇幻', '都市悬疑', '科幻未来', '经典名著', '收藏精选'];
