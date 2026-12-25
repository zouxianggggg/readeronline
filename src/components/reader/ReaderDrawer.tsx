import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  Bookmark as BookmarkIcon,
  Download,
  List,
  NotebookPen,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Book,
  Bookmark,
  Chapter,
  Highlight,
  ReaderThemeConfig,
} from '../../types';
import { HIGHLIGHT_STYLES } from '../../constants/themes';

interface ReaderDrawerProps {
  open: boolean;
  initialTab: 'toc' | 'bookmarks' | 'notes';
  onClose: () => void;
  book: Book;
  chapters: Chapter[];
  currentChapterIndex: number;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  theme: ReaderThemeConfig;
  onSelectChapter: (index: number, paragraphIndex?: number) => void;
  onJumpBookmark: (bm: Bookmark) => void;
  onDeleteBookmark: (id: string) => void;
  onDeleteHighlight: (id: string) => void;
  onUpdateHighlightNote: (hl: Highlight, note: string) => void;
  onShareQuote: (quote: string, chapterTitle: string, note?: string) => void;
}

export const ReaderDrawer: React.FC<ReaderDrawerProps> = ({
  open,
  initialTab,
  onClose,
  book,
  chapters,
  currentChapterIndex,
  bookmarks,
  highlights,
  theme,
  onSelectChapter,
  onJumpBookmark,
  onDeleteBookmark,
  onDeleteHighlight,
  onUpdateHighlightNote,
  onShareQuote,
}) => {
  const [tab, setTab] = useState<'toc' | 'bookmarks' | 'notes'>(initialTab);
  const [tocQuery, setTocQuery] = useState('');
  const [reversed, setReversed] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const activeChapterRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (open && tab === 'toc' && !tocQuery) {
      setTimeout(() => {
        activeChapterRef.current?.scrollIntoView({
          block: 'center',
          behavior: 'auto',
        });
      }, 60);
    }
  }, [open, tab, tocQuery]);

  const displayedChapters = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    const list = q
      ? chapters.filter((c) => c.title.toLowerCase().includes(q))
      : chapters;
    return reversed ? [...list].reverse() : list;
  }, [chapters, tocQuery, reversed]);

  if (!open) return null;

  const exportBookNotesMd = () => {
    if (highlights.length === 0) return;
    const lines = [
      `# 《${book.title}》读书笔记`,
      `> 作者：${book.author} · 导出时间：${new Date().toLocaleString('zh-CN')}`,
      '',
    ];
    for (const h of highlights) {
      lines.push(`## ${h.chapterTitle}`);
      lines.push(`> ${h.text}`);
      if (h.note) {
        lines.push('');
        lines.push(`**批注**：${h.note}`);
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title}-读书笔记.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-[88vw] max-w-md flex-col border-r shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3.5"
          style={{ borderColor: theme.border }}
        >
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">{book.title}</h2>
            <p className="text-[11px]" style={{ color: theme.textMuted }}>
              {book.author} · 共 {chapters.length} 章
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:opacity-75"
            style={{ color: theme.textMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="grid grid-cols-3 border-b text-xs font-medium"
          style={{ borderColor: theme.border }}
        >
          {[
            { id: 'toc', label: '目录', icon: List, count: chapters.length },
            {
              id: 'bookmarks',
              label: '书签',
              icon: BookmarkIcon,
              count: bookmarks.length,
            },
            {
              id: 'notes',
              label: '划线笔记',
              icon: NotebookPen,
              count: highlights.length,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className="flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition"
                style={{
                  borderColor: active ? theme.accent : 'transparent',
                  color: active ? theme.accent : theme.textMuted,
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                <span className="text-[10px] opacity-75">{item.count}</span>
              </button>
            );
          })}
        </div>

        {/* TOC Tab */}
        {tab === 'toc' && (
          <>
            <div
              className="flex items-center gap-2 border-b px-3.5 py-2.5"
              style={{ borderColor: theme.border }}
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                  style={{ color: theme.textMuted }}
                />
                <input
                  type="text"
                  value={tocQuery}
                  onChange={(e) => setTocQuery(e.target.value)}
                  placeholder="筛选章节名..."
                  className="w-full rounded-lg border py-1.5 pr-2.5 pl-8 text-xs outline-none"
                  style={{
                    background: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.text,
                  }}
                />
              </div>
              <button
                onClick={() => setReversed((r) => !r)}
                className="flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition hover:opacity-80"
                style={{
                  borderColor: theme.border,
                  background: theme.surfaceMuted,
                  color: theme.textMuted,
                }}
                title="切换正序/倒序"
              >
                <ArrowDownUp className="h-3.5 w-3.5" />
                <span>{reversed ? '倒序' : '正序'}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 py-1.5">
              {displayedChapters.map((ch) => {
                const isCurrent = ch.index === currentChapterIndex;
                return (
                  <button
                    key={ch.id}
                    ref={isCurrent ? activeChapterRef : undefined}
                    onClick={() => {
                      onSelectChapter(ch.index);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition hover:opacity-85"
                    style={{
                      background: isCurrent ? theme.accentSoft : 'transparent',
                      color: isCurrent ? theme.accent : theme.text,
                      fontWeight: isCurrent ? 600 : 400,
                    }}
                  >
                    <span className="truncate">{ch.title}</span>
                    <span
                      className="shrink-0 text-[10px]"
                      style={{ color: theme.textMuted }}
                    >
                      {ch.charCount > 0 ? `${ch.charCount}字` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {/* Bookmarks Tab */}
        {tab === 'bookmarks' && (
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {bookmarks.length === 0 ? (
              <div
                className="py-16 text-center text-xs"
                style={{ color: theme.textMuted }}
              >
                暂无书签，点击阅读页右上角书签图标即可随时标记进度
              </div>
            ) : (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  onClick={() => {
                    onJumpBookmark(bm);
                    onClose();
                  }}
                  className="cursor-pointer rounded-xl border p-3 transition hover:shadow-xs"
                  style={{
                    borderColor: theme.border,
                    background: theme.surfaceMuted,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold">{bm.chapterTitle}</p>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteBookmark(bm.id);
                      }}
                      className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                      title="删除书签"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p
                    className="mt-1 line-clamp-2 text-xs leading-relaxed"
                    style={{ color: theme.textMuted }}
                  >
                    {bm.excerpt}
                  </p>
                  <div
                    className="mt-2 flex items-center justify-between text-[10px]"
                    style={{ color: theme.textMuted }}
                  >
                    <span>本章 {Math.round(bm.chapterProgress * 100)}%</span>
                    <span>
                      {new Date(bm.createdAt).toLocaleString('zh-CN', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Highlights & Notes Tab */}
        {tab === 'notes' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            {highlights.length > 0 && (
              <div
                className="flex items-center justify-between border-b px-3.5 py-2 text-xs"
                style={{ borderColor: theme.border }}
              >
                <span style={{ color: theme.textMuted }}>
                  共 {highlights.length} 条划线与想法
                </span>
                <button
                  onClick={exportBookNotesMd}
                  className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium hover:opacity-80"
                  style={{
                    background: theme.accentSoft,
                    color: theme.accent,
                  }}
                >
                  <Download className="h-3 w-3" />
                  导出 Markdown
                </button>
              </div>
            )}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              {highlights.length === 0 ? (
                <div
                  className="py-16 text-center text-xs leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  暂无划线与笔记
                  <br />
                  在正文中选中任意文字，即可划线高亮、写想法或制作金句分享卡片
                </div>
              ) : (
                highlights.map((hl) => {
                  const style = HIGHLIGHT_STYLES[hl.color];
                  const isEditing = editingNoteId === hl.id;
                  return (
                    <div
                      key={hl.id}
                      className="rounded-xl border p-3 text-xs"
                      style={{
                        borderColor: theme.border,
                        background: theme.surfaceMuted,
                      }}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <button
                          onClick={() => {
                            onSelectChapter(hl.chapterIndex, hl.paragraphIndex);
                            onClose();
                          }}
                          className="truncate text-[11px] font-medium hover:underline"
                          style={{ color: theme.accent }}
                        >
                          {hl.chapterTitle}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              onShareQuote(hl.text, hl.chapterTitle, hl.note)
                            }
                            title="生成金句卡片"
                            className="rounded p-1 hover:opacity-75"
                            style={{ color: theme.textMuted }}
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteHighlight(hl.id)}
                            title="删除划线"
                            className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <blockquote
                        onClick={() => {
                          onSelectChapter(hl.chapterIndex, hl.paragraphIndex);
                          onClose();
                        }}
                        className="cursor-pointer border-l-3 pl-2.5 leading-relaxed"
                        style={{ borderColor: style.border }}
                      >
                        {hl.text}
                      </blockquote>

                      {isEditing ? (
                        <div className="mt-2 space-y-1.5">
                          <textarea
                            rows={2}
                            autoFocus
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            placeholder="写下你的想法批注..."
                            className="w-full rounded-lg border p-2 text-xs outline-none"
                            style={{
                              background: theme.surface,
                              borderColor: theme.accent,
                              color: theme.text,
                            }}
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => setEditingNoteId(null)}
                              className="rounded px-2 py-1 text-[11px]"
                              style={{ color: theme.textMuted }}
                            >
                              取消
                            </button>
                            <button
                              onClick={() => {
                                onUpdateHighlightNote(hl, editingNoteText.trim());
                                setEditingNoteId(null);
                              }}
                              className="rounded px-2.5 py-1 text-[11px] text-white"
                              style={{ background: theme.accent }}
                            >
                              保存
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 flex items-start justify-between gap-2">
                          {hl.note ? (
                            <p
                              className="flex-1 rounded-lg px-2.5 py-1.5 text-[11px] leading-relaxed"
                              style={{
                                background: theme.surface,
                                color: theme.textMuted,
                              }}
                            >
                              💭 {hl.note}
                            </p>
                          ) : (
                            <span />
                          )}
                          <button
                            onClick={() => {
                              setEditingNoteId(hl.id);
                              setEditingNoteText(hl.note || '');
                            }}
                            className="shrink-0 text-[11px] hover:underline"
                            style={{ color: theme.textMuted }}
                          >
                            {hl.note ? '编辑批注' : '+ 写想法'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
