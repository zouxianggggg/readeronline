import React, { useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, X } from 'lucide-react';
import type { Book, ReaderThemeConfig } from '../types';
import { COVER_PALETTES } from '../constants/themes';
import { ENCODING_OPTIONS, decodeBufferWithEncoding, splitTextIntoChapters } from '../utils/parsers';
import { getBookContent, updateBookContent } from '../utils/storage';
import { BookCover } from './BookCover';

interface BookEditModalProps {
  book: Book | null;
  categories: string[];
  theme: ReaderThemeConfig;
  onClose: () => void;
  onSave: (updated: Book) => Promise<void>;
  onDelete: (bookId: string) => Promise<void>;
}

function resizeCoverImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 420;
        const maxH = 580;
        let w = img.width;
        let h = img.height;
        const scale = Math.min(maxW / w, maxH / h, 1);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const BookEditModal: React.FC<BookEditModalProps> = ({
  book,
  categories,
  theme,
  onClose,
  onSave,
  onDelete,
}) => {
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(book?.title || '');
  const [author, setAuthor] = useState(book?.author || '');
  const [description, setDescription] = useState(book?.description || '');
  const [category, setCategory] = useState(book?.category || categories[0] || '默认书架');
  const [finished, setFinished] = useState(book?.finished || false);
  const [pinned, setPinned] = useState(book?.pinned || false);
  const [coverUrl, setCoverUrl] = useState<string | undefined>(book?.coverUrl);
  const [paletteIndex, setPaletteIndex] = useState(book?.coverStyle.paletteIndex || 0);
  const [encoding, setEncoding] = useState(book?.encoding || 'utf-8');
  const [customSplitRegex, setCustomSplitRegex] = useState(book?.customSplitRegex || '');
  const [reparseMsg, setReparseMsg] = useState('');
  const [saving, setSaving] = useState(false);

  if (!book) return null;

  const previewBook: Book = {
    ...book,
    title: title || book.title,
    author: author || book.author,
    coverUrl,
    coverStyle: { ...book.coverStyle, paletteIndex },
    finished,
  };

  const handleReparseTxt = async () => {
    setReparseMsg('正在重新解析...');
    const content = await getBookContent(book.id);
    if (!content?.rawBuffer) {
      setReparseMsg('本书未保留原始二进制文件（仅本地上传的 TXT 支持重编码）');
      return;
    }
    const decoded = decodeBufferWithEncoding(content.rawBuffer, encoding);
    const chapters = splitTextIntoChapters(
      decoded.text,
      customSplitRegex.trim() || undefined
    );
    const totalChars = chapters.reduce((s, c) => s + c.charCount, 0);
    await updateBookContent({
      ...content,
      chapters,
    });
    const updated: Book = {
      ...book,
      title: title.trim() || book.title,
      author: author.trim() || '佚名',
      description: description.trim(),
      category,
      finished,
      pinned,
      coverUrl,
      coverStyle: { ...book.coverStyle, paletteIndex },
      encoding: decoded.encoding,
      customSplitRegex: customSplitRegex.trim() || undefined,
      totalChapters: chapters.length,
      totalChars,
      currentChapterIndex: Math.min(book.currentChapterIndex, Math.max(0, chapters.length - 1)),
    };
    await onSave(updated);
    setReparseMsg(`重新解析成功：共 ${chapters.length} 章，${(totalChars / 10000).toFixed(1)} 万字`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave({
      ...book,
      title: title.trim() || book.title,
      author: author.trim() || '佚名',
      description: description.trim(),
      category,
      finished,
      pinned,
      coverUrl,
      coverStyle: { ...book.coverStyle, paletteIndex },
    });
    setSaving(false);
    onClose();
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-fade-up w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: theme.border }}
        >
          <h2 className="text-base font-semibold">书籍详情与设置</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:opacity-75"
            style={{ color: theme.textMuted }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="max-h-[72vh] space-y-5 overflow-y-auto p-5">
            <div className="flex flex-col gap-5 sm:flex-row">
              {/* Cover preview + actions */}
              <div className="mx-auto w-32 shrink-0 space-y-2.5 sm:mx-0">
                <BookCover book={previewBook} size="sm" />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const dataUrl = await resizeCoverImage(file);
                      setCoverUrl(dataUrl);
                    }
                  }}
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium hover:opacity-80"
                    style={{ borderColor: theme.border, background: theme.surfaceMuted }}
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    换封面
                  </button>
                  {coverUrl && (
                    <button
                      type="button"
                      onClick={() => setCoverUrl(undefined)}
                      className="rounded-lg border px-2 py-1.5 text-[11px] hover:opacity-80"
                      style={{ borderColor: theme.border, color: theme.textMuted }}
                    >
                      重置
                    </button>
                  )}
                </div>
                {!coverUrl && (
                  <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                    {COVER_PALETTES.map((p, idx) => (
                      <button
                        key={p.tag}
                        type="button"
                        title={p.tag}
                        onClick={() => setPaletteIndex(idx)}
                        className="h-5 w-full rounded-md border transition"
                        style={{
                          background: `linear-gradient(135deg, ${p.from}, ${p.to})`,
                          borderColor: paletteIndex === idx ? theme.accent : 'transparent',
                          boxShadow:
                            paletteIndex === idx ? `0 0 0 2px ${theme.accent}` : 'none',
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Form Fields */}
              <div className="flex-1 space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium" style={{ color: theme.textMuted }}>
                    书名
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: theme.textMuted }}>
                      作者
                    </label>
                    <input
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: theme.textMuted }}>
                      书架分组
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium" style={{ color: theme.textMuted }}>
                    简介
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full resize-none rounded-xl border px-3 py-2 text-xs leading-relaxed outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                      className="rounded"
                    />
                    <span>置顶到书架最前</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={finished}
                      onChange={(e) => setFinished(e.target.checked)}
                      className="rounded"
                    />
                    <span>标记为已读完</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Book stats info */}
            <div
              className="grid grid-cols-3 gap-2 rounded-xl p-3 text-center text-xs"
              style={{ background: theme.surfaceMuted }}
            >
              <div>
                <p style={{ color: theme.textMuted }}>章节数</p>
                <p className="mt-0.5 font-semibold">{book.totalChapters} 章</p>
              </div>
              <div>
                <p style={{ color: theme.textMuted }}>总字数</p>
                <p className="mt-0.5 font-semibold">
                  {(book.totalChars / 10000).toFixed(2)} 万字
                </p>
              </div>
              <div>
                <p style={{ color: theme.textMuted }}>已读时长</p>
                <p className="mt-0.5 font-semibold">
                  {Math.max(1, Math.round(book.readSeconds / 60))} 分钟
                </p>
              </div>
            </div>

            {/* TXT re-encoding / re-splitting section */}
            {book.format === 'txt' && (
              <div
                className="space-y-3 rounded-xl border p-3.5 text-xs"
                style={{ borderColor: theme.border }}
              >
                <p className="font-medium">TXT 乱码修复 / 重新分章</p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px]" style={{ color: theme.textMuted }}>
                      字符编码
                    </label>
                    <select
                      value={encoding}
                      onChange={(e) => setEncoding(e.target.value)}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      {ENCODING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px]" style={{ color: theme.textMuted }}>
                      自定义分章正则（可选）
                    </label>
                    <input
                      type="text"
                      value={customSplitRegex}
                      onChange={(e) => setCustomSplitRegex(e.target.value)}
                      placeholder="留空按智能默认分章"
                      className="w-full rounded-lg border px-2.5 py-1.5 font-mono text-xs outline-none"
                      style={{
                        background: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px]" style={{ color: theme.textMuted }}>
                    {reparseMsg || '如正文出现乱码或章节识别不准，可切换编码后重新解析'}
                  </span>
                  <button
                    type="button"
                    onClick={handleReparseTxt}
                    className="flex shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 font-medium hover:opacity-80"
                    style={{
                      borderColor: theme.accent,
                      color: theme.accent,
                      background: theme.accentSoft,
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    重新解析
                  </button>
                </div>
              </div>
            )}
          </div>

          <div
            className="flex items-center justify-between border-t px-5 py-3.5"
            style={{ borderColor: theme.border }}
          >
            <button
              type="button"
              onClick={async () => {
                if (window.confirm(`确定要从书架永久删除《${book.title}》及其所有书签笔记吗？`)) {
                  await onDelete(book.id);
                  onClose();
                }
              }}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
            >
              <Trash2 className="h-4 w-4" />
              删除书籍
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border px-4 py-2 text-xs font-medium hover:opacity-80"
                style={{ borderColor: theme.border }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                style={{ background: theme.accent }}
              >
                保存修改
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
