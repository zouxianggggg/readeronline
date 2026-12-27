import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Book,
  BookContentRecord,
  Chapter,
  ReadingSettings,
  ReplacementRule,
} from './types';
import { READER_THEMES } from './constants/themes';
import {
  deleteBook,
  getAllBooks,
  getAllReplacementRules,
  getBookContent,
  loadCategories,
  loadSettings,
  saveBookWithContent,
  saveCategories,
  saveSettings,
  updateBookMeta,
} from './utils/storage';
import { createSampleBooks } from './utils/sampleBooks';
import { BookshelfView } from './components/BookshelfView';
import { ReaderView } from './components/reader/ReaderView';

export function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>(() => loadCategories());
  const [settings, setSettings] = useState<ReadingSettings>(() => loadSettings());
  const [rules, setRules] = useState<ReplacementRule[]>([]);
  const [loading, setLoading] = useState(true);

  // Active reader book
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeChapters, setActiveChapters] = useState<Chapter[]>([]);
  const [openingBook, setOpeningBook] = useState(false);

  const theme = READER_THEMES[settings.theme] || READER_THEMES.paper;

  // Sync Safari/browser chrome theme-color & document background seamlessly
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.bg);
    document.documentElement.style.backgroundColor = theme.bg;
    document.body.style.backgroundColor = theme.bg;
    document.documentElement.style.colorScheme = theme.isDark ? 'dark' : 'light';
  }, [theme.bg, theme.isDark]);

  const refreshLibrary = useCallback(async () => {
    const [allBooks, allRules] = await Promise.all([
      getAllBooks(),
      getAllReplacementRules(),
    ]);
    setBooks(allBooks);
    setRules(allRules);
    setCategories(loadCategories());
    setSettings(loadSettings());
  }, []);

  useEffect(() => {
    let active = true;
    void refreshLibrary().then(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshLibrary]);

  const handleChangeSettings = useCallback((patch: Partial<ReadingSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleToggleDarkMode = useCallback(() => {
    setSettings((prev) => {
      const curTheme = READER_THEMES[prev.theme];
      const nextTheme = curTheme.isDark ? 'paper' : 'oled';
      const next = { ...prev, theme: nextTheme as ReadingSettings['theme'] };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleImportBooks = useCallback(
    async (items: { book: Book; content: BookContentRecord }[]) => {
      for (const item of items) {
        await saveBookWithContent(item.book, item.content);
      }
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const handleUpdateBook = useCallback(async (updated: Book) => {
    await updateBookMeta(updated);
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  const handleDeleteBook = useCallback(async (bookId: string) => {
    await deleteBook(bookId);
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    setActiveBookId((cur) => (cur === bookId ? null : cur));
  }, []);

  const handleAddCategory = useCallback((name: string) => {
    setCategories((prev) => {
      if (prev.includes(name)) return prev;
      const next = [...prev, name];
      saveCategories(next);
      return next;
    });
  }, []);

  const handleLoadSamples = useCallback(async () => {
    const samples = createSampleBooks();
    for (const s of samples) {
      await saveBookWithContent(s.book, s.content);
    }
    await refreshLibrary();
  }, [refreshLibrary]);

  const openBookById = useCallback(async (bookId: string, updateHash = true) => {
    setOpeningBook(true);
    const content = await getBookContent(bookId);
    if (content && content.chapters.length > 0) {
      setActiveChapters(content.chapters);
      setActiveBookId(bookId);
      if (updateHash) {
        const targetHash = `#read/${encodeURIComponent(bookId)}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
    }
    setOpeningBook(false);
  }, []);

  const handleOpenBook = useCallback(
    async (book: Book) => {
      await openBookById(book.id, true);
    },
    [openBookById]
  );

  const handleBackToShelf = useCallback(() => {
    setActiveBookId(null);
    setActiveChapters([]);
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    void refreshLibrary();
  }, [refreshLibrary]);

  // Restore book directly when reloading or reopening a #read/<bookId> URL
  const hasRestoredHashRef = useRef(false);
  useEffect(() => {
    if (loading || hasRestoredHashRef.current) return;
    hasRestoredHashRef.current = true;
    const match = window.location.hash.match(/^#read\/(.+)$/);
    if (match) {
      const targetId = decodeURIComponent(match[1]);
      if (books.some((b) => b.id === targetId)) {
        void openBookById(targetId, false);
      }
    }
  }, [loading, books, openBookById]);

  // Support browser back/forward buttons between reader and bookshelf
  useEffect(() => {
    const onHashChange = () => {
      const match = window.location.hash.match(/^#read\/(.+)$/);
      if (!match) {
        setActiveBookId(null);
        setActiveChapters([]);
        void refreshLibrary();
      } else {
        const targetId = decodeURIComponent(match[1]);
        void openBookById(targetId, false);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [refreshLibrary, openBookById]);

  if (loading || openingBook) {
    return (
      <div
        className="flex h-dvh w-full flex-col items-center justify-center gap-3.5"
        style={{ background: theme.bg, color: theme.text }}
      >
        <div
          className="h-7 w-7 animate-spin rounded-full border-2 border-t-transparent"
          style={{ borderColor: `${theme.text}28`, borderTopColor: theme.text }}
        />
        <p className="text-xs tracking-wide" style={{ color: theme.textMuted }}>
          {openingBook ? '正在展开书卷…' : '正在进入墨韵书房…'}
        </p>
      </div>
    );
  }

  const activeBook = activeBookId
    ? books.find((b) => b.id === activeBookId) || null
    : null;

  if (activeBook && activeChapters.length > 0) {
    return (
      <ReaderView
        book={activeBook}
        chapters={activeChapters}
        settings={settings}
        theme={theme}
        replacementRules={rules}
        onBack={handleBackToShelf}
        onUpdateBook={handleUpdateBook}
        onChangeSettings={handleChangeSettings}
        onToggleDarkMode={handleToggleDarkMode}
      />
    );
  }

  return (
    <BookshelfView
      books={books}
      categories={categories}
      theme={theme}
      onOpenBook={handleOpenBook}
      onImportBooks={handleImportBooks}
      onUpdateBook={handleUpdateBook}
      onDeleteBook={handleDeleteBook}
      onAddCategory={handleAddCategory}
      onToggleDarkMode={handleToggleDarkMode}
      onLoadSamples={handleLoadSamples}
      onRefreshAll={refreshLibrary}
    />
  );
}

export default App;
