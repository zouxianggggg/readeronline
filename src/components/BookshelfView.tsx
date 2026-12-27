import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckSquare,
  FolderPlus,
  LayoutGrid,
  List,
  Moon,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Book, BookContentRecord, ReaderThemeConfig } from '../types';
import { BookCover } from './BookCover';
import { ImportModal } from './ImportModal';
import { BookEditModal } from './BookEditModal';
import { StatsModal } from './StatsModal';
import { parseUploadedFile } from '../utils/parsers';

interface BookshelfViewProps {
  books: Book[];
  categories: string[];
  theme: ReaderThemeConfig;
  onOpenBook: (book: Book) => void;
  onImportBooks: (items: { book: Book; content: BookContentRecord }[]) => Promise<void>;
  onUpdateBook: (book: Book) => Promise<void>;
  onDeleteBook: (bookId: string) => Promise<void>;
  onAddCategory: (name: string) => void;
  onToggleDarkMode: () => void;
  onLoadSamples: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

type SortKey = 'lastRead' | 'addedAt' | 'progress' | 'title';
type StatusFilter = 'all' | 'reading' | 'finished';

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days} 天前`;
  return new Date(ts).toLocaleDateString('zh-CN');
}

export const BookshelfView: React.FC<BookshelfViewProps> = ({
  books,
  categories,
  theme,
  onOpenBook,
  onImportBooks,
  onUpdateBook,
  onDeleteBook,
  onAddCategory,
  onToggleDarkMode,
  onLoadSamples,
  onRefreshAll,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('全部');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('lastRead');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [importOpen, setImportOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [manageMode, setManageMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [globalDragging, setGlobalDragging] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [loadingSamples, setLoadingSamples] = useState(false);

  const recentBook = useMemo(() => {
    if (books.length === 0) return null;
    return [...books].sort((a, b) => b.lastReadAt - a.lastReadAt)[0];
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books
      .filter((b) => {
        if (selectedCategory !== '全部' && b.category !== selectedCategory)
          return false;
        if (statusFilter === 'reading' && b.finished) return false;
        if (statusFilter === 'finished' && !b.finished) return false;
        if (
          q &&
          !b.title.toLowerCase().includes(q) &&
          !b.author.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === 'lastRead') return b.lastReadAt - a.lastReadAt;
        if (sortBy === 'addedAt') return b.addedAt - a.addedAt;
        if (sortBy === 'progress') return b.overallProgress - a.overallProgress;
        return a.title.localeCompare(b.title, 'zh-CN');
      });
  }, [books, selectedCategory, statusFilter, searchQuery, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`确定删除选中的 ${selectedIds.size} 本书籍吗？`)) return;
    for (const id of selectedIds) {
      await onDeleteBook(id);
    }
    setSelectedIds(new Set());
    setManageMode(false);
  };

  const handleBatchMove = async (targetCat: string) => {
    if (selectedIds.size === 0 || !targetCat) return;
    for (const id of selectedIds) {
      const b = books.find((item) => item.id === id);
      if (b) {
        await onUpdateBook({ ...b, category: targetCat });
      }
    }
    setSelectedIds(new Set());
    setManageMode(false);
  };

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setGlobalDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      /\.(txt|epub|md|markdown|html|htm)$/i.test(f.name)
    );
    if (files.length === 0) return;
    const parsed: { book: Book; content: BookContentRecord }[] = [];
    for (const f of files) {
      try {
        const res = await parseUploadedFile(f, {
          category: selectedCategory !== '全部' ? selectedCategory : categories[0],
        });
        parsed.push(res);
      } catch {
        // Skip invalid files quietly
      }
    }
    if (parsed.length > 0) {
      await onImportBooks(parsed);
    }
  };

  const primaryBtnStyle = {
    background: theme.isDark ? '#F5F5F7' : '#1D1D1F',
    color: theme.isDark ? '#1D1D1F' : '#FFFFFF',
  };

  return (
    <div
      className="min-h-dvh transition-colors duration-300"
      style={{ background: theme.bg, color: theme.text }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setGlobalDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragging(false);
      }}
      onDrop={handleGlobalDrop}
    >
      {/* Global Drag Overlay */}
      {globalDragging && (
        <div
          className="apple-glass fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/35"
          onDragLeave={() => setGlobalDragging(false)}
          onDrop={handleGlobalDrop}
        >
          <div
            className="animate-fade-up flex flex-col items-center rounded-3xl px-12 py-10 text-center shadow-2xl"
            style={{
              background: theme.surface,
              color: theme.text,
              border: `1px solid ${theme.border}`,
            }}
          >
            <Upload className="mb-3 h-9 w-9" style={{ color: theme.text }} />
            <p className="text-base font-semibold">松开即可导入本地书籍</p>
            <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>
              支持 TXT · EPUB · Markdown · HTML
            </p>
          </div>
        </div>
      )}

      {/* Apple-style Minimal Frosted Navigation Bar */}
      <header
        className="apple-glass sticky top-0 z-30 border-b"
        style={{
          background: theme.isDark
            ? 'rgba(11, 11, 13, 0.78)'
            : 'rgba(247, 246, 242, 0.82)',
          borderColor: theme.border,
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          {/* Refined Brand Wordmark */}
          <div className="flex items-baseline gap-2.5">
            <h1
              className="text-xl font-semibold tracking-tight"
              style={{
                fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
                letterSpacing: '-0.02em',
              }}
            >
              墨韵
            </h1>
            <span
              className="hidden text-xs tracking-wide sm:inline"
              style={{ color: theme.textMuted }}
            >
              私人书房
            </span>
          </div>

          {/* Soft Borderless Search Pill */}
          <div className="relative hidden max-w-xs flex-1 md:block">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: theme.textMuted }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名或作者"
              className="w-full rounded-full py-2 pr-4 pl-9 text-xs outline-none transition"
              style={{
                background: theme.isDark
                  ? 'rgba(255,255,255,0.07)'
                  : 'rgba(29,29,31,0.055)',
                color: theme.text,
              }}
            />
          </div>

          {/* Clean Icon Actions + Primary Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={onToggleDarkMode}
              title={theme.isDark ? '切换日间模式' : '切换夜间模式'}
              className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: theme.textMuted }}
            >
              {theme.isDark ? (
                <Sun className="h-[18px] w-[18px]" />
              ) : (
                <Moon className="h-[18px] w-[18px]" />
              )}
            </button>

            <button
              onClick={() => setStatsOpen(true)}
              title="阅读洞察与设置"
              className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: theme.textMuted }}
            >
              <BarChart3 className="h-[18px] w-[18px]" />
            </button>

            <button
              onClick={() => setImportOpen(true)}
              className="ml-1 flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition hover:opacity-90 active:scale-[0.97]"
              style={primaryBtnStyle}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>导入</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Pill */}
        <div className="px-5 pb-3 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: theme.textMuted }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名或作者"
              className="w-full rounded-full py-2 pr-4 pl-9 text-sm outline-none"
              style={{
                background: theme.isDark
                  ? 'rgba(255,255,255,0.07)'
                  : 'rgba(29,29,31,0.055)',
                color: theme.text,
              }}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-5 pt-8 pb-20 sm:px-8 sm:pt-10">
        {/* Reading Now — Apple Books Editorial Hero */}
        {recentBook && !searchQuery && (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2
                className="text-xs font-medium tracking-[0.14em] uppercase"
                style={{ color: theme.textMuted }}
              >
                正在阅读
              </h2>
              <span
                className="tabular-nums text-xs"
                style={{ color: theme.textMuted }}
              >
                {formatRelativeTime(recentBook.lastReadAt)}
              </span>
            </div>

            <div
              className={`relative overflow-hidden rounded-[28px] p-6 sm:p-8 ${
                theme.isDark ? 'editorial-card-dark' : 'editorial-card'
              }`}
              style={{
                background: theme.surface,
                border: `0.5px solid ${theme.border}`,
              }}
            >
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-9">
                <div
                  className="mx-auto w-28 shrink-0 cursor-pointer sm:mx-0 sm:w-32"
                  onClick={() => onOpenBook(recentBook)}
                >
                  <BookCover book={recentBook} size="md" />
                </div>

                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className="text-xs" style={{ color: theme.textMuted }}>
                    {recentBook.author} · {recentBook.category}
                  </p>
                  <h3
                    onClick={() => onOpenBook(recentBook)}
                    className="mt-1.5 cursor-pointer text-2xl font-semibold tracking-tight transition hover:opacity-75 sm:text-[28px]"
                    style={{
                      fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
                      letterSpacing: '-0.02em',
                    }}
                  >
                    {recentBook.title}
                  </h3>
                  <p
                    className="mt-2.5 line-clamp-2 max-w-2xl text-xs leading-relaxed sm:text-[13px]"
                    style={{ color: theme.textMuted }}
                  >
                    {recentBook.description}
                  </p>

                  {/* Hairline progress + sleek CTA */}
                  <div className="mt-6 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                    <div className="w-full max-w-xs space-y-1.5">
                      <div
                        className="tabular-nums flex justify-between text-[11px]"
                        style={{ color: theme.textMuted }}
                      >
                        <span>
                          第 {recentBook.currentChapterIndex + 1} /{' '}
                          {recentBook.totalChapters} 章
                        </span>
                        <span className="font-medium" style={{ color: theme.text }}>
                          {recentBook.overallProgress.toFixed(1)}%
                        </span>
                      </div>
                      <div
                        className="h-[3px] overflow-hidden rounded-full"
                        style={{ background: theme.surfaceMuted }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(2, recentBook.overallProgress)}%`,
                            background: theme.accent,
                          }}
                        />
                      </div>
                    </div>

                    <button
                      onClick={() => onOpenBook(recentBook)}
                      className="w-full shrink-0 rounded-full px-7 py-2.5 text-xs font-medium transition hover:opacity-90 active:scale-[0.98] sm:ml-auto sm:w-auto"
                      style={primaryBtnStyle}
                    >
                      {recentBook.overallProgress > 0 ? '继续阅读' : '开始阅读'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Library Section */}
        <section className="space-y-6">
          {/* Section Title + Minimal Underline Category Strip */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2
                  className="text-2xl font-semibold tracking-tight"
                  style={{
                    fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
                    letterSpacing: '-0.02em',
                  }}
                >
                  我的书库
                </h2>
              </div>

              {/* Quiet segmented controls */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div
                  className="inline-flex rounded-full p-0.5"
                  style={{
                    background: theme.isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(29,29,31,0.05)',
                  }}
                >
                  {(
                    [
                      ['all', '全部'],
                      ['reading', '在读'],
                      ['finished', '读完'],
                    ] as [StatusFilter, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => setStatusFilter(k)}
                      className="rounded-full px-3 py-1 text-[11px] font-medium transition"
                      style={{
                        background:
                          statusFilter === k ? theme.surface : 'transparent',
                        color: statusFilter === k ? theme.text : theme.textMuted,
                        boxShadow:
                          statusFilter === k
                            ? '0 1px 3px rgba(0,0,0,0.08)'
                            : 'none',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="rounded-full px-3 py-1.5 text-[11px] font-medium outline-none"
                  style={{
                    background: theme.isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(29,29,31,0.05)',
                    color: theme.text,
                  }}
                >
                  <option value="lastRead" style={{ color: '#111' }}>
                    最近阅读
                  </option>
                  <option value="addedAt" style={{ color: '#111' }}>
                    最近加入
                  </option>
                  <option value="progress" style={{ color: '#111' }}>
                    阅读进度
                  </option>
                  <option value="title" style={{ color: '#111' }}>
                    书名排序
                  </option>
                </select>

                <button
                  onClick={() =>
                    setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))
                  }
                  className="flex h-7 w-7 items-center justify-center rounded-full transition hover:opacity-75"
                  style={{
                    background: theme.isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(29,29,31,0.05)',
                    color: theme.textMuted,
                  }}
                  title={viewMode === 'grid' ? '切换列表视图' : '切换封面视图'}
                >
                  {viewMode === 'grid' ? (
                    <List className="h-3.5 w-3.5" />
                  ) : (
                    <LayoutGrid className="h-3.5 w-3.5" />
                  )}
                </button>

                {books.length > 0 && (
                  <button
                    onClick={() => {
                      setManageMode((v) => !v);
                      setSelectedIds(new Set());
                    }}
                    className="flex h-7 items-center gap-1 rounded-full px-3 text-[11px] font-medium transition"
                    style={{
                      background: manageMode
                        ? primaryBtnStyle.background
                        : theme.isDark
                          ? 'rgba(255,255,255,0.06)'
                          : 'rgba(29,29,31,0.05)',
                      color: manageMode ? primaryBtnStyle.color : theme.textMuted,
                    }}
                  >
                    <CheckSquare className="h-3 w-3" />
                    <span>{manageMode ? '完成' : '整理'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Minimal Underline Categories */}
            <div
              className="no-scrollbar flex items-center gap-6 overflow-x-auto border-b"
              style={{ borderColor: theme.border }}
            >
              {['全部', ...categories].map((cat) => {
                const active = selectedCategory === cat;
                const count =
                  cat === '全部'
                    ? books.length
                    : books.filter((b) => b.category === cat).length;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className="relative shrink-0 pb-3 text-xs font-medium transition"
                    style={{
                      color: active ? theme.text : theme.textMuted,
                    }}
                  >
                    <span>{cat}</span>
                    <span className="tabular-nums ml-1.5 text-[10px] opacity-60">
                      {count}
                    </span>
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full"
                        style={{ background: theme.text }}
                      />
                    )}
                  </button>
                );
              })}

              {addingCat ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newCatName.trim()) {
                      onAddCategory(newCatName.trim());
                      setSelectedCategory(newCatName.trim());
                    }
                    setNewCatName('');
                    setAddingCat(false);
                  }}
                  className="shrink-0 pb-2"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onBlur={() => setAddingCat(false)}
                    placeholder="新分组…"
                    className="w-24 rounded-full px-3 py-1 text-xs outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      color: theme.text,
                    }}
                  />
                </form>
              ) : (
                <button
                  onClick={() => setAddingCat(true)}
                  className="flex shrink-0 items-center gap-1 pb-3 text-xs transition hover:opacity-80"
                  style={{ color: theme.textMuted }}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>新建分组</span>
                </button>
              )}
            </div>
          </div>

          {/* Batch Action Bar */}
          {manageMode && (
            <div
              className="animate-fade-up flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs"
              style={{
                background: theme.surface,
                border: `0.5px solid ${theme.border}`,
              }}
            >
              <span>
                已选 <strong className="tabular-nums">{selectedIds.size}</strong> 本
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() =>
                    setSelectedIds(new Set(filteredBooks.map((b) => b.id)))
                  }
                  className="rounded-full px-3 py-1 text-[11px] hover:opacity-75"
                  style={{ background: theme.surfaceMuted }}
                >
                  全选
                </button>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      void handleBatchMove(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  disabled={selectedIds.size === 0}
                  className="rounded-full px-3 py-1 text-[11px] outline-none disabled:opacity-40"
                  style={{
                    background: theme.surfaceMuted,
                    color: theme.text,
                  }}
                >
                  <option value="" disabled style={{ color: '#111' }}>
                    移动分组…
                  </option>
                  {categories.map((c) => (
                    <option key={c} value={c} style={{ color: '#111' }}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleBatchDelete}
                  disabled={selectedIds.size === 0}
                  className="flex items-center gap-1 rounded-full bg-rose-500 px-3.5 py-1 text-[11px] font-medium text-white disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                  删除
                </button>
              </div>
            </div>
          )}

          {/* Books Gallery / List / Empty State */}
          {books.length === 0 ? (
            <div
              className={`flex flex-col items-center justify-center rounded-[28px] px-6 py-20 text-center ${
                theme.isDark ? 'editorial-card-dark' : 'editorial-card'
              }`}
              style={{
                background: theme.surface,
                border: `0.5px solid ${theme.border}`,
              }}
            >
              <h3
                className="text-2xl font-semibold tracking-tight"
                style={{
                  fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
                }}
              >
                开启你的私人藏书阁
              </h3>
              <p
                className="mt-2.5 max-w-md text-xs leading-relaxed sm:text-sm"
                style={{ color: theme.textMuted }}
              >
                拖入或上传本地 TXT、EPUB、Markdown 小说文件，畅享跟手满屏翻页、护眼纸张主题、划线批注与跨设备云同步。
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <button
                  onClick={() => setImportOpen(true)}
                  className="flex items-center gap-2 rounded-full px-7 py-3 text-xs font-medium transition hover:opacity-90 active:scale-[0.98]"
                  style={primaryBtnStyle}
                >
                  <Upload className="h-4 w-4" />
                  <span>上传本地小说</span>
                </button>
                <button
                  disabled={loadingSamples}
                  onClick={async () => {
                    setLoadingSamples(true);
                    await onLoadSamples();
                    setLoadingSamples(false);
                  }}
                  className="flex items-center gap-2 rounded-full px-6 py-3 text-xs font-medium transition hover:opacity-80"
                  style={{
                    background: theme.surfaceMuted,
                    color: theme.text,
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {loadingSamples ? '正在载入…' : '导入两本示例小说'}
                  </span>
                </button>
              </div>
            </div>
          ) : filteredBooks.length === 0 ? (
            <div
              className="py-20 text-center text-sm"
              style={{ color: theme.textMuted }}
            >
              当前筛选下暂无书籍
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-x-7 sm:gap-y-11">
              {filteredBooks.map((book) => {
                const selected = selectedIds.has(book.id);
                return (
                  <article key={book.id} className="group flex flex-col">
                    <div
                      className="relative cursor-pointer"
                      onClick={() =>
                        manageMode ? toggleSelect(book.id) : onOpenBook(book)
                      }
                    >
                      <BookCover book={book} />

                      {book.pinned && !manageMode && (
                        <span
                          className="apple-glass absolute top-2.5 left-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white"
                          title="已置顶"
                        >
                          <Pin className="h-3 w-3" />
                        </span>
                      )}

                      {manageMode && (
                        <div
                          className="absolute top-2.5 left-2.5 flex h-6 w-6 items-center justify-center rounded-full border-2 transition"
                          style={{
                            background: selected
                              ? primaryBtnStyle.background
                              : 'rgba(0,0,0,0.35)',
                            borderColor: selected
                              ? primaryBtnStyle.background
                              : '#fff',
                            color: primaryBtnStyle.color,
                          }}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </div>
                      )}

                      {!manageMode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingBook(book);
                          }}
                          title="书籍信息与设置"
                          className="apple-glass absolute right-2.5 bottom-3 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/65 max-sm:opacity-85"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="mt-3 space-y-0.5 px-0.5">
                      <h3
                        onClick={() =>
                          manageMode ? toggleSelect(book.id) : onOpenBook(book)
                        }
                        className="cursor-pointer truncate text-[13px] font-medium tracking-tight transition hover:opacity-75"
                      >
                        {book.title}
                      </h3>
                      <div
                        className="flex items-center justify-between text-[11px]"
                        style={{ color: theme.textMuted }}
                      >
                        <span className="truncate">{book.author}</span>
                        <span className="tabular-nums shrink-0 pl-2">
                          {book.overallProgress > 0
                            ? `${book.overallProgress.toFixed(0)}%`
                            : '未读'}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Minimal Add Tile */}
              {!manageMode && (
                <button
                  onClick={() => setImportOpen(true)}
                  className="flex aspect-[2/3] flex-col items-center justify-center rounded-[4px_10px_10px_4px] border border-dashed p-4 text-center transition hover:opacity-80"
                  style={{
                    borderColor: theme.border,
                    background: theme.isDark
                      ? 'rgba(255,255,255,0.02)'
                      : 'rgba(29,29,31,0.02)',
                    color: theme.textMuted,
                  }}
                >
                  <Plus className="mb-2 h-6 w-6 opacity-70" />
                  <span className="text-xs font-medium">添加书籍</span>
                </button>
              )}
            </div>
          ) : (
            /* Refined Editorial List View */
            <div
              className="divide-y overflow-hidden rounded-3xl"
              style={{
                background: theme.surface,
                border: `0.5px solid ${theme.border}`,
                borderColor: theme.border,
              }}
            >
              {filteredBooks.map((book) => {
                const selected = selectedIds.has(book.id);
                return (
                  <div
                    key={book.id}
                    onClick={() =>
                      manageMode ? toggleSelect(book.id) : onOpenBook(book)
                    }
                    className="flex cursor-pointer items-center gap-4 px-5 py-4 transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                    style={{ borderColor: theme.border }}
                  >
                    {manageMode && (
                      <div
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                        style={{
                          background: selected
                            ? primaryBtnStyle.background
                            : 'transparent',
                          borderColor: selected
                            ? primaryBtnStyle.background
                            : theme.border,
                          color: primaryBtnStyle.color,
                        }}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </div>
                    )}
                    <div className="w-11 shrink-0">
                      <BookCover book={book} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {book.pinned && (
                          <Pin className="h-3 w-3 shrink-0 opacity-70" />
                        )}
                        <h3 className="truncate text-sm font-medium">
                          {book.title}
                        </h3>
                      </div>
                      <p
                        className="mt-0.5 truncate text-xs"
                        style={{ color: theme.textMuted }}
                      >
                        {book.author} · {book.category} · {book.totalChapters} 章
                      </p>
                    </div>
                    <div className="tabular-nums hidden shrink-0 flex-col items-end gap-0.5 sm:flex">
                      <span className="text-xs font-medium">
                        {book.overallProgress.toFixed(1)}%
                      </span>
                      <span
                        className="text-[11px]"
                        style={{ color: theme.textMuted }}
                      >
                        {formatRelativeTime(book.lastReadAt)}
                      </span>
                    </div>
                    {!manageMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingBook(book);
                        }}
                        className="rounded-full p-2 transition hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: theme.textMuted }}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet Editorial Footer */}
        <footer
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-6 text-[11px]"
          style={{ borderColor: theme.border, color: theme.textMuted }}
        >
          <span>墨韵书房 · 进度与批注已自动云端同步</span>
          {books.length > 0 && (
            <button
              onClick={async () => {
                setLoadingSamples(true);
                await onLoadSamples();
                setLoadingSamples(false);
              }}
              className="hover:underline"
              style={{ color: theme.textMuted }}
            >
              补充示例书籍
            </button>
          )}
        </footer>
      </main>

      {/* Modals */}
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        categories={categories}
        defaultCategory={selectedCategory}
        theme={theme}
        onImported={onImportBooks}
      />

      <BookEditModal
        book={editingBook}
        categories={categories}
        theme={theme}
        onClose={() => setEditingBook(null)}
        onSave={onUpdateBook}
        onDelete={onDeleteBook}
      />

      <StatsModal
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
        books={books}
        theme={theme}
        onDataChanged={onRefreshAll}
      />
    </div>
  );
};
