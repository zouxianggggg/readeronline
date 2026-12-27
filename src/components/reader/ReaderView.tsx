import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Headphones,
  List,
  Maximize2,
  Minimize2,
  Moon,
  NotebookPen,
  Pause,
  Play,
  PlayCircle,
  Search,
  Settings2,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import type {
  Book,
  Bookmark,
  Chapter,
  Highlight,
  HighlightColor,
  ReaderThemeConfig,
  ReadingSettings,
  ReplacementRule,
} from '../../types';
import { FONT_OPTIONS, HIGHLIGHT_STYLES } from '../../constants/themes';
import { convertChinese, ensureConverterLoaded, isConverterReady } from '../../utils/chineseConvert';
import { applyReplacementRules } from '../../utils/replacement';
import { generateId } from '../../utils/parsers';
import {
  deleteBookmark,
  deleteHighlight,
  getBookmarksByBook,
  getHighlightsByBook,
  getProgressSnapshotSync,
  recordReadingActivity,
  saveBookmark,
  saveHighlight,
  saveProgressSnapshotSync,
} from '../../utils/storage';
import { ReaderDrawer } from './ReaderDrawer';
import { ReaderSettingsPanel } from './ReaderSettingsPanel';
import { SearchDrawer } from './SearchDrawer';
import { TtsBar } from './TtsBar';
import { QuoteCardModal } from './QuoteCardModal';

interface ReaderViewProps {
  book: Book;
  chapters: Chapter[];
  settings: ReadingSettings;
  theme: ReaderThemeConfig;
  replacementRules: ReplacementRule[];
  onBack: () => void;
  onUpdateBook: (book: Book) => Promise<void>;
  onChangeSettings: (patch: Partial<ReadingSettings>) => void;
  onToggleDarkMode: () => void;
}

interface SelectionMenuState {
  text: string;
  paragraphIndex: number;
  x: number;
  y: number;
}

type PageRestoreTarget =
  | { kind: 'start' }
  | { kind: 'end' }
  | { kind: 'exact'; pageIndex: number; totalPages?: number; fallbackRatio: number }
  | { kind: 'ratio'; ratio: number }
  | null;

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  chapters,
  settings,
  theme,
  replacementRules,
  onBack,
  onUpdateBook,
  onChangeSettings,
  onToggleDarkMode,
}) => {
  // Resolve freshest saved progress (preferring newer synchronous localStorage snapshot over IndexedDB)
  const initialProgress = useMemo(() => {
    const snap = getProgressSnapshotSync(book.id);
    const useSnap = Boolean(snap && snap.lastReadAt >= book.lastReadAt);
    const chIdx = Math.min(
      Math.max(0, useSnap && snap ? snap.currentChapterIndex : book.currentChapterIndex),
      Math.max(0, chapters.length - 1)
    );
    const chRatio = useSnap && snap ? snap.chapterProgress : book.chapterProgress || 0;
    const savedPageIndex =
      useSnap && snap && typeof snap.pageIndex === 'number'
        ? snap.pageIndex
        : snap &&
            snap.currentChapterIndex === chIdx &&
            typeof snap.pageIndex === 'number'
          ? snap.pageIndex
          : undefined;
    const savedTotalPages =
      savedPageIndex !== undefined && snap ? snap.totalPages : undefined;
    return { chIdx, chRatio, savedPageIndex, savedTotalPages };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  const [chapterIndex, setChapterIndex] = useState(initialProgress.chIdx);
  const [chapterProgress, setChapterProgress] = useState(initialProgress.chRatio);
  const [showChrome, setShowChrome] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'toc' | 'bookmarks' | 'notes'>('toc');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState('');
  const [activeSearchKeyword, setActiveSearchKeyword] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [clockTime, setClockTime] = useState(() =>
    new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  );

  // Bookmarks & Highlights
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenuState | null>(null);
  const [noteDraft, setNoteDraft] = useState<{
    text: string;
    paragraphIndex: number;
    color: HighlightColor;
    note: string;
  } | null>(null);

  // Quote Share Card
  const [quoteCard, setQuoteCard] = useState<{
    quote: string;
    chapterTitle: string;
    note?: string;
  } | null>(null);

  // Paginated Mode state (native 120Hz ProMotion CSS scroll-snap engine)
  const chapterStageRef = useRef<HTMLDivElement>(null);
  const paginatedViewportRef = useRef<HTMLDivElement>(null);
  const paginatedTrackRef = useRef<HTMLDivElement>(null);
  const paginatedContentRef = useRef<HTMLDivElement>(null);
  const [vpWidth, setVpWidth] = useState(0);
  const [pageIndex, setPageIndex] = useState(initialProgress.savedPageIndex ?? 0);
  const [totalPages, setTotalPages] = useState(initialProgress.savedTotalPages ?? 1);
  const [pageStep, setPageStep] = useState(0);
  const pageStepRef = useRef(0);
  const showChromeRef = useRef(showChrome);
  showChromeRef.current = showChrome;
  const isProgrammaticScrollRef = useRef(false);
  const pendingChapterAnimDirRef = useRef<'next' | 'prev' | null>(null);
  const pullHintKeyRef = useRef('');
  const [chapterPullHint, setChapterPullHint] = useState<{
    dir: 'prev' | 'next';
    ready: boolean;
    label: string;
  } | null>(null);
  const pendingPageTargetRef = useRef<PageRestoreTarget>(
    initialProgress.savedPageIndex !== undefined
      ? {
          kind: 'exact',
          pageIndex: initialProgress.savedPageIndex,
          totalPages: initialProgress.savedTotalPages,
          fallbackRatio: initialProgress.chRatio,
        }
      : initialProgress.chRatio > 0
        ? { kind: 'ratio', ratio: initialProgress.chRatio }
        : { kind: 'start' }
  );
  const hasRestoredInitialRef = useRef(false);
  const pageIndexRef = useRef(pageIndex);
  pageIndexRef.current = pageIndex;
  const totalPagesRef = useRef(totalPages);
  totalPagesRef.current = totalPages;
  const prevReadingModeRef = useRef(settings.readingMode);
  const justDraggedAtRef = useRef(0);
  const boundaryTouchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    startTime: number;
    startPage: number;
    moved: boolean;
    rubberBanded: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    startTime: 0,
    startPage: 0,
    moved: false,
    rubberBanded: false,
  });
  const boundaryWheelRef = useRef<{
    accum: number;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ accum: 0, timer: null });

  // Scroll Mode ref
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pendingScrollRatioRef = useRef<number | null>(initialProgress.chRatio);
  const pendingParagraphRef = useRef<number | null>(null);

  // Auto-scroll state
  const [autoScrollActive, setAutoScrollActive] = useState(false);
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);

  // TTS Audio Reader state
  const [ttsOpen, setTtsOpen] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const [ttsParagraphIndex, setTtsParagraphIndex] = useState(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [stopAfterChapter, setStopAfterChapter] = useState(false);
  const ttsSessionRef = useRef(0);

  // Reading timer refs
  const bookRef = useRef(book);
  bookRef.current = book;
  const chapterIndexRef = useRef(chapterIndex);
  chapterIndexRef.current = chapterIndex;
  const chapterProgressRef = useRef(chapterProgress);
  chapterProgressRef.current = chapterProgress;
  const readSecondsAccRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // Clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setClockTime(
        new Date().toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  // Load bookmarks & highlights from local IndexedDB
  useEffect(() => {
    let active = true;
    Promise.all([
      getBookmarksByBook(book.id),
      getHighlightsByBook(book.id),
    ]).then(([localBms, localHls]) => {
      if (!active) return;
      setBookmarks(localBms.sort((a, b) => b.createdAt - a.createdAt));
      setHighlights(
        localHls.sort((a, b) => {
          if (a.chapterIndex !== b.chapterIndex) return a.chapterIndex - b.chapterIndex;
          if (a.paragraphIndex !== b.paragraphIndex)
            return a.paragraphIndex - b.paragraphIndex;
          return a.createdAt - b.createdAt;
        })
      );
    });
    return () => {
      active = false;
    };
  }, [book.id]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Lazy-load OpenCC dictionary only when user enables S2T/T2S conversion
  const [converterVersion, setConverterVersion] = useState(0);
  useEffect(() => {
    if (settings.conversion === 'none' || isConverterReady(settings.conversion)) return;
    let active = true;
    ensureConverterLoaded(settings.conversion).then(() => {
      if (active) setConverterVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [settings.conversion]);

  // Current chapter + processed text (purification rules + S2T/T2S conversion)
  const currentChapter = chapters[chapterIndex] || chapters[0];

  const processedTitle = useMemo(() => {
    if (!currentChapter) return '';
    const purified = applyReplacementRules(
      currentChapter.title,
      replacementRules,
      book.id
    );
    return convertChinese(purified, settings.conversion);
  }, [currentChapter, replacementRules, book.id, settings.conversion, converterVersion]);

  const processedParagraphs = useMemo(() => {
    if (!currentChapter) return [];
    return currentChapter.paragraphs
      .map((p) => {
        const purified = applyReplacementRules(p, replacementRules, book.id);
        return convertChinese(purified, settings.conversion).trim();
      })
      .filter((p) => p.length > 0);
  }, [currentChapter, replacementRules, book.id, settings.conversion, converterVersion]);

  const chapterHighlights = useMemo(
    () => highlights.filter((h) => h.chapterIndex === chapterIndex),
    [highlights, chapterIndex]
  );

  // Calculate overall progress %
  const computeOverallProgress = useCallback(
    (chIdx: number, chRatio: number) => {
      if (chapters.length === 0) return 0;
      const total = book.totalChars || chapters.reduce((s, c) => s + c.charCount, 0);
      if (total <= 0) {
        return Math.min(100, ((chIdx + chRatio) / chapters.length) * 100);
      }
      let beforeChars = 0;
      for (let i = 0; i < chIdx && i < chapters.length; i++) {
        beforeChars += chapters[i].charCount;
      }
      const curChars = chapters[chIdx]?.charCount || 0;
      return Math.min(100, ((beforeChars + curChars * chRatio) / total) * 100);
    },
    [chapters, book.totalChars]
  );

  const overallProgress = useMemo(
    () => computeOverallProgress(chapterIndex, chapterProgress),
    [computeOverallProgress, chapterIndex, chapterProgress]
  );

  // Synchronous real-time snapshot writer (guaranteed to survive instant Safari tab close / Back)
  const writeProgressSync = useCallback(
    (chIdx: number, chRatio: number, pgIdx?: number, totalPgs?: number) => {
      const latest = bookRef.current;
      const overall = computeOverallProgress(chIdx, chRatio);
      const isAtEnd =
        chIdx >= chapters.length - 1 && (chRatio >= 0.92 || chapters.length === 1);
      const now = Date.now();
      saveProgressSnapshotSync(latest.id, {
        currentChapterIndex: chIdx,
        chapterProgress: Number(chRatio.toFixed(4)),
        overallProgress: Number(overall.toFixed(2)),
        pageIndex: pgIdx,
        totalPages: totalPgs,
        lastReadAt: now,
        finished: latest.finished || isAtEnd,
      });
      return { overall, isAtEnd, now };
    },
    [chapters.length, computeOverallProgress]
  );

  // Save reading progress to both synchronous localStorage AND IndexedDB
  const persistProgress = useCallback(
    async (
      chIdx: number,
      chRatio: number,
      addedSecs = 0,
      pgIdx?: number,
      totalPgs?: number
    ) => {
      const latest = bookRef.current;
      const { overall, isAtEnd, now } = writeProgressSync(
        chIdx,
        chRatio,
        pgIdx,
        totalPgs
      );
      const updated: Book = {
        ...latest,
        currentChapterIndex: chIdx,
        chapterProgress: Number(chRatio.toFixed(4)),
        overallProgress: Number(overall.toFixed(2)),
        lastReadAt: now,
        readSeconds: latest.readSeconds + addedSecs,
        finished: latest.finished || isAtEnd,
      };
      bookRef.current = updated;
      await onUpdateBook(updated);
    },
    [writeProgressSync, onUpdateBook]
  );

  // Flush current live position synchronously (used by pagehide, visibilitychange, Back button, unmount)
  const flushCurrentProgressSync = useCallback(
    (addedSecs = 0) => {
      if (!hasRestoredInitialRef.current) return;
      const pgIdx =
        settings.readingMode === 'paginated' ? pageIndexRef.current : undefined;
      const totalPgs =
        settings.readingMode === 'paginated' ? totalPagesRef.current : undefined;
      void persistProgress(
        chapterIndexRef.current,
        chapterProgressRef.current,
        addedSecs,
        pgIdx,
        totalPgs
      );
    },
    [settings.readingMode, persistProgress]
  );

  // Short-debounced IndexedDB sync when chapter/progress changes (after initial restore finishes)
  useEffect(() => {
    if (!hasRestoredInitialRef.current) return;
    const pgIdx =
      settings.readingMode === 'paginated' ? pageIndexRef.current : undefined;
    const totalPgs =
      settings.readingMode === 'paginated' ? totalPagesRef.current : undefined;
    writeProgressSync(chapterIndex, chapterProgress, pgIdx, totalPgs);

    const timer = setTimeout(() => {
      void persistProgress(chapterIndex, chapterProgress, 0, pgIdx, totalPgs);
    }, 180);
    return () => clearTimeout(timer);
  }, [
    chapterIndex,
    chapterProgress,
    pageIndex,
    settings.readingMode,
    writeProgressSync,
    persistProgress,
  ]);

  // Guaranteed iOS Safari / desktop flush on tab close, app switch, or browser Back
  useEffect(() => {
    const onPageHide = () => flushCurrentProgressSync(0);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentProgressSync(0);
      }
    };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flushCurrentProgressSync]);

  // Active reading timer (ticks every 1s while visible, flushes every 15s & on unmount)
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        readSecondsAccRef.current += 1;
        if (readSecondsAccRef.current >= 15) {
          const delta = readSecondsAccRef.current;
          readSecondsAccRef.current = 0;
          void recordReadingActivity(bookRef.current.id, delta, 0);
          flushCurrentProgressSync(delta);
        }
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      const rem = readSecondsAccRef.current;
      readSecondsAccRef.current = 0;
      if (rem > 0) {
        void recordReadingActivity(bookRef.current.id, rem, 0);
      }
      flushCurrentProgressSync(rem);
    };
  }, [flushCurrentProgressSync]);

  // Preserve reading position when toggling between Scroll Mode <-> Paginated Mode
  useEffect(() => {
    if (prevReadingModeRef.current === settings.readingMode) return;
    prevReadingModeRef.current = settings.readingMode;
    if (settings.readingMode === 'paginated') {
      pendingPageTargetRef.current = {
        kind: 'ratio',
        ratio: chapterProgressRef.current,
      };
    } else {
      pendingScrollRatioRef.current = chapterProgressRef.current;
    }
  }, [settings.readingMode]);

  // Chapter navigation
  const goToChapter = useCallback(
    (
      nextIndex: number,
      opts?: {
        ratio?: number;
        paragraphIndex?: number;
        pageTarget?: 'start' | 'end';
        transitionDir?: 'next' | 'prev';
      }
    ) => {
      const clamped = Math.min(Math.max(0, nextIndex), chapters.length - 1);
      setSelectionMenu(null);
      pullHintKeyRef.current = '';
      setChapterPullHint(null);
      pendingChapterAnimDirRef.current = opts?.transitionDir ?? null;
      setChapterIndex(clamped);
      const ratio = opts?.ratio ?? (opts?.pageTarget === 'end' ? 0.99 : 0);
      setChapterProgress(ratio);
      pendingScrollRatioRef.current = opts?.paragraphIndex != null ? null : ratio;
      pendingParagraphRef.current = opts?.paragraphIndex ?? null;
      if (opts?.pageTarget === 'end') {
        pendingPageTargetRef.current = { kind: 'end' };
      } else if (opts?.pageTarget === 'start') {
        pendingPageTargetRef.current = { kind: 'start' };
        pageIndexRef.current = 0;
        setPageIndex(0);
      } else if (opts?.ratio !== undefined && opts.ratio > 0) {
        pendingPageTargetRef.current = { kind: 'ratio', ratio: opts.ratio };
      } else {
        pendingPageTargetRef.current = { kind: 'start' };
        pageIndexRef.current = 0;
        setPageIndex(0);
      }
      setTtsParagraphIndex(opts?.paragraphIndex ?? 0);
      hasRestoredInitialRef.current = true;
      writeProgressSync(clamped, ratio, opts?.pageTarget === 'start' ? 0 : undefined);
    },
    [chapters.length, writeProgressSync]
  );

  // Restore scroll position or jump to paragraph in Scroll Mode (window-level scroll for iOS Safari auto-collapse)
  useEffect(() => {
    if (settings.readingMode !== 'scroll') return;

    const raf = requestAnimationFrame(() => {
      if (pendingParagraphRef.current !== null) {
        const targetEl = scrollContainerRef.current?.querySelector(
          `[data-para-index="${pendingParagraphRef.current}"]`
        ) as HTMLElement | null;
        if (targetEl) {
          targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
        pendingParagraphRef.current = null;
        pendingScrollRatioRef.current = null;
      } else if (pendingScrollRatioRef.current !== null) {
        const doc = document.documentElement;
        const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
        window.scrollTo({
          top: Math.round(maxScroll * pendingScrollRatioRef.current),
          behavior: 'auto',
        });
        pendingScrollRatioRef.current = null;
      }
      hasRestoredInitialRef.current = true;
    });
    return () => cancelAnimationFrame(raf);
  }, [chapterIndex, settings.readingMode, processedParagraphs.length]);

  // Track window scroll progress & auto-hide toolbars when scrolling down (syncs with Safari bar collapse)
  useEffect(() => {
    if (settings.readingMode !== 'scroll') return;
    let lastY = window.scrollY;

    const onWindowScroll = () => {
      const y = window.scrollY;
      const doc = document.documentElement;
      const maxScroll = doc.scrollHeight - window.innerHeight;
      const ratio = maxScroll <= 0 ? 1 : Math.min(1, Math.max(0, y / maxScroll));
      setChapterProgress(ratio);
      if (hasRestoredInitialRef.current) {
        writeProgressSync(chapterIndexRef.current, ratio);
      }
      if (y - lastY > 14 && y > 48) {
        setShowChrome((cur) => (cur ? false : cur));
      }
      lastY = y;
    };

    window.addEventListener('scroll', onWindowScroll, { passive: true });
    return () => window.removeEventListener('scroll', onWindowScroll);
  }, [settings.readingMode, writeProgressSync]);

  // Lock body scroll only in Paginated Mode so iOS Safari never vertically rubber-bands during horizontal page drag
  useEffect(() => {
    if (settings.readingMode !== 'paginated') return;
    window.scrollTo(0, 0);
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
    };
  }, [settings.readingMode]);

  // Exact full-bleed column geometry: zero clipped blank margins on screen edges
  const paginatedMetrics = useMemo(() => {
    const w = Math.floor(vpWidth > 0 ? vpWidth : 390);
    const isDouble = settings.columnMode === 'double' && w >= 820;
    // Ultra-clean minimal text inset so pages glide edge-to-edge with zero blank border strips
    const edgePad = w < 640 ? 10 : 14;
    const colGap = edgePad * 2;
    if (isDouble) {
      const colWidth = Math.max(200, Math.floor((w - edgePad * 4) / 2));
      const spreadWidth = (colWidth + colGap) * 2;
      return {
        isDouble: true,
        edgePad,
        colGap,
        colWidth,
        contentWidth: spreadWidth,
        step: spreadWidth,
        colStride: colWidth + colGap,
      };
    }
    const colWidth = Math.max(160, w - edgePad * 2);
    return {
      isDouble: false,
      edgePad,
      colGap,
      colWidth,
      contentWidth: w,
      step: w,
      colStride: w,
    };
  }, [vpWidth, settings.columnMode]);

  // Paginated Mode measurement & recalculation (synchronously positions native scrollLeft before paint)
  const recalculatePagination = useCallback(() => {
    if (settings.readingMode !== 'paginated') return;
    const vp = paginatedViewportRef.current;
    const content = paginatedContentRef.current;
    if (!vp || !content) return;

    const measuredW = Math.floor(vp.clientWidth);
    if (measuredW <= 0) return;

    // Wait for React to render paginatedContentRef at the true viewport width before measuring/restoring
    if (measuredW !== vpWidth) {
      setVpWidth(measuredW);
      return;
    }

    const isDouble = settings.columnMode === 'double' && measuredW >= 820;
    const edgePad = measuredW < 640 ? 10 : 14;
    const colGap = edgePad * 2;
    const colWidth = isDouble
      ? Math.max(200, Math.floor((measuredW - edgePad * 4) / 2))
      : Math.max(160, measuredW - edgePad * 2);
    const colStride = colWidth + colGap;
    const step = isDouble ? colStride * 2 : measuredW;

    const scrollW = content.scrollWidth;
    const totalCols = Math.max(1, Math.round((scrollW + edgePad) / colStride));
    const pages = isDouble ? Math.max(1, Math.ceil(totalCols / 2)) : totalCols;

    pageStepRef.current = step;
    setPageStep(step);
    setTotalPages(pages);
    totalPagesRef.current = pages;

    let target = pageIndexRef.current;
    const pending = pendingPageTargetRef.current;

    if (pendingParagraphRef.current !== null) {
      const paraEl = content.querySelector(
        `[data-para-index="${pendingParagraphRef.current}"]`
      ) as HTMLElement | null;
      if (paraEl) {
        target = Math.min(pages - 1, Math.max(0, Math.floor(paraEl.offsetLeft / step)));
      }
      pendingParagraphRef.current = null;
      pendingPageTargetRef.current = null;
    } else if (pending?.kind === 'start') {
      target = 0;
      pendingPageTargetRef.current = null;
    } else if (pending?.kind === 'end') {
      target = pages - 1;
      pendingPageTargetRef.current = null;
    } else if (pending?.kind === 'exact') {
      if (pending.totalPages && pending.totalPages === pages) {
        target = Math.min(pages - 1, Math.max(0, pending.pageIndex));
      } else {
        target = Math.min(
          pages - 1,
          Math.max(0, Math.round(pending.fallbackRatio * Math.max(0, pages - 1)))
        );
      }
      pendingPageTargetRef.current = null;
    } else if (pending?.kind === 'ratio') {
      target = Math.min(
        pages - 1,
        Math.max(0, Math.round(pending.ratio * Math.max(0, pages - 1)))
      );
      pendingPageTargetRef.current = null;
    } else {
      target = Math.min(pages - 1, Math.max(0, target));
    }

    // Ensure track width is applied synchronously in the DOM BEFORE jumping scrollLeft
    if (paginatedTrackRef.current) {
      paginatedTrackRef.current.style.width = `${pages * step}px`;
    }
    const desiredScrollLeft = target * step;
    if (Math.abs(vp.scrollLeft - desiredScrollLeft) > 1) {
      isProgrammaticScrollRef.current = true;
      vp.style.scrollSnapType = 'none';
      vp.scrollLeft = desiredScrollLeft;
      void vp.scrollLeft;
      vp.style.scrollSnapType = 'x mandatory';
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }

    pageIndexRef.current = target;
    setPageIndex(target);
    const ratio = pages <= 1 ? 1 : target / (pages - 1);
    setChapterProgress(ratio);
    hasRestoredInitialRef.current = true;
    writeProgressSync(chapterIndexRef.current, ratio, target, pages);

    // Directional cross-chapter entrance glide on the outer stage (120Hz GPU compositor animation)
    const animDir = pendingChapterAnimDirRef.current;
    if (animDir !== null) {
      pendingChapterAnimDirRef.current = null;
      const stage = chapterStageRef.current;
      if (stage) {
        if (settings.pageAnimation) {
          const enterOffset = Math.round(step * 0.42);
          stage.style.transition = 'none';
          stage.style.transform = `translate3d(${animDir === 'next' ? enterOffset : -enterOffset}px, 0, 0)`;
          stage.style.opacity = '0.25';
          void stage.offsetWidth;
          requestAnimationFrame(() => {
            if (!chapterStageRef.current) return;
            chapterStageRef.current.style.transition =
              'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease-out';
            chapterStageRef.current.style.transform = 'translate3d(0px, 0, 0)';
            chapterStageRef.current.style.opacity = '1';
          });
        } else {
          stage.style.transition = 'none';
          stage.style.transform = 'translate3d(0px, 0, 0)';
          stage.style.opacity = '1';
        }
      }
    }
  }, [settings.readingMode, settings.columnMode, settings.pageAnimation, vpWidth, writeProgressSync]);

  useLayoutEffect(() => {
    if (settings.readingMode !== 'paginated') return;
    recalculatePagination();
    const vp = paginatedViewportRef.current;
    if (!vp) return;

    const ro = new ResizeObserver(() => recalculatePagination());
    ro.observe(vp);
    const vv = window.visualViewport;
    const onVvResize = () => requestAnimationFrame(recalculatePagination);
    vv?.addEventListener('resize', onVvResize);
    window.addEventListener('orientationchange', onVvResize);
    return () => {
      ro.disconnect();
      vv?.removeEventListener('resize', onVvResize);
      window.removeEventListener('orientationchange', onVvResize);
    };
  }, [
    settings.readingMode,
    settings.fontSize,
    settings.lineHeight,
    settings.paragraphSpacing,
    settings.fontFamily,
    settings.columnMode,
    settings.maxWidth,
    settings.indentParagraph,
    chapterIndex,
    processedParagraphs,
    vpWidth,
    recalculatePagination,
  ]);

  const turnNextPage = useCallback(() => {
    if (settings.readingMode === 'paginated') {
      const curPage = pageIndexRef.current;
      const maxPages = totalPagesRef.current;
      if (curPage < maxPages - 1) {
        const next = curPage + 1;
        const step = pageStepRef.current || paginatedMetrics.step;
        const vp = paginatedViewportRef.current;
        if (vp && step > 0) {
          vp.scrollTo({
            left: next * step,
            behavior: settings.pageAnimation ? 'smooth' : 'auto',
          });
        }
        const ratio = maxPages <= 1 ? 1 : next / (maxPages - 1);
        pageIndexRef.current = next;
        setPageIndex(next);
        setChapterProgress(ratio);
        hasRestoredInitialRef.current = true;
        void persistProgress(chapterIndex, ratio, 0, next, maxPages);
      } else if (chapterIndex < chapters.length - 1) {
        goToChapter(chapterIndex + 1, { pageTarget: 'start', transitionDir: 'next' });
      } else {
        showToast('已经是最后一页了');
      }
    } else {
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 24) {
        if (chapterIndex < chapters.length - 1) {
          goToChapter(chapterIndex + 1, { ratio: 0 });
        } else {
          showToast('已经是最后一章了');
        }
      } else {
        window.scrollBy({ top: window.innerHeight * 0.86, behavior: 'smooth' });
      }
    }
  }, [
    settings.readingMode,
    settings.pageAnimation,
    paginatedMetrics.step,
    chapterIndex,
    chapters.length,
    goToChapter,
    persistProgress,
    showToast,
  ]);

  const turnPrevPage = useCallback(() => {
    if (settings.readingMode === 'paginated') {
      const curPage = pageIndexRef.current;
      const maxPages = totalPagesRef.current;
      if (curPage > 0) {
        const prev = curPage - 1;
        const step = pageStepRef.current || paginatedMetrics.step;
        const vp = paginatedViewportRef.current;
        if (vp && step > 0) {
          vp.scrollTo({
            left: prev * step,
            behavior: settings.pageAnimation ? 'smooth' : 'auto',
          });
        }
        const ratio = maxPages <= 1 ? 1 : prev / (maxPages - 1);
        pageIndexRef.current = prev;
        setPageIndex(prev);
        setChapterProgress(ratio);
        hasRestoredInitialRef.current = true;
        void persistProgress(chapterIndex, ratio, 0, prev, maxPages);
      } else if (chapterIndex > 0) {
        goToChapter(chapterIndex - 1, { pageTarget: 'end', transitionDir: 'prev' });
      } else {
        showToast('已经是第一页了');
      }
    } else {
      if (window.scrollY <= 16) {
        if (chapterIndex > 0) {
          goToChapter(chapterIndex - 1, { ratio: 0.98 });
        } else {
          showToast('已经是第一章了');
        }
      } else {
        window.scrollBy({ top: -window.innerHeight * 0.86, behavior: 'smooth' });
      }
    }
  }, [
    settings.readingMode,
    settings.pageAnimation,
    paginatedMetrics.step,
    chapterIndex,
    goToChapter,
    persistProgress,
    showToast,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setSettingsOpen(false);
        setSearchOpen(false);
        setSelectionMenu(null);
        setShowChrome(false);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        turnNextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnPrevPage();
      } else if (e.key === ' ') {
        if (autoScrollActive) {
          e.preventDefault();
          setAutoScrollPaused((p) => !p);
        } else if (settings.readingMode === 'paginated') {
          e.preventDefault();
          turnNextPage();
        }
      } else if (e.key.toLowerCase() === 'm') {
        setShowChrome((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [turnNextPage, turnPrevPage, autoScrollActive, settings.readingMode]);

  // Auto-scroll loop (Scroll mode via window scroll)
  useEffect(() => {
    if (!autoScrollActive || autoScrollPaused) return;
    if (settings.readingMode !== 'scroll') {
      onChangeSettings({ readingMode: 'scroll' });
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(50, now - lastTime) / 1000;
      lastTime = now;
      const doc = document.documentElement;
      const pxPerSec = 18 + settings.autoScrollSpeed * 14;
      window.scrollBy(0, pxPerSec * dt);
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
        if (chapterIndexRef.current < chapters.length - 1) {
          goToChapter(chapterIndexRef.current + 1, { ratio: 0 });
        } else {
          setAutoScrollActive(false);
          showToast('已自动滚动至全书末尾');
          return;
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [
    autoScrollActive,
    autoScrollPaused,
    settings.readingMode,
    settings.autoScrollSpeed,
    chapters.length,
    goToChapter,
    onChangeSettings,
    showToast,
  ]);

  /* ---------------- TTS Speech Synthesis Engine ---------------- */

  const stopTts = useCallback(() => {
    ttsSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsPlaying(false);
    setTtsPaused(false);
  }, []);

  const speakParagraphAt = useCallback(
    (paraIdx: number, chIdx: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const targetChapter = chapters[chIdx];
      if (!targetChapter) {
        stopTts();
        return;
      }
      const paras = targetChapter.paragraphs
        .map((p) =>
          convertChinese(
            applyReplacementRules(p, replacementRules, book.id),
            settings.conversion
          ).trim()
        )
        .filter(Boolean);

      if (paraIdx >= paras.length) {
        if (stopAfterChapter || chIdx >= chapters.length - 1) {
          stopTts();
          showToast('本章语音朗读已结束');
          return;
        }
        // Advance to next chapter seamlessly
        goToChapter(chIdx + 1, { ratio: 0, pageTarget: 'start' });
        setTimeout(() => speakParagraphAt(0, chIdx + 1), 220);
        return;
      }

      const session = ++ttsSessionRef.current;
      window.speechSynthesis.cancel();

      const textToSpeak =
        paraIdx === 0
          ? `${convertChinese(targetChapter.title, settings.conversion)}。${paras[paraIdx]}`
          : paras[paraIdx];

      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = settings.ttsRate;
      utterance.pitch = settings.ttsPitch;
      utterance.lang = 'zh-CN';

      const voices = window.speechSynthesis.getVoices();
      if (settings.ttsVoiceURI) {
        const chosen = voices.find((v) => v.voiceURI === settings.ttsVoiceURI);
        if (chosen) utterance.voice = chosen;
      } else {
        const zhVoice = voices.find((v) =>
          v.lang.toLowerCase().startsWith('zh')
        );
        if (zhVoice) utterance.voice = zhVoice;
      }

      setTtsParagraphIndex(paraIdx);
      setTtsPlaying(true);
      setTtsPaused(false);

      // Scroll spoken paragraph into view
      requestAnimationFrame(() => {
        const el = scrollContainerRef.current?.querySelector(
          `[data-para-index="${paraIdx}"]`
        );
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });

      utterance.onend = () => {
        if (ttsSessionRef.current !== session) return;
        speakParagraphAt(paraIdx + 1, chIdx);
      };
      utterance.onerror = (ev) => {
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        if (ttsSessionRef.current === session) {
          setTtsPlaying(false);
        }
      };

      window.speechSynthesis.speak(utterance);
    },
    [
      chapters,
      replacementRules,
      book.id,
      settings.conversion,
      settings.ttsRate,
      settings.ttsPitch,
      settings.ttsVoiceURI,
      stopAfterChapter,
      stopTts,
      goToChapter,
      showToast,
    ]
  );

  // Stop TTS on unmount
  useEffect(() => () => stopTts(), [stopTts]);

  // TTS Sleep timer countdown
  useEffect(() => {
    if (sleepRemainingSec === null || !ttsPlaying || ttsPaused) return;
    const t = setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          stopTts();
          showToast('定时时间到，已停止听书');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [sleepRemainingSec, ttsPlaying, ttsPaused, stopTts, showToast]);

  /* ---------------- Bookmarks & Text Selection ---------------- */

  const currentChapterBookmark = useMemo(
    () =>
      bookmarks.find(
        (b) =>
          b.chapterIndex === chapterIndex &&
          Math.abs(b.chapterProgress - chapterProgress) < 0.12
      ),
    [bookmarks, chapterIndex, chapterProgress]
  );

  const handleToggleBookmark = async () => {
    if (currentChapterBookmark) {
      await deleteBookmark(currentChapterBookmark.id);
      setBookmarks((prev) =>
        prev.filter((b) => b.id !== currentChapterBookmark.id)
      );
      showToast('已移除当前书签');
      return;
    }
    const excerptParaIdx = Math.min(
      processedParagraphs.length - 1,
      Math.floor(processedParagraphs.length * chapterProgress)
    );
    const bm: Bookmark = {
      id: generateId('bm'),
      bookId: book.id,
      chapterIndex,
      chapterTitle: processedTitle,
      chapterProgress,
      excerpt: (processedParagraphs[excerptParaIdx] || processedTitle).slice(
        0,
        90
      ),
      createdAt: Date.now(),
    };
    await saveBookmark(bm);
    setBookmarks((prev) => [bm, ...prev]);
    showToast('已添加书签');
  };

  const handleTextSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectionMenu(null);
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 2) {
      setSelectionMenu(null);
      return;
    }

    const anchorEl =
      sel.anchorNode instanceof HTMLElement
        ? sel.anchorNode
        : sel.anchorNode?.parentElement;
    const paraEl = anchorEl?.closest('[data-para-index]') as HTMLElement | null;
    if (!paraEl) {
      setSelectionMenu(null);
      return;
    }

    const paragraphIndex = Number(paraEl.dataset.paraIndex || '0');
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const x = Math.min(
      window.innerWidth - 170,
      Math.max(170, rect.left + rect.width / 2)
    );
    const y = Math.max(70, rect.top - 12);

    setSelectionMenu({ text, paragraphIndex, x, y });
  }, []);

  const createHighlight = async (
    text: string,
    paragraphIndex: number,
    color: HighlightColor,
    note?: string
  ) => {
    const hl: Highlight = {
      id: generateId('hl'),
      bookId: book.id,
      chapterIndex,
      chapterTitle: processedTitle,
      paragraphIndex,
      text,
      color,
      note: note?.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveHighlight(hl);
    setHighlights((prev) => [...prev, hl]);
    window.getSelection()?.removeAllRanges();
    setSelectionMenu(null);
    showToast(note ? '已保存划线与想法' : '已添加划线高亮');
  };

  /* ---------------- Paragraph Content Renderer ---------------- */

  const renderParagraphContent = (para: string, pIdx: number) => {
    const paraHighlights = chapterHighlights.filter(
      (h) => h.paragraphIndex === pIdx
    );

    // Combine highlights and optional active search keyword cleanly
    type Segment = {
      text: string;
      highlight?: Highlight;
      isSearch?: boolean;
    };
    let segments: Segment[] = [{ text: para }];

    for (const hl of paraHighlights) {
      const next: Segment[] = [];
      for (const seg of segments) {
        if (seg.highlight || !hl.text) {
          next.push(seg);
          continue;
        }
        const pos = seg.text.indexOf(hl.text);
        if (pos === -1) {
          next.push(seg);
        } else {
          if (pos > 0) next.push({ text: seg.text.slice(0, pos) });
          next.push({
            text: seg.text.slice(pos, pos + hl.text.length),
            highlight: hl,
          });
          if (pos + hl.text.length < seg.text.length) {
            next.push({ text: seg.text.slice(pos + hl.text.length) });
          }
        }
      }
      segments = next;
    }

    if (activeSearchKeyword.trim()) {
      const kw = activeSearchKeyword.trim();
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(${escaped})`, 'gi');
      const next: Segment[] = [];
      for (const seg of segments) {
        if (seg.highlight) {
          next.push(seg);
          continue;
        }
        const parts = seg.text.split(re);
        for (const pt of parts) {
          if (!pt) continue;
          next.push({
            text: pt,
            isSearch: pt.toLowerCase() === kw.toLowerCase(),
          });
        }
      }
      segments = next;
    }

    return segments.map((seg, i) => {
      if (seg.highlight) {
        const hs = HIGHLIGHT_STYLES[seg.highlight.color];
        return (
          <mark
            key={i}
            onClick={(e) => {
              e.stopPropagation();
              setDrawerTab('notes');
              setDrawerOpen(true);
            }}
            title={seg.highlight.note ? `想法：${seg.highlight.note}` : '点击查看划线笔记'}
            className="cursor-pointer rounded-xs px-0.5 transition hover:opacity-80"
            style={{
              background: theme.isDark ? hs.bgDark : hs.bgLight,
              color: 'inherit',
              borderBottom: `2px solid ${hs.border}`,
            }}
          >
            {seg.text}
            {seg.highlight.note && (
              <span
                className="ml-0.5 inline-block align-super text-[10px]"
                style={{ color: hs.border }}
              >
                💬
              </span>
            )}
          </mark>
        );
      }
      if (seg.isSearch) {
        return (
          <mark
            key={i}
            className="rounded px-0.5 font-semibold"
            style={{
              background: theme.accent,
              color: '#fff',
            }}
          >
            {seg.text}
          </mark>
        );
      }
      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
    });
  };

  /* ---------------- Memoized Paginated Paragraphs (Zero Re-render on Page Turn) ---------------- */

  const paginatedParagraphNodes = useMemo(
    () =>
      processedParagraphs.map((para, pIdx) => {
        const isTtsCurrent = ttsPlaying && ttsParagraphIndex === pIdx;
        return (
          <p
            key={pIdx}
            data-para-index={pIdx}
            className="rounded-md"
            style={{
              marginBottom: `${settings.paragraphSpacing}px`,
              textIndent: settings.indentParagraph ? '2em' : '0',
              background: isTtsCurrent ? theme.accentSoft : 'transparent',
            }}
          >
            {renderParagraphContent(para, pIdx)}
          </p>
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      processedParagraphs,
      chapterHighlights,
      activeSearchKeyword,
      settings.paragraphSpacing,
      settings.indentParagraph,
      ttsPlaying,
      ttsParagraphIndex,
      theme.isDark,
      theme.accent,
      theme.accentSoft,
    ]
  );

  /* ---------------- Native 120Hz Scroll-Snap Sync & Passive Cross-Chapter Gestures ---------------- */

  const syncPageFromScroll = useCallback(
    (vp: HTMLDivElement) => {
      if (isProgrammaticScrollRef.current) return;
      const step = pageStepRef.current || paginatedMetrics.step;
      if (step <= 0) return;

      const maxPages = totalPagesRef.current;
      const nearest = Math.min(
        Math.max(0, maxPages - 1),
        Math.max(0, Math.round(vp.scrollLeft / step))
      );

      if (
        showChromeRef.current &&
        Math.abs(vp.scrollLeft - pageIndexRef.current * step) > 8
      ) {
        setShowChrome(false);
      }

      if (nearest !== pageIndexRef.current) {
        pageIndexRef.current = nearest;
        const ratio = maxPages <= 1 ? 1 : nearest / (maxPages - 1);
        hasRestoredInitialRef.current = true;
        writeProgressSync(chapterIndexRef.current, ratio, nearest, maxPages);
        setPageIndex(nearest);
        setChapterProgress(ratio);
      }
    },
    [paginatedMetrics.step, writeProgressSync]
  );

  const handlePaginatedScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      syncPageFromScroll(e.currentTarget);
    },
    [syncPageFromScroll]
  );

  // Use native scrollsnapchange (where supported) & passive boundary listeners for 120Hz ProMotion
  useEffect(() => {
    if (settings.readingMode !== 'paginated') return;
    const el = paginatedViewportRef.current;
    if (!el) return;

    const onSnapChange = () => syncPageFromScroll(el);
    if ('onscrollsnapchange' in HTMLElement.prototype) {
      el.addEventListener('scrollsnapchange', onSnapChange);
    }

    const updatePullHint = (
      next: { dir: 'prev' | 'next'; ready: boolean; label: string } | null
    ) => {
      const nextKey = next ? `${next.dir}:${next.ready ? 1 : 0}` : '';
      if (pullHintKeyRef.current === nextKey) return;
      pullHintKeyRef.current = nextKey;
      setChapterPullHint(next);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (chapterStageRef.current) {
        chapterStageRef.current.style.transition = 'none';
        chapterStageRef.current.style.transform = 'translate3d(0px, 0, 0)';
        chapterStageRef.current.style.opacity = '1';
      }
      boundaryTouchRef.current = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        startTime: performance.now(),
        startPage: pageIndexRef.current,
        moved: false,
        rubberBanded: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const bt = boundaryTouchRef.current;
      if (!bt.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - bt.startX;
      const dy = t.clientY - bt.startY;
      bt.lastX = t.clientX;

      if (Math.abs(dx) > 8) {
        bt.moved = true;
      }

      if (Math.abs(dx) <= 14 || Math.abs(dx) <= Math.abs(dy) * 1.15) {
        return;
      }

      const step = pageStepRef.current || paginatedMetrics.step || 360;
      const threshold = Math.min(92, step * 0.22);
      const chIdx = chapterIndexRef.current;
      const maxPages = totalPagesRef.current;

      if (bt.startPage >= maxPages - 1 && dx < -14 && chIdx < chapters.length - 1) {
        const ready = -dx >= threshold;
        updatePullHint({
          dir: 'next',
          ready,
          label: ready
            ? `松开进入下一章 · ${chapters[chIdx + 1]?.title || ''}`
            : '继续左滑进入下一章',
        });
        // On single-page chapters where UIScrollView has no horizontal overflow, provide gentle rubber-band
        if (maxPages <= 1 && chapterStageRef.current) {
          bt.rubberBanded = true;
          chapterStageRef.current.style.transition = 'none';
          chapterStageRef.current.style.transform = `translate3d(${Math.max(-88, dx * 0.36)}px, 0, 0)`;
        }
      } else if (bt.startPage <= 0 && dx > 14 && chIdx > 0) {
        const ready = dx >= threshold;
        updatePullHint({
          dir: 'prev',
          ready,
          label: ready
            ? `松开返回上一章 · ${chapters[chIdx - 1]?.title || ''}`
            : '继续右滑返回上一章',
        });
        if (maxPages <= 1 && chapterStageRef.current) {
          bt.rubberBanded = true;
          chapterStageRef.current.style.transition = 'none';
          chapterStageRef.current.style.transform = `translate3d(${Math.min(88, dx * 0.36)}px, 0, 0)`;
        }
      } else if (pullHintKeyRef.current !== '') {
        updatePullHint(null);
      }
    };

    const onTouchEnd = () => {
      const bt = boundaryTouchRef.current;
      if (!bt.active) return;
      bt.active = false;

      const dx = bt.lastX - bt.startX;
      const elapsed = Math.max(16, performance.now() - bt.startTime);
      const velocity = dx / elapsed; // px/ms
      const step = pageStepRef.current || paginatedMetrics.step || 360;
      const threshold = Math.min(92, step * 0.22);
      const chIdx = chapterIndexRef.current;
      const maxPages = totalPagesRef.current;

      if (bt.moved) {
        justDraggedAtRef.current = Date.now();
      } else {
        handleTextSelection();
      }

      updatePullHint(null);

      let switchedChapter = false;
      if (bt.startPage >= maxPages - 1 && dx < 0 && chIdx < chapters.length - 1) {
        if (-dx >= threshold || (velocity <= -0.38 && -dx >= 36)) {
          switchedChapter = true;
          goToChapter(chIdx + 1, { pageTarget: 'start', transitionDir: 'next' });
        }
      } else if (bt.startPage <= 0 && dx > 0 && chIdx > 0) {
        if (dx >= threshold || (velocity >= 0.38 && dx >= 36)) {
          switchedChapter = true;
          goToChapter(chIdx - 1, { pageTarget: 'end', transitionDir: 'prev' });
        }
      }

      if (!switchedChapter && bt.rubberBanded && chapterStageRef.current) {
        chapterStageRef.current.style.transition =
          'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
        chapterStageRef.current.style.transform = 'translate3d(0px, 0, 0)';
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      if ('onscrollsnapchange' in HTMLElement.prototype) {
        el.removeEventListener('scrollsnapchange', onSnapChange);
      }
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [
    settings.readingMode,
    chapterIndex,
    chapters,
    paginatedMetrics.step,
    syncPageFromScroll,
    goToChapter,
    handleTextSelection,
  ]);

  // Passive desktop trackpad overscroll at chapter boundaries (intra-chapter handled natively by scroll-snap)
  const handlePaginatedWheel = useCallback(
    (e: React.WheelEvent<HTMLElement>) => {
      if (settings.readingMode !== 'paginated') return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 3) return;
      const vp = paginatedViewportRef.current;
      if (!vp) return;

      const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
      const atStart = vp.scrollLeft <= 1 && e.deltaX < 0;
      const atEnd = vp.scrollLeft >= maxScroll - 1 && e.deltaX > 0;
      if (!atStart && !atEnd) return;

      const bw = boundaryWheelRef.current;
      if (bw.timer) clearTimeout(bw.timer);
      bw.accum += e.deltaX;
      bw.timer = setTimeout(() => {
        bw.accum = 0;
        bw.timer = null;
      }, 220);

      if (atEnd && bw.accum > 110 && chapterIndexRef.current < chapters.length - 1) {
        bw.accum = 0;
        goToChapter(chapterIndexRef.current + 1, {
          pageTarget: 'start',
          transitionDir: 'next',
        });
      } else if (atStart && bw.accum < -110 && chapterIndexRef.current > 0) {
        bw.accum = 0;
        goToChapter(chapterIndexRef.current - 1, {
          pageTarget: 'end',
          transitionDir: 'prev',
        });
      }
    },
    [settings.readingMode, chapters.length, goToChapter]
  );

  /* ---------------- Tap Zone Interaction ---------------- */

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() - justDraggedAtRef.current < 260) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
    if (selectionMenu) {
      setSelectionMenu(null);
      return;
    }
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select, mark')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    if (settings.readingMode === 'paginated') {
      if (relX < 0.28) {
        turnPrevPage();
      } else if (relX > 0.72) {
        turnNextPage();
      } else {
        setShowChrome((v) => !v);
      }
    } else {
      setShowChrome((v) => !v);
    }
  };

  const activeFontStack =
    FONT_OPTIONS.find((f) => f.id === settings.fontFamily)?.stack ||
    FONT_OPTIONS[0].stack;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showToast('当前环境不支持全屏切换');
    }
  };

  const chapterBodyStyle: React.CSSProperties = {
    fontFamily: activeFontStack,
    fontSize: `${settings.fontSize}px`,
    fontWeight: settings.fontWeight,
    lineHeight: settings.lineHeight,
  };

  const isPaginated = settings.readingMode === 'paginated';

  return (
    <div
      className={`relative flex w-full flex-col transition-colors duration-300 select-text ${
        isPaginated ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      }`}
      style={{
        background: theme.bg,
        color: theme.text,
        height: isPaginated ? '100dvh' : undefined,
      }}
    >
      {/* Eye-care Brightness Dimmer Overlay */}
      {settings.brightness < 100 && (
        <div
          className="pointer-events-none fixed inset-0 z-50 bg-black transition-opacity"
          style={{ opacity: ((100 - settings.brightness) / 100) * 0.75 }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="animate-fade-up pointer-events-none fixed top-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-black/75 px-4 py-1.5 text-xs text-white shadow-lg backdrop-blur-sm">
          {toast}
        </div>
      )}

      {/* Top Toolbar (Auto-hide) */}
      <header
        className={`apple-glass fixed inset-x-0 top-0 z-30 border-b transition-transform duration-300 ${
          showChrome ? 'translate-y-0' : '-translate-y-full'
        }`}
        style={{
          background: theme.isDark
            ? 'rgba(18, 18, 22, 0.84)'
            : 'rgba(255, 255, 255, 0.86)',
          borderColor: theme.border,
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        <div className="mx-auto flex h-13 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              onClick={() => {
                flushCurrentProgressSync(0);
                onBack();
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{ background: theme.surfaceMuted }}
              title="返回书架"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold sm:text-sm">
                {book.title}
              </p>
              <p
                className="truncate text-[11px]"
                style={{ color: theme.textMuted }}
              >
                {processedTitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={() => {
                setSearchInitialQuery('');
                setSearchOpen(true);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-75"
              title="全书搜索 (Ctrl+F)"
            >
              <Search className="h-4.5 w-4.5" />
            </button>
            <button
              onClick={handleToggleBookmark}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-75"
              style={{
                color: currentChapterBookmark ? theme.accent : theme.text,
              }}
              title={currentChapterBookmark ? '移除书签' : '添加书签'}
            >
              {currentChapterBookmark ? (
                <BookmarkCheck className="h-4.5 w-4.5" />
              ) : (
                <BookmarkIcon className="h-4.5 w-4.5" />
              )}
            </button>
            <button
              onClick={onToggleDarkMode}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-75"
              title={theme.isDark ? '切换日间护眼' : '切换夜间模式'}
            >
              {theme.isDark ? (
                <Sun className="h-4.5 w-4.5" />
              ) : (
                <Moon className="h-4.5 w-4.5" />
              )}
            </button>
            <button
              onClick={toggleFullscreen}
              className="hidden h-9 w-9 items-center justify-center rounded-xl transition hover:opacity-75 sm:flex"
              title={isFullscreen ? '退出全屏' : '沉浸全屏'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4.5 w-4.5" />
              ) : (
                <Maximize2 className="h-4.5 w-4.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Reading Area */}
      {!isPaginated ? (
        <main
          ref={scrollContainerRef}
          onClick={handleSurfaceClick}
          onMouseUp={handleTextSelection}
          onTouchEnd={handleTextSelection}
          className="reader-content w-full flex-1 px-4 pt-18 pb-24 sm:px-10"
          style={{
            paddingTop: 'calc(4.5rem + env(safe-area-inset-top))',
            paddingBottom: 'calc(6rem + env(safe-area-inset-bottom))',
          }}
        >
          <article
            className="mx-auto w-full transition-all"
            style={{ maxWidth: `${settings.maxWidth}px` }}
          >
            {/* Chapter Title */}
            <header className="mb-8 border-b pb-5" style={{ borderColor: theme.border }}>
              <p
                className="mb-1.5 text-xs tracking-wider"
                style={{ color: theme.textMuted }}
              >
                {book.title} · 第 {chapterIndex + 1} / {chapters.length} 章
              </p>
              <h1
                className="text-xl leading-snug font-bold sm:text-2xl"
                style={{ fontFamily: activeFontStack }}
              >
                {processedTitle}
              </h1>
            </header>

            {/* Chapter Body */}
            <div
              style={{
                ...chapterBodyStyle,
                columnCount:
                  settings.columnMode === 'double' && window.innerWidth >= 960
                    ? 2
                    : 1,
                columnGap: '48px',
              }}
            >
              {processedParagraphs.map((para, pIdx) => {
                const isTtsCurrent = ttsPlaying && ttsParagraphIndex === pIdx;
                return (
                  <p
                    key={pIdx}
                    data-para-index={pIdx}
                    className="rounded-md px-1 py-0.5 transition-colors"
                    style={{
                      marginBottom: `${settings.paragraphSpacing}px`,
                      textIndent: settings.indentParagraph ? '2em' : '0',
                      background: isTtsCurrent ? theme.accentSoft : 'transparent',
                    }}
                  >
                    {renderParagraphContent(para, pIdx)}
                  </p>
                );
              })}
            </div>

            {/* Chapter Footer Navigation */}
            <nav
              className="mt-12 flex items-center justify-between gap-3 border-t pt-6 pb-8"
              style={{ borderColor: theme.border }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                disabled={chapterIndex === 0}
                onClick={() => goToChapter(chapterIndex - 1, { ratio: 0 })}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-3 text-xs font-medium transition hover:opacity-80 disabled:opacity-35"
                style={{
                  borderColor: theme.border,
                  background: theme.surface,
                }}
              >
                <ChevronLeft className="h-4 w-4" />
                上一章
              </button>

              <button
                onClick={() => {
                  setDrawerTab('toc');
                  setDrawerOpen(true);
                }}
                className="rounded-xl border px-4 py-3 text-xs font-medium transition hover:opacity-80"
                style={{
                  borderColor: theme.border,
                  background: theme.surface,
                }}
              >
                目录
              </button>

              <button
                disabled={chapterIndex >= chapters.length - 1}
                onClick={() => goToChapter(chapterIndex + 1, { ratio: 0 })}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-35"
                style={{ background: theme.accent }}
              >
                下一章
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          </article>
        </main>
      ) : (
        /* Paginated Horizontal Mode (左右分页 · 满屏跟手翻页) */
        <main
          onClick={handleSurfaceClick}
          onMouseUp={handleTextSelection}
          onWheel={handlePaginatedWheel}
          className="reader-content relative flex flex-1 items-center justify-center overflow-hidden px-0"
          style={{
            overscrollBehaviorX: 'none',
            paddingTop: 'calc(14px + env(safe-area-inset-top))',
            paddingBottom: 'calc(34px + env(safe-area-inset-bottom))',
          }}
        >
          {/* Floating desktop side arrows (zero layout margin reserved) */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              turnPrevPage();
            }}
            className="absolute top-1/2 left-2 z-20 hidden h-12 w-9 -translate-y-1/2 items-center justify-center rounded-xl opacity-20 transition hover:opacity-85 lg:flex"
            style={{ color: theme.text }}
            title="上一页 (←)"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <div
            ref={chapterStageRef}
            className="relative h-full w-full"
            style={{
              maxWidth:
                settings.columnMode === 'double'
                  ? `${Math.min(1240, settings.maxWidth + 320)}px`
                  : `${settings.maxWidth}px`,
            }}
          >
            <div
              key={chapterIndex}
              ref={paginatedViewportRef}
              onScroll={handlePaginatedScroll}
              className="paginated-scroller no-scrollbar relative h-full w-full"
            >
              <div
                ref={paginatedTrackRef}
                className="relative h-full"
                style={{
                  width: `${
                    Math.max(1, totalPages) * (pageStep || paginatedMetrics.step)
                  }px`,
                  minWidth: '100%',
                }}
              >
                {/* Per-page native snap stops -> strict 1-page-at-a-time 120Hz paging */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex h-full"
                  style={{
                    width: `${
                      Math.max(1, totalPages) * (pageStep || paginatedMetrics.step)
                    }px`,
                  }}
                >
                  {Array.from({ length: Math.max(1, totalPages) }, (_, idx) => (
                    <div
                      key={idx}
                      className="h-full shrink-0"
                      style={{
                        width: `${pageStep || paginatedMetrics.step}px`,
                        scrollSnapAlign: 'start',
                        scrollSnapStop: 'always',
                      }}
                    />
                  ))}
                </div>

                {/* Multi-column Chapter Text overlaid cleanly across the exact snap grid */}
                <div
                  ref={paginatedContentRef}
                  className="absolute top-0 left-0 h-full"
                  style={{
                    ...chapterBodyStyle,
                    boxSizing: 'border-box',
                    width: `${paginatedMetrics.contentWidth}px`,
                    paddingLeft: `${paginatedMetrics.edgePad}px`,
                    paddingRight: `${paginatedMetrics.edgePad}px`,
                    columnCount: paginatedMetrics.isDouble ? 2 : 1,
                    columnWidth: `${paginatedMetrics.colWidth}px`,
                    columnGap: `${paginatedMetrics.colGap}px`,
                    columnFill: 'auto',
                    contain: 'style',
                  }}
                >
                  <h1
                    className="mb-5 text-xl leading-snug font-bold sm:text-2xl"
                    style={{ fontFamily: activeFontStack, breakAfter: 'avoid' }}
                  >
                    {processedTitle}
                  </h1>
                  {paginatedParagraphNodes}
                </div>
              </div>
            </div>

            {/* Chapter boundary pull hint pill (pinned to viewport) */}
            {chapterPullHint && (
              <div
                className={`pointer-events-none absolute top-1/2 z-20 max-w-[70%] -translate-y-1/2 truncate rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-lg backdrop-blur-md transition-opacity ${
                  chapterPullHint.dir === 'next' ? 'right-3' : 'left-3'
                }`}
                style={{
                  background: chapterPullHint.ready
                    ? theme.accent
                    : `${theme.surface}e8`,
                  borderColor: chapterPullHint.ready ? theme.accent : theme.border,
                  color: chapterPullHint.ready ? '#fff' : theme.text,
                }}
              >
                {chapterPullHint.label}
              </div>
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              turnNextPage();
            }}
            className="absolute top-1/2 right-2 z-20 hidden h-12 w-9 -translate-y-1/2 items-center justify-center rounded-xl opacity-20 transition hover:opacity-85 lg:flex"
            style={{ color: theme.text }}
            title="下一页 (→)"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </main>
      )}

      {/* Persistent Minimal Status Bar */}
      {settings.showStatusBar && (
        <footer
          className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-center justify-between px-4 text-[11px] sm:px-8"
          style={{
            color: theme.textMuted,
            background: settings.readingMode === 'scroll' ? `${theme.bg}e0` : 'transparent',
            minHeight: 'calc(2rem + env(safe-area-inset-bottom))',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <span className="max-w-[55%] truncate">{processedTitle}</span>
          <div className="flex items-center gap-3">
            {settings.readingMode === 'paginated' && (
              <span>
                第 {pageIndex + 1} / {totalPages} 页
              </span>
            )}
            <span>{overallProgress.toFixed(1)}%</span>
            <span>{clockTime}</span>
          </div>
        </footer>
      )}

      {/* Floating Auto-Scroll Mini Controller */}
      {autoScrollActive && (
        <div
          className="animate-fade-up fixed right-4 bottom-16 z-40 flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs shadow-xl backdrop-blur-md"
          style={{
            background: `${theme.surface}f2`,
            borderColor: theme.border,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => setAutoScrollPaused((p) => !p)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-white"
            style={{ background: theme.accent }}
            title="暂停/继续 (Space)"
          >
            {autoScrollPaused ? (
              <Play className="ml-0.5 h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
          </button>
          <span style={{ color: theme.textMuted }}>自动滚屏</span>
          <input
            type="range"
            min={1}
            max={10}
            value={settings.autoScrollSpeed}
            onChange={(e) =>
              onChangeSettings({ autoScrollSpeed: Number(e.target.value) })
            }
            className="w-20 accent-amber-700"
          />
          <span className="w-5 text-center font-semibold">
            {settings.autoScrollSpeed}
          </span>
          <button
            onClick={() => setAutoScrollActive(false)}
            className="rounded-full p-1 hover:opacity-75"
            style={{ color: theme.textMuted }}
            title="退出自动滚屏"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating Text Selection Toolbar (WeRead style) */}
      {selectionMenu && (
        <div
          className="animate-fade-up fixed z-50 -translate-x-1/2 -translate-y-full rounded-2xl border px-2.5 py-2 shadow-2xl backdrop-blur-md"
          style={{
            left: `${selectionMenu.x}px`,
            top: `${selectionMenu.y}px`,
            background: `${theme.surface}f5`,
            borderColor: theme.border,
            color: theme.text,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            {/* Highlight colors */}
            {(Object.keys(HIGHLIGHT_STYLES) as HighlightColor[]).map((color) => (
              <button
                key={color}
                title={`高亮（${HIGHLIGHT_STYLES[color].label}）`}
                onClick={() =>
                  void createHighlight(
                    selectionMenu.text,
                    selectionMenu.paragraphIndex,
                    color
                  )
                }
                className="h-6 w-6 rounded-full border-2 border-white/60 transition hover:scale-115"
                style={{ background: HIGHLIGHT_STYLES[color].dot }}
              />
            ))}

            <div className="mx-1 h-4 w-[1px]" style={{ background: theme.border }} />

            <button
              onClick={() => {
                setNoteDraft({
                  text: selectionMenu.text,
                  paragraphIndex: selectionMenu.paragraphIndex,
                  color: 'amber',
                  note: '',
                });
                setSelectionMenu(null);
              }}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:opacity-75"
            >
              <NotebookPen className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>想法</span>
            </button>

            <button
              onClick={() => {
                setQuoteCard({
                  quote: selectionMenu.text,
                  chapterTitle: processedTitle,
                });
                setSelectionMenu(null);
              }}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:opacity-75"
            >
              <Share2 className="h-3.5 w-3.5" style={{ color: theme.accent }} />
              <span>金句卡</span>
            </button>

            <button
              onClick={() => {
                void navigator.clipboard?.writeText(selectionMenu.text);
                showToast('已复制选中文字');
                setSelectionMenu(null);
              }}
              className="rounded-lg p-1.5 hover:opacity-75"
              title="复制"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => {
                setSearchInitialQuery(selectionMenu.text.slice(0, 24));
                setSearchOpen(true);
                setSelectionMenu(null);
              }}
              className="rounded-lg p-1.5 hover:opacity-75"
              title="全书搜索此词"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Write Note Modal */}
      {noteDraft && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setNoteDraft(null)}
        >
          <div
            className="animate-fade-up w-full max-w-md rounded-2xl border p-5 shadow-2xl"
            style={{
              background: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold">写想法与批注</h3>
            <blockquote
              className="mt-3 line-clamp-4 border-l-3 pl-3 text-xs leading-relaxed"
              style={{
                borderColor: HIGHLIGHT_STYLES[noteDraft.color].border,
                color: theme.textMuted,
              }}
            >
              {noteDraft.text}
            </blockquote>

            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs" style={{ color: theme.textMuted }}>
                划线颜色：
              </span>
              {(Object.keys(HIGHLIGHT_STYLES) as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setNoteDraft({ ...noteDraft, color: c })}
                  className="h-5 w-5 rounded-full transition"
                  style={{
                    background: HIGHLIGHT_STYLES[c].dot,
                    boxShadow:
                      noteDraft.color === c ? `0 0 0 2px ${theme.surface}, 0 0 0 4px ${HIGHLIGHT_STYLES[c].dot}` : 'none',
                  }}
                />
              ))}
            </div>

            <textarea
              autoFocus
              rows={3}
              value={noteDraft.note}
              onChange={(e) => setNoteDraft({ ...noteDraft, note: e.target.value })}
              placeholder="记录此刻的想法、感悟或伏笔线索..."
              className="mt-3 w-full rounded-xl border p-3 text-xs leading-relaxed outline-none"
              style={{
                background: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setNoteDraft(null)}
                className="rounded-xl border px-4 py-2 text-xs"
                style={{ borderColor: theme.border }}
              >
                取消
              </button>
              <button
                onClick={() => {
                  void createHighlight(
                    noteDraft.text,
                    noteDraft.paragraphIndex,
                    noteDraft.color,
                    noteDraft.note
                  );
                  setNoteDraft(null);
                }}
                className="rounded-xl px-4 py-2 text-xs font-medium text-white"
                style={{ background: theme.accent }}
              >
                保存想法
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Toolbar (Auto-hide) */}
      <nav
        className={`apple-glass fixed inset-x-0 bottom-0 z-30 border-t transition-transform duration-300 ${
          showChrome ? 'translate-y-0' : 'translate-y-full'
        }`}
        style={{
          background: theme.isDark
            ? 'rgba(18, 18, 22, 0.88)'
            : 'rgba(255, 255, 255, 0.9)',
          borderColor: theme.border,
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto max-w-3xl space-y-2.5 px-4 py-3">
          {/* Chapter progress scrubber */}
          <div className="flex items-center gap-3 text-xs">
            <button
              disabled={chapterIndex === 0}
              onClick={() => goToChapter(chapterIndex - 1, { ratio: 0 })}
              className="shrink-0 rounded-full px-2.5 py-1 hover:opacity-75 disabled:opacity-35"
            >
              上一章
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0, chapters.length - 1)}
              value={chapterIndex}
              onChange={(e) =>
                goToChapter(Number(e.target.value), { ratio: 0, pageTarget: 'start' })
              }
              className="flex-1 accent-neutral-800 dark:accent-neutral-200"
            />
            <button
              disabled={chapterIndex >= chapters.length - 1}
              onClick={() => goToChapter(chapterIndex + 1, { ratio: 0 })}
              className="shrink-0 rounded-full px-2.5 py-1 hover:opacity-75 disabled:opacity-35"
            >
              下一章
            </button>
          </div>

          {/* 5 Primary Actions */}
          <div className="grid grid-cols-5 gap-1 text-[11px]">
            <button
              onClick={() => {
                setDrawerTab('toc');
                setDrawerOpen(true);
              }}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:opacity-75"
            >
              <List className="h-4.5 w-4.5" />
              <span>目录</span>
            </button>

            <button
              onClick={() => {
                setTtsOpen((v) => !v);
                setShowChrome(false);
              }}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:opacity-75"
              style={{ color: ttsPlaying ? theme.accent : theme.text }}
            >
              <Headphones className="h-4.5 w-4.5" />
              <span>听书</span>
            </button>

            <button
              onClick={() => {
                setAutoScrollActive((v) => !v);
                setAutoScrollPaused(false);
                setShowChrome(false);
                if (settings.readingMode !== 'scroll') {
                  onChangeSettings({ readingMode: 'scroll' });
                }
              }}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:opacity-75"
              style={{ color: autoScrollActive ? theme.accent : theme.text }}
            >
              <PlayCircle className="h-4.5 w-4.5" />
              <span>自动滚屏</span>
            </button>

            <button
              onClick={() => {
                setDrawerTab('notes');
                setDrawerOpen(true);
              }}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:opacity-75"
            >
              <NotebookPen className="h-4.5 w-4.5" />
              <span>笔记 ({highlights.length})</span>
            </button>

            <button
              onClick={() => {
                setSettingsOpen(true);
                setShowChrome(false);
              }}
              className="flex flex-col items-center gap-1 rounded-xl py-1.5 transition hover:opacity-75"
            >
              <Settings2 className="h-4.5 w-4.5" />
              <span>排版</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Sub-panels & Drawers */}
      <ReaderDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        book={book}
        chapters={chapters}
        currentChapterIndex={chapterIndex}
        bookmarks={bookmarks}
        highlights={highlights}
        theme={theme}
        onSelectChapter={(idx, paraIdx) =>
          goToChapter(idx, { paragraphIndex: paraIdx, ratio: 0, pageTarget: 'start' })
        }
        onJumpBookmark={(bm) =>
          goToChapter(bm.chapterIndex, { ratio: bm.chapterProgress })
        }
        onDeleteBookmark={async (id) => {
          await deleteBookmark(id);
          setBookmarks((prev) => prev.filter((b) => b.id !== id));
        }}
        onDeleteHighlight={async (id) => {
          await deleteHighlight(id);
          setHighlights((prev) => prev.filter((h) => h.id !== id));
        }}
        onUpdateHighlightNote={async (hl, note) => {
          const updated: Highlight = {
            ...hl,
            note: note || undefined,
            updatedAt: Date.now(),
          };
          await saveHighlight(updated);
          setHighlights((prev) =>
            prev.map((item) => (item.id === hl.id ? updated : item))
          );
        }}
        onShareQuote={(quote, chTitle, note) =>
          setQuoteCard({ quote, chapterTitle: chTitle, note })
        }
      />

      <ReaderSettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        theme={theme}
        onChange={onChangeSettings}
      />

      <SearchDrawer
        open={searchOpen}
        initialQuery={searchInitialQuery}
        onClose={() => setSearchOpen(false)}
        chapters={chapters}
        theme={theme}
        onJumpToMatch={(chIdx, pIdx, kw) => {
          setActiveSearchKeyword(kw);
          goToChapter(chIdx, { paragraphIndex: pIdx });
          showToast(`已定位至：${chapters[chIdx]?.title}`);
        }}
      />

      <TtsBar
        open={ttsOpen}
        isPlaying={ttsPlaying}
        isPaused={ttsPaused}
        currentParagraphIndex={ttsParagraphIndex}
        totalParagraphs={processedParagraphs.length}
        sleepRemainingSec={sleepRemainingSec}
        stopAfterChapter={stopAfterChapter}
        settings={settings}
        theme={theme}
        onPlayPause={() => {
          if (!ttsPlaying) {
            speakParagraphAt(ttsParagraphIndex, chapterIndex);
          } else if (ttsPaused) {
            window.speechSynthesis.resume();
            setTtsPaused(false);
          } else {
            window.speechSynthesis.pause();
            setTtsPaused(true);
          }
        }}
        onStop={stopTts}
        onPrevParagraph={() => {
          const prev = Math.max(0, ttsParagraphIndex - 1);
          speakParagraphAt(prev, chapterIndex);
        }}
        onNextParagraph={() => {
          const next = Math.min(
            processedParagraphs.length - 1,
            ttsParagraphIndex + 1
          );
          speakParagraphAt(next, chapterIndex);
        }}
        onChangeSettings={(patch) => {
          onChangeSettings(patch);
          if (ttsPlaying && !ttsPaused) {
            setTimeout(() => speakParagraphAt(ttsParagraphIndex, chapterIndex), 60);
          }
        }}
        onSetSleepTimer={(val) => {
          if (val === null) {
            setSleepRemainingSec(null);
            setStopAfterChapter(false);
          } else if (val === 'chapter') {
            setSleepRemainingSec(null);
            setStopAfterChapter(true);
          } else {
            setStopAfterChapter(false);
            setSleepRemainingSec(val * 60);
          }
        }}
        onClose={() => {
          stopTts();
          setTtsOpen(false);
        }}
      />

      <QuoteCardModal
        open={Boolean(quoteCard)}
        quote={quoteCard?.quote || ''}
        initialNote={quoteCard?.note || ''}
        bookTitle={book.title}
        author={book.author}
        chapterTitle={quoteCard?.chapterTitle || processedTitle}
        theme={theme}
        onClose={() => setQuoteCard(null)}
      />
    </div>
  );
};
