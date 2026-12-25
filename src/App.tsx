import React, { useCallback, useEffect, useState } from 'react';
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
import {
  clearLocalSession,
  loadLocalSession,
  type LocalAuthSession,
} from './utils/localAuth';
import { createSampleBooks } from './utils/sampleBooks';
import { AuthGate } from './components/AuthGate';
import { BookshelfView } from './components/BookshelfView';
import { ReaderView } from './components/reader/ReaderView';

export function App() {
  const [authSession, setAuthSession] = useState<LocalAuthSession | null>(() =>
    loadLocalSession()
  );
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>(() => loadCategories());
  const [settings, setSettings] = useState<ReadingSettings>(() => loadSettings());
  const [rules, setRules] = useState<ReplacementRule[]>([]);
  const [loading, setLoading] = useState(true);

  // Active reader book
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [activeChapters, setActiveChapters] = useState<Chapter[]>([]);
  const [openingBook, setOpeningBook] = useState(false);

  const theme = READER_THEMES[settings.theme] || READER_THEMES.parchment;

  // Keep theme-color meta tag & document background in sync for iOS Safari chrome & bounce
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
    if (!authSession) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    refreshLibrary().then(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [authSession, refreshLibrary]);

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
      const nextTheme = curTheme.isDark ? 'parchment' : 'oled';
      const next = { ...prev, theme: nextTheme as ReadingSettings['theme'] };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleLogout = useCallback(() => {
    clearLocalSession();
    setAuthSession(null);
    setActiveBookId(null);
    setActiveChapters([]);
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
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

  const handleOpenBook = useCallback(async (book: Book) => {
    setOpeningBook(true);
    const content = await getBookContent(book.id);
    if (content && content.chapters.length > 0) {
      setActiveChapters(content.chapters);
      setActiveBookId(book.id);
      window.location.hash = `#read/${encodeURIComponent(book.id)}`;
    }
    setOpeningBook(false);
  }, []);

  const handleBackToShelf = useCallback(() => {
    setActiveBookId(null);
    setActiveChapters([]);
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  // Support browser back button from reader -> bookshelf
  useEffect(() => {
    const onHashChange = () => {
      if (!window.location.hash.startsWith('#read/')) {
        setActiveBookId(null);
        setActiveChapters([]);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Private Local Login Gate
  if (!authSession) {
    return (
      <AuthGate
        theme={theme}
        onAuthenticated={(session) => setAuthSession(session)}
        onToggleDarkMode={handleToggleDarkMode}
      />
    );
  }

  if (loading || openingBook) {
    return (
      <div
        className="flex h-screen w-screen flex-col items-center justify-center gap-3"
        style={{ background: theme.bg, color: theme.text }}
      >
        <div
          className="h-9 w-9 animate-spin rounded-full border-3 border-t-transparent"
          style={{ borderColor: `${theme.accent}40`, borderTopColor: theme.accent }}
        />
        <p className="text-xs" style={{ color: theme.textMuted }}>
          {openingBook ? '正在载入书卷...' : '墨韵书房初始化中...'}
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
      authSession={authSession}
      onLogout={handleLogout}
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
