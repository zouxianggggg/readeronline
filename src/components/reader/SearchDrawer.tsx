import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Chapter, ReaderThemeConfig } from '../../types';

interface SearchDrawerProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
  chapters: Chapter[];
  theme: ReaderThemeConfig;
  onJumpToMatch: (chapterIndex: number, paragraphIndex: number, keyword: string) => void;
}

interface SearchHit {
  chapterIndex: number;
  chapterTitle: string;
  paragraphIndex: number;
  snippet: string;
}

export const SearchDrawer: React.FC<SearchDrawerProps> = ({
  open,
  initialQuery = '',
  onClose,
  chapters,
  theme,
  onJumpToMatch,
}) => {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    if (open && initialQuery) {
      setQuery(initialQuery);
    }
  }, [open, initialQuery]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim();
    if (q.length < 1) return [];
    const lowerQ = q.toLowerCase();
    const hits: SearchHit[] = [];
    const MAX_HITS = 200;

    for (const ch of chapters) {
      for (let pIdx = 0; pIdx < ch.paragraphs.length; pIdx++) {
        const para = ch.paragraphs[pIdx];
        const pos = para.toLowerCase().indexOf(lowerQ);
        if (pos !== -1) {
          const start = Math.max(0, pos - 24);
          const end = Math.min(para.length, pos + q.length + 46);
          const snippet =
            (start > 0 ? '…' : '') +
            para.slice(start, end) +
            (end < para.length ? '…' : '');
          hits.push({
            chapterIndex: ch.index,
            chapterTitle: ch.title,
            paragraphIndex: pIdx,
            snippet,
          });
          if (hits.length >= MAX_HITS) return hits;
        }
      }
    }
    return hits;
  }, [chapters, query]);

  if (!open) return null;

  const renderHighlighted = (text: string, kw: string) => {
    if (!kw.trim()) return text;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === kw.toLowerCase() ? (
        <mark
          key={i}
          className="rounded px-0.5 font-semibold"
          style={{ background: theme.accentSoft, color: theme.accent }}
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-[88vw] max-w-md flex-col border-l shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 border-b px-4 py-3.5"
          style={{ borderColor: theme.border }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
              style={{ color: theme.textMuted }}
            />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="全文搜索关键词、人物名、剧情..."
              className="w-full rounded-xl border py-2 pr-3 pl-9 text-xs outline-none"
              style={{
                background: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            />
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:opacity-75"
            style={{ color: theme.textMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="border-b px-4 py-2 text-[11px]"
          style={{ borderColor: theme.border, color: theme.textMuted }}
        >
          {query.trim()
            ? `找到 ${results.length}${results.length >= 200 ? '+' : ''} 处匹配结果`
            : '输入关键词即时搜索全书内容'}
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {results.map((hit, idx) => (
            <button
              key={`${hit.chapterIndex}-${hit.paragraphIndex}-${idx}`}
              onClick={() => {
                onJumpToMatch(hit.chapterIndex, hit.paragraphIndex, query.trim());
                onClose();
              }}
              className="w-full rounded-xl border p-3 text-left transition hover:shadow-xs"
              style={{
                borderColor: theme.border,
                background: theme.surfaceMuted,
              }}
            >
              <p className="text-[11px] font-semibold" style={{ color: theme.accent }}>
                {hit.chapterTitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed">
                {renderHighlighted(hit.snippet, query.trim())}
              </p>
            </button>
          ))}
        </div>
      </aside>
    </div>
  );
};
