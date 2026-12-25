export type BookFormat = 'txt' | 'epub' | 'md' | 'html';

export type ReadingMode = 'scroll' | 'paginated';
export type ColumnMode = 'single' | 'double';
export type ConversionMode = 'none' | 't2s' | 's2t';
export type HighlightColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type ThemeId =
  | 'paper'
  | 'parchment'
  | 'sage'
  | 'mist'
  | 'tea'
  | 'midnight'
  | 'oled';

export interface Chapter {
  id: string;
  index: number;
  title: string;
  /** Cleaned paragraphs for reliable typography, TTS tracking, and highlighting */
  paragraphs: string[];
  charCount: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  description: string;
  format: BookFormat;
  fileName: string;
  fileSize: number;
  coverUrl?: string;
  coverStyle: {
    paletteIndex: number;
    pattern: 'minimal' | 'frame' | 'band' | 'arch';
  };
  totalChapters: number;
  totalChars: number;
  /** Reading progress */
  currentChapterIndex: number;
  /** 0..1 ratio within the current chapter */
  chapterProgress: number;
  /** 0..100 overall percentage */
  overallProgress: number;
  /** Organization */
  category: string;
  pinned: boolean;
  finished: boolean;
  /** Metadata */
  encoding?: string;
  customSplitRegex?: string;
  addedAt: number;
  lastReadAt: number;
  readSeconds: number;
}

export interface BookContentRecord {
  bookId: string;
  chapters: Chapter[];
  /** Stored only for TXT so user can re-decode encoding or re-split chapters anytime */
  rawBuffer?: ArrayBuffer;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterIndex: number;
  chapterTitle: string;
  chapterProgress: number;
  excerpt: string;
  note?: string;
  createdAt: number;
}

export interface Highlight {
  id: string;
  bookId: string;
  chapterIndex: number;
  chapterTitle: string;
  paragraphIndex: number;
  text: string;
  color: HighlightColor;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReplacementRule {
  id: string;
  name: string;
  pattern: string;
  replacement: string;
  isRegex: boolean;
  enabled: boolean;
  /** Empty / undefined means global rule for all books */
  bookId?: string;
}

export interface DailyReadingStat {
  date: string; // YYYY-MM-DD
  seconds: number;
  charsRead: number;
  bookIds: string[];
}

export interface ReadingSettings {
  theme: ThemeId;
  readingMode: ReadingMode;
  columnMode: ColumnMode;
  fontFamily: 'serif' | 'sans' | 'kaiti' | 'mono';
  fontSize: number; // 14 - 34
  fontWeight: 400 | 500;
  lineHeight: number; // 1.4 - 2.6
  paragraphSpacing: number; // 8 - 36 px
  maxWidth: number; // 560 - 1100 px
  indentParagraph: boolean;
  brightness: number; // 40 - 100
  conversion: ConversionMode;
  showStatusBar: boolean;
  pageAnimation: boolean;
  autoScrollSpeed: number; // 1 - 10
  ttsRate: number; // 0.5 - 2.5
  ttsPitch: number; // 0.5 - 1.5
  ttsVoiceURI: string;
}

export interface ReaderThemeConfig {
  id: ThemeId;
  name: string;
  shortName: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  paperTexture?: string;
}
