import type { HighlightColor, ReaderThemeConfig, ReadingSettings, ThemeId } from '../types';

export const READER_THEMES: Record<ThemeId, ReaderThemeConfig> = {
  paper: {
    id: 'paper',
    name: '象牙艺廊',
    shortName: '象牙',
    isDark: false,
    bg: '#F7F6F2',
    surface: '#FFFFFF',
    surfaceMuted: '#EFEDE7',
    border: 'rgba(29, 29, 31, 0.08)',
    text: '#1D1D1F',
    textMuted: '#6E6E73',
    accent: '#1D1D1F',
    accentSoft: 'rgba(29, 29, 31, 0.08)',
  },
  parchment: {
    id: 'parchment',
    name: '暖意宣纸',
    shortName: '暖宣',
    isDark: false,
    bg: '#F4EEE1',
    surface: '#FAF6EC',
    surfaceMuted: '#EAE1CE',
    border: 'rgba(71, 56, 36, 0.11)',
    text: '#2B241B',
    textMuted: '#756857',
    accent: '#855832',
    accentSoft: 'rgba(133, 88, 50, 0.12)',
  },
  sage: {
    id: 'sage',
    name: '青瓷护眼',
    shortName: '青瓷',
    isDark: false,
    bg: '#E3EDE4',
    surface: '#EFF6EF',
    surfaceMuted: '#D4E3D6',
    border: 'rgba(30, 56, 38, 0.1)',
    text: '#1B2920',
    textMuted: '#536A5A',
    accent: '#2B6244',
    accentSoft: 'rgba(43, 98, 68, 0.12)',
  },
  tea: {
    id: 'tea',
    name: '温润茶笺',
    shortName: '茶笺',
    isDark: false,
    bg: '#ECE4D8',
    surface: '#F6F1E9',
    surfaceMuted: '#E0D5C5',
    border: 'rgba(66, 52, 38, 0.11)',
    text: '#2C241E',
    textMuted: '#6F6155',
    accent: '#7D4E2D',
    accentSoft: 'rgba(125, 78, 45, 0.12)',
  },
  mist: {
    id: 'mist',
    name: '静谧霜灰',
    shortName: '霜灰',
    isDark: false,
    bg: '#EEF0F4',
    surface: '#F9FAFC',
    surfaceMuted: '#E2E6EC',
    border: 'rgba(28, 34, 46, 0.09)',
    text: '#1D222B',
    textMuted: '#636B78',
    accent: '#2F5BD3',
    accentSoft: 'rgba(47, 91, 211, 0.11)',
  },
  midnight: {
    id: 'midnight',
    name: '深海静夜',
    shortName: '深海',
    isDark: true,
    bg: '#111720',
    surface: '#18202C',
    surfaceMuted: '#202A39',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#E6EAF0',
    textMuted: '#8B98AC',
    accent: '#76AEFF',
    accentSoft: 'rgba(118, 174, 255, 0.16)',
  },
  oled: {
    id: 'oled',
    name: '曜石纯黑',
    shortName: '曜石',
    isDark: true,
    bg: '#0B0B0D',
    surface: '#161619',
    surfaceMuted: '#212126',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#ECEAE5',
    textMuted: '#8E8E93',
    accent: '#D5A96F',
    accentSoft: 'rgba(213, 169, 111, 0.17)',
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
      '"Noto Serif SC", "Songti SC", "STSong", "Source Han Serif SC", Georgia, serif',
  },
  {
    id: 'sans',
    label: '现代黑体',
    preview: '黑',
    stack:
      '"Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
  },
  {
    id: 'kaiti',
    label: '典雅楷体',
    preview: '楷',
    stack:
      '"Kaiti SC", "STKaiti", "KaiTi", "LXGW WenKai", "Noto Serif SC", Georgia, serif',
  },
  {
    id: 'mono',
    label: '书稿等宽',
    preview: '码',
    stack:
      '"SF Mono", "JetBrains Mono", Menlo, "PingFang SC", monospace',
  },
];

export const DEFAULT_SETTINGS: ReadingSettings = {
  theme: 'paper',
  readingMode: 'paginated',
  columnMode: 'single',
  fontFamily: 'serif',
  fontSize: 19,
  fontWeight: 400,
  lineHeight: 1.9,
  paragraphSpacing: 16,
  maxWidth: 740,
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

/* Editorial gallery hardcover palettes (muted, refined, high-contrast) */
export const COVER_PALETTES: {
  from: string;
  to: string;
  accent: string;
  text: string;
  tag: string;
}[] = [
  { from: '#24303C', to: '#171F27', accent: '#D8C09B', text: '#F7F4EE', tag: '石板墨' },
  { from: '#3B2B23', to: '#241A15', accent: '#E0C39A', text: '#FAF5EC', tag: '胡桃木' },
  { from: '#253A32', to: '#16241F', accent: '#C3DAC8', text: '#F2F7F3', tag: '松烟青' },
  { from: '#402731', to: '#26161D', accent: '#E5C6CF', text: '#FBF4F6', tag: '绛梅暗' },
  { from: '#3A372E', to: '#23211B', accent: '#DDD0A8', text: '#F8F5EB', tag: '古铜灰' },
  { from: '#243147', to: '#151D2B', accent: '#B4C9EB', text: '#F2F6FC', tag: '靛海蓝' },
  { from: '#57392A', to: '#352218', accent: '#E8CCA8', text: '#FCF6EE', tag: '赤陶褐' },
  { from: '#2C2D30', to: '#18191B', accent: '#D0CEC7', text: '#F4F4F2', tag: '曜石炭' },
];

export const HIGHLIGHT_STYLES: Record<
  HighlightColor,
  { label: string; dot: string; bgLight: string; bgDark: string; border: string }
> = {
  amber: {
    label: '暖琥珀',
    dot: '#D99B26',
    bgLight: 'rgba(240, 190, 72, 0.3)',
    bgDark: 'rgba(240, 190, 72, 0.22)',
    border: '#C88D1D',
  },
  emerald: {
    label: '松石绿',
    dot: '#2D8F61',
    bgLight: 'rgba(54, 168, 114, 0.24)',
    bgDark: 'rgba(54, 168, 114, 0.2)',
    border: '#2D8F61',
  },
  sky: {
    label: '蔚蓝',
    dot: '#2F78D8',
    bgLight: 'rgba(56, 134, 232, 0.22)',
    bgDark: 'rgba(56, 134, 232, 0.22)',
    border: '#2F78D8',
  },
  rose: {
    label: '绯樱',
    dot: '#D45472',
    bgLight: 'rgba(222, 92, 122, 0.22)',
    bgDark: 'rgba(222, 92, 122, 0.22)',
    border: '#D45472',
  },
};

export const DEFAULT_CATEGORIES = ['全部藏书', '文学经典', '奇幻武侠', '科幻悬疑', '私藏精选'];
