import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  CheckSquare,
  FolderPlus,
  LayoutGrid,
  List,
  LogOut,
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
import type { GitHubAuthSession } from '../utils/githubAuth';
import { BookCover } from './BookCover';
import { ImportModal } from './ImportModal';
import { BookEditModal } from './BookEditModal';
import { StatsModal } from './StatsModal';
import { parseUploadedFile } from '../utils/parsers';

interface BookshelfViewProps {
  books: Book[];
  categories: string[];
  theme: ReaderThemeConfig;
  authSession: GitHubAuthSession;
  onLogout: () => void;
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
  authSession,
  onLogout,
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

  return (
    <div
      className="min-h-screen transition-colors duration-300"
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
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/55 backdrop-blur-xs"
          onDragLeave={() => setGlobalDragging(false)}
          onDrop={handleGlobalDrop}
        >
          <div
            className="flex flex-col items-center rounded-3xl border-2 border-dashed px-12 py-10 text-center"
            style={{
              background: theme.surface,
              borderColor: theme.accent,
              color: theme.text,
            }}
          >
            <Upload className="mb-3 h-10 w-10" style={{ color: theme.accent }} />
            <p className="text-lg font-semibold">松开即可导入本地小说</p>
            <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>
              支持 TXT · EPUB · Markdown · HTML，自动智能分章
            </p>
          </div>
        </div>
      )}

      {/* Top Navigation */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          background: `${theme.bg}e8`,
          borderColor: theme.border,
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-xs"
              style={{ background: theme.accent, color: '#fff' }}
            >
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1
                className="text-base font-bold tracking-wide sm:text-lg"
                style={{
                  fontFamily: '"Songti SC", "Noto Serif SC", Georgia, serif',
                }}
              >
                墨韵阅读
              </h1>
              <p
                className="hidden text-[11px] sm:block"
                style={{ color: theme.textMuted }}
              >
                私人沉浸式小说书房
              </p>
            </div>
          </div>

          {/* Search */}
          <div className="relative hidden max-w-sm flex-1 md:block">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              style={{ color: theme.textMuted }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书架中的书名或作者..."
              className="w-full rounded-xl border py-2 pr-3 pl-9 text-xs outline-none transition focus:ring-2"
              style={{
                background: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            />
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleDarkMode}
              title={theme.isDark ? '切换护眼日间模式' : '切换夜间模式'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border transition hover:opacity-80"
              style={{
                background: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              {theme.isDark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              onClick={() => setStatsOpen(true)}
              title="阅读统计与数据备份"
              className="flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition hover:opacity-80"
              style={{
                background: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <BarChart3 className="h-4 w-4" style={{ color: theme.accent }} />
              <span className="hidden sm:inline">统计与备份</span>
            </button>
            <button
              onClick={() => setImportOpen(true)}
              className="flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-white shadow-xs transition hover:opacity-90"
              style={{ background: theme.accent }}
            >
              <Plus className="h-4 w-4" />
              <span>导入小说</span>
            </button>
            <button
              onClick={() => {
                if (window.confirm(`确定退出 @${authSession.login} 并锁定书房吗？（本地书籍与进度不会丢失）`)) {
                  onLogout();
                }
              }}
              title={`当前登录 @${authSession.login}，点击锁定并退出`}
              className="flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs transition hover:opacity-80"
              style={{
                background: theme.surface,
                borderColor: theme.border,
                color: theme.textMuted,
              }}
            >
              {authSession.avatarUrl ? (
                <img
                  src={authSession.avatarUrl}
                  alt={authSession.login}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : null}
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Mobile Search */}
        <div className="px-4 pb-3 md:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              style={{ color: theme.textMuted }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名或作者..."
              className="w-full rounded-xl border py-2 pr-3 pl-9 text-xs outline-none"
              style={{
                background: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {/* Continue Reading Hero Card */}
        {recentBook && !searchQuery && (
          <section
            className="relative overflow-hidden rounded-2xl border p-4 sm:p-6"
            style={{
              background: theme.surface,
              borderColor: theme.border,
            }}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <div
                className="w-24 shrink-0 cursor-pointer sm:w-28"
                onClick={() => onOpenBook(recentBook)}
              >
                <BookCover book={recentBook} size="sm" />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      background: theme.accentSoft,
                      color: theme.accent,
                    }}
                  >
                    最近阅读
                  </span>
                  <span className="text-xs" style={{ color: theme.textMuted }}>
                    {formatRelativeTime(recentBook.lastReadAt)} · 共{' '}
                    {recentBook.totalChapters} 章 ·{' '}
                    {(recentBook.totalChars / 10000).toFixed(1)} 万字
                  </span>
                </div>

                <h2
                  className="cursor-pointer truncate text-lg font-bold sm:text-xl"
                  style={{
                    fontFamily: '"Songti SC", "Noto Serif SC", Georgia, serif',
                  }}
                  onClick={() => onOpenBook(recentBook)}
                >
                  {recentBook.title}
                </h2>
                <p className="text-xs" style={{ color: theme.textMuted }}>
                  {recentBook.author} · {recentBook.category}
                </p>
                <p
                  className="line-clamp-2 text-xs leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  {recentBook.description}
                </p>

                {/* Progress bar */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <div className="min-w-[140px] flex-1">
                    <div
                      className="mb-1 flex justify-between text-[11px]"
                      style={{ color: theme.textMuted }}
                    >
                      <span>
                        已读至第 {recentBook.currentChapterIndex + 1} /{' '}
                        {recentBook.totalChapters} 章
                      </span>
                      <span>{recentBook.overallProgress.toFixed(1)}%</span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full"
                      style={{ background: theme.surfaceMuted }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(2, recentBook.overallProgress)}%`,
                          background: theme.accent,
                        }}
                      />
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenBook(recentBook)}
                    className="shrink-0 rounded-xl px-5 py-2.5 text-xs font-medium text-white shadow-xs transition hover:opacity-90"
                    style={{ background: theme.accent }}
                  >
                    {recentBook.overallProgress > 0 ? '继续阅读' : '开始阅读'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Shelf Categories & Toolbar */}
        <section className="space-y-3">
          {/* Categories horizontal bar */}
          <div className="flex items-center gap-2">
            <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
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
                    className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition"
                    style={{
                      background: active ? theme.accent : theme.surface,
                      color: active ? '#fff' : theme.textMuted,
                      border: `1px solid ${active ? theme.accent : theme.border}`,
                    }}
                  >
                    {cat}
                    <span className="ml-1 opacity-75">{count}</span>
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
                  className="flex shrink-0 items-center gap-1"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onBlur={() => setAddingCat(false)}
                    placeholder="分组名..."
                    className="w-24 rounded-full border px-2.5 py-1 text-xs outline-none"
                    style={{
                      background: theme.surface,
                      borderColor: theme.accent,
                      color: theme.text,
                    }}
                  />
                </form>
              ) : (
                <button
                  onClick={() => setAddingCat(true)}
                  className="flex shrink-0 items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-xs transition hover:opacity-80"
                  style={{ borderColor: theme.border, color: theme.textMuted }}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  新建分组
                </button>
              )}
            </div>
          </div>

          {/* Filter + Sort + View mode */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', '全部状态'],
                  ['reading', '正在读'],
                  ['finished', '已读完'],
                ] as [StatusFilter, string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setStatusFilter(k)}
                  className="rounded-lg px-2.5 py-1 transition"
                  style={{
                    background:
                      statusFilter === k ? theme.accentSoft : 'transparent',
                    color:
                      statusFilter === k ? theme.accent : theme.textMuted,
                    fontWeight: statusFilter === k ? 600 : 400,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  background: theme.surface,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                <option value="lastRead">按最近阅读</option>
                <option value="addedAt">按加入时间</option>
                <option value="progress">按阅读进度</option>
                <option value="title">按书名排序</option>
              </select>

              <div
                className="flex overflow-hidden rounded-lg border"
                style={{ borderColor: theme.border, background: theme.surface }}
              >
                <button
                  onClick={() => setViewMode('grid')}
                  className="p-1.5 transition"
                  style={{
                    background:
                      viewMode === 'grid' ? theme.accentSoft : 'transparent',
                    color: viewMode === 'grid' ? theme.accent : theme.textMuted,
                  }}
                  title="封面视图"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className="p-1.5 transition"
                  style={{
                    background:
                      viewMode === 'list' ? theme.accentSoft : 'transparent',
                    color: viewMode === 'list' ? theme.accent : theme.textMuted,
                  }}
                  title="列表视图"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>

              {books.length > 0 && (
                <button
                  onClick={() => {
                    setManageMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 transition"
                  style={{
                    background: manageMode ? theme.accentSoft : theme.surface,
                    borderColor: manageMode ? theme.accent : theme.border,
                    color: manageMode ? theme.accent : theme.textMuted,
                  }}
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>{manageMode ? '完成' : '批量管理'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Batch Action Bar */}
          {manageMode && (
            <div
              className="animate-fade-up flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
              style={{
                background: theme.surface,
                borderColor: theme.accent,
              }}
            >
              <span>
                已选择 <strong>{selectedIds.size}</strong> 本书籍
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() =>
                    setSelectedIds(new Set(filteredBooks.map((b) => b.id)))
                  }
                  className="rounded-lg border px-2.5 py-1 hover:opacity-80"
                  style={{ borderColor: theme.border }}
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
                  className="rounded-lg border px-2.5 py-1 outline-none disabled:opacity-40"
                  style={{
                    background: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.text,
                  }}
                >
                  <option value="" disabled>
                    移动到分组...
                  </option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleBatchDelete}
                  disabled={selectedIds.size === 0}
                  className="flex items-center gap-1 rounded-lg bg-rose-500 px-3 py-1 font-medium text-white disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  批量删除
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Books Grid / List / Empty State */}
        {books.length === 0 ? (
          <section
            className="flex flex-col items-center justify-center rounded-3xl border border-dashed px-6 py-16 text-center"
            style={{
              background: theme.surface,
              borderColor: theme.border,
            }}
          >
            <div
              className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              <BookOpen className="h-8 w-8" />
            </div>
            <h2
              className="text-xl font-bold"
              style={{
                fontFamily: '"Songti SC", "Noto Serif SC", Georgia, serif',
              }}
            >
              欢迎来到墨韵阅读书房
            </h2>
            <p
              className="mt-2 max-w-md text-xs leading-relaxed sm:text-sm"
              style={{ color: theme.textMuted }}
            >
              上传您本地的 <strong>TXT / EPUB / Markdown / HTML</strong> 小说文件，即刻享受智能分章、多款护眼主题、仿真分页、听书朗读、划线想法与金句卡片等旗舰级阅读体验。
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setImportOpen(true)}
                className="flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:opacity-90"
                style={{ background: theme.accent }}
              >
                <Upload className="h-4 w-4" />
                上传我的小说
              </button>
              <button
                disabled={loadingSamples}
                onClick={async () => {
                  setLoadingSamples(true);
                  await onLoadSamples();
                  setLoadingSamples(false);
                }}
                className="flex items-center gap-2 rounded-xl border px-5 py-3 text-sm font-medium transition hover:opacity-80"
                style={{
                  borderColor: theme.border,
                  background: theme.surfaceMuted,
                }}
              >
                <Sparkles className="h-4 w-4" style={{ color: theme.accent }} />
                {loadingSamples ? '正在导入样书...' : '一键导入内置体验样书'}
              </button>
            </div>
          </section>
        ) : filteredBooks.length === 0 ? (
          <div
            className="rounded-2xl border py-14 text-center text-sm"
            style={{
              background: theme.surface,
              borderColor: theme.border,
              color: theme.textMuted,
            }}
          >
            当前筛选条件下暂无书籍
          </div>
        ) : viewMode === 'grid' ? (
          <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-6">
            {filteredBooks.map((book) => {
              const selected = selectedIds.has(book.id);
              return (
                <div
                  key={book.id}
                  className="group relative flex flex-col"
                >
                  <div
                    className="relative cursor-pointer"
                    onClick={() =>
                      manageMode ? toggleSelect(book.id) : onOpenBook(book)
                    }
                  >
                    <BookCover book={book} />

                    {/* Pinned indicator */}
                    {book.pinned && !manageMode && (
                      <span
                        className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-amber-300 backdrop-blur-xs"
                        title="已置顶"
                      >
                        <Pin className="h-3 w-3" />
                      </span>
                    )}

                    {/* Manage checkbox */}
                    {manageMode && (
                      <div
                        className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full border-2 transition"
                        style={{
                          background: selected ? theme.accent : 'rgba(0,0,0,0.45)',
                          borderColor: selected ? theme.accent : '#fff',
                          color: '#fff',
                        }}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </div>
                    )}

                    {/* Quick edit button */}
                    {!manageMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingBook(book);
                        }}
                        title="书籍信息与设置"
                        className="absolute right-2 bottom-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 hover:bg-black/75 sm:opacity-0 max-sm:opacity-90"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Book meta below cover */}
                  <div className="mt-2.5 space-y-0.5 px-0.5">
                    <h3
                      className="cursor-pointer truncate text-sm font-semibold hover:opacity-80"
                      onClick={() =>
                        manageMode ? toggleSelect(book.id) : onOpenBook(book)
                      }
                    >
                      {book.title}
                    </h3>
                    <div
                      className="flex items-center justify-between text-[11px]"
                      style={{ color: theme.textMuted }}
                    >
                      <span className="truncate">{book.author}</span>
                      <span className="shrink-0">
                        {book.overallProgress > 0
                          ? `${book.overallProgress.toFixed(0)}%`
                          : '未读'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Quick Add Tile */}
            {!manageMode && (
              <button
                onClick={() => setImportOpen(true)}
                className="flex aspect-[3/4.15] flex-col items-center justify-center rounded-xl border-2 border-dashed p-4 text-center transition hover:opacity-80"
                style={{
                  borderColor: theme.border,
                  background: theme.surface,
                  color: theme.textMuted,
                }}
              >
                <Plus className="mb-2 h-7 w-7" style={{ color: theme.accent }} />
                <span className="text-xs font-medium">导入新书</span>
                <span className="mt-0.5 text-[10px] opacity-75">
                  TXT / EPUB / MD
                </span>
              </button>
            )}
          </section>
        ) : (
          /* List View */
          <section className="space-y-2.5">
            {filteredBooks.map((book) => {
              const selected = selectedIds.has(book.id);
              return (
                <div
                  key={book.id}
                  onClick={() =>
                    manageMode ? toggleSelect(book.id) : onOpenBook(book)
                  }
                  className="flex cursor-pointer items-center gap-4 rounded-2xl border p-3.5 transition hover:shadow-sm"
                  style={{
                    background: theme.surface,
                    borderColor: selected ? theme.accent : theme.border,
                  }}
                >
                  {manageMode && (
                    <div
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                      style={{
                        background: selected ? theme.accent : 'transparent',
                        borderColor: selected ? theme.accent : theme.border,
                        color: '#fff',
                      }}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  )}
                  <div className="w-12 shrink-0">
                    <BookCover book={book} size="sm" showBadge={false} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {book.pinned && (
                        <Pin className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accent }} />
                      )}
                      <h3 className="truncate text-sm font-semibold">
                        {book.title}
                      </h3>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] uppercase"
                        style={{ background: theme.surfaceMuted, color: theme.textMuted }}
                      >
                        {book.format}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs" style={{ color: theme.textMuted }}>
                      {book.author} · {book.category} · {book.totalChapters} 章 ·{' '}
                      {(book.totalChars / 10000).toFixed(1)} 万字
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs opacity-75" style={{ color: theme.textMuted }}>
                      {book.description}
                    </p>
                  </div>
                  <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                    <span className="text-xs font-medium" style={{ color: theme.accent }}>
                      {book.overallProgress.toFixed(1)}%
                    </span>
                    <span className="text-[11px]" style={{ color: theme.textMuted }}>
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
                      className="rounded-lg p-2 hover:opacity-75"
                      style={{ color: theme.textMuted }}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Footer tip */}
        <footer
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-6 pb-8 text-xs"
          style={{ borderColor: theme.border, color: theme.textMuted }}
        >
          <span>墨韵阅读 · 所有小说均离线存储在您本地浏览器中，不上传任何服务器</span>
          {books.length > 0 && (
            <button
              onClick={async () => {
                setLoadingSamples(true);
                await onLoadSamples();
                setLoadingSamples(false);
              }}
              className="flex items-center gap-1 hover:underline"
              style={{ color: theme.accent }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              补充体验样书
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
        authSession={authSession}
        onDataChanged={onRefreshAll}
      />
    </div>
  );
};
