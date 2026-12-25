import React, { useMemo, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { ReaderThemeConfig } from '../../types';
import { generateQuoteCardDataUrl } from '../../utils/quoteCard';

interface QuoteCardModalProps {
  open: boolean;
  quote: string;
  initialNote?: string;
  bookTitle: string;
  author: string;
  chapterTitle: string;
  theme: ReaderThemeConfig;
  onClose: () => void;
}

export const QuoteCardModal: React.FC<QuoteCardModalProps> = ({
  open,
  quote,
  initialNote = '',
  bookTitle,
  author,
  chapterTitle,
  theme,
  onClose,
}) => {
  const [cardTheme, setCardTheme] = useState<'parchment' | 'ink' | 'sage'>(
    theme.isDark ? 'ink' : 'parchment'
  );
  const [note, setNote] = useState(initialNote);

  const previewUrl = useMemo(() => {
    if (!open || !quote) return '';
    return generateQuoteCardDataUrl({
      quote,
      note,
      bookTitle,
      author,
      chapterTitle,
      theme: cardTheme,
    });
  }, [open, quote, note, bookTitle, author, chapterTitle, cardTheme]);

  if (!open) return null;

  const handleDownload = () => {
    if (!previewUrl) return;
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `${bookTitle}-书摘卡片.png`;
    a.click();
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-fade-up w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: theme.border }}
        >
          <h3 className="text-sm font-semibold">金句书摘分享卡片</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-1 hover:opacity-75"
            style={{ color: theme.textMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          {previewUrl && (
            <div className="overflow-hidden rounded-xl border shadow-md" style={{ borderColor: theme.border }}>
              <img
                src={previewUrl}
                alt="金句书摘卡片预览"
                className="w-full"
              />
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <span style={{ color: theme.textMuted }}>卡片纸张风格</span>
            <div className="flex gap-2">
              {(
                [
                  ['parchment', '宣纸典雅'],
                  ['sage', '护眼青绿'],
                  ['ink', '墨夜鎏金'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setCardTheme(id)}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition"
                  style={{
                    borderColor: cardTheme === id ? theme.accent : theme.border,
                    background: cardTheme === id ? theme.accentSoft : 'transparent',
                    color: cardTheme === id ? theme.accent : theme.textMuted,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs" style={{ color: theme.textMuted }}>
              附加感悟（可选，实时渲染在卡片上）
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="写一句此刻的阅读感悟..."
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                background: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            />
          </div>
        </div>

        <div
          className="flex justify-end gap-2 border-t px-5 py-3.5"
          style={{ borderColor: theme.border }}
        >
          <button
            onClick={onClose}
            className="rounded-xl border px-4 py-2 text-xs"
            style={{ borderColor: theme.border }}
          >
            关闭
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            style={{ background: theme.accent }}
          >
            <Download className="h-4 w-4" />
            保存高清 PNG 图片
          </button>
        </div>
      </div>
    </div>
  );
};
