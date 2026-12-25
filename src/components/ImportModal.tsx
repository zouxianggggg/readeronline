import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  FolderPlus,
  Loader2,
  SlidersHorizontal,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type { Book, BookContentRecord, ReaderThemeConfig } from '../types';
import { ENCODING_OPTIONS, parseUploadedFile } from '../utils/parsers';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  categories: string[];
  defaultCategory: string;
  theme: ReaderThemeConfig;
  onImported: (items: { book: Book; content: BookContentRecord }[]) => Promise<void>;
}

interface ImportTaskResult {
  fileName: string;
  status: 'pending' | 'parsing' | 'done' | 'error';
  detail?: string;
}

const REGEX_PRESETS = [
  { label: '默认智能识别（中英文主流章节）', value: '' },
  { label: '仅“第X章”', value: '^第[零一二三四五六七八九十百千万0-9]+章' },
  { label: '数字编号（如 001 标题）', value: '^[0-9]{1,4}[、.\\s]+' },
  { label: '英文 Chapter', value: '^Chapter\\s+[0-9IVXLC]+' },
];

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  onClose,
  categories,
  defaultCategory,
  theme,
  onImported,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedCategory, setSelectedCategory] = useState(
    defaultCategory && defaultCategory !== '全部' ? defaultCategory : categories[0] || '默认书架'
  );
  const [encoding, setEncoding] = useState('auto');
  const [customRegex, setCustomRegex] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [tasks, setTasks] = useState<ImportTaskResult[]>([]);

  if (!open) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) =>
      /\.(txt|epub|md|markdown|html|htm)$/i.test(f.name)
    );
    if (files.length === 0) {
      setTasks([
        {
          fileName: '未检测到支持的格式',
          status: 'error',
          detail: '支持 .txt / .epub / .md / .html 文件',
        },
      ]);
      return;
    }

    setImporting(true);
    const initialTasks: ImportTaskResult[] = files.map((f) => ({
      fileName: f.name,
      status: 'pending',
    }));
    setTasks(initialTasks);

    const parsedItems: { book: Book; content: BookContentRecord }[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setTasks((prev) =>
        prev.map((t, idx) => (idx === i ? { ...t, status: 'parsing' } : t))
      );

      try {
        const res = await parseUploadedFile(file, {
          encoding,
          customSplitRegex: customRegex.trim() || undefined,
          category: selectedCategory,
        });
        parsedItems.push(res);
        setTasks((prev) =>
          prev.map((t, idx) =>
            idx === i
              ? {
                  ...t,
                  status: 'done',
                  detail: `${res.book.totalChapters} 章 · ${(
                    res.book.totalChars / 10000
                  ).toFixed(1)} 万字${
                    res.book.encoding ? ` · ${res.book.encoding.toUpperCase()}` : ''
                  }`,
                }
              : t
          )
        );
      } catch (err) {
        setTasks((prev) =>
          prev.map((t, idx) =>
            idx === i
              ? {
                  ...t,
                  status: 'error',
                  detail: err instanceof Error ? err.message : '解析失败',
                }
              : t
          )
        );
      }
    }

    if (parsedItems.length > 0) {
      await onImported(parsedItems);
    }
    setImporting(false);
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={() => !importing && onClose()}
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
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: theme.border }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              <Upload className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold">导入本地小说</h2>
              <p className="text-xs" style={{ color: theme.textMuted }}>
                文件完全保存在您的浏览器本地，隐私安全，支持离线阅读
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={importing}
            className="rounded-lg p-1.5 transition hover:opacity-75 disabled:opacity-40"
            style={{ color: theme.textMuted }}
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => !importing && inputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition"
            style={{
              borderColor: isDragging ? theme.accent : theme.border,
              background: isDragging ? theme.accentSoft : theme.surfaceMuted,
            }}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".txt,.epub,.md,.markdown,.html,.htm"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void processFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <div
              className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ background: theme.surface, color: theme.accent }}
            >
              <FileText className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium">
              点击选择文件，或将小说文件拖拽到此处
            </p>
            <p className="mt-1.5 text-xs" style={{ color: theme.textMuted }}>
              支持批量上传 <strong className="font-semibold">TXT · EPUB · Markdown · HTML</strong>
            </p>
            <p className="mt-1 text-[11px]" style={{ color: theme.textMuted }}>
              自动识别 UTF-8 / GBK / GB18030 编码，智能提取章节目录与 EPUB 封面
            </p>
          </div>

          {/* Shelf category selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              <FolderPlus className="h-4 w-4" style={{ color: theme.accent }} />
              导入至书架分组
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-lg border px-3 py-1.5 text-xs outline-none"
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

          {/* Advanced parsing options */}
          <div
            className="rounded-xl border"
            style={{ borderColor: theme.border }}
          >
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium"
              style={{ color: theme.textMuted }}
            >
              <span className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                TXT 高级解析设置（编码 / 自定义分章正则）
              </span>
              <span>{showAdvanced ? '收起' : '展开'}</span>
            </button>

            {showAdvanced && (
              <div
                className="space-y-3 border-t px-3.5 py-3 text-xs"
                style={{ borderColor: theme.border }}
              >
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: theme.textMuted }}>文本编码</span>
                  <select
                    value={encoding}
                    onChange={(e) => setEncoding(e.target.value)}
                    className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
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

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span style={{ color: theme.textMuted }}>
                      自定义章节识别正则（留空使用智能默认）
                    </span>
                  </div>
                  <input
                    type="text"
                    value={customRegex}
                    onChange={(e) => setCustomRegex(e.target.value)}
                    placeholder="例如：^第[零一二三四五六七八九十百千万0-9]+章"
                    className="w-full rounded-lg border px-3 py-1.5 font-mono text-xs outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {REGEX_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setCustomRegex(p.value)}
                        className="rounded-md border px-2 py-0.5 text-[11px] transition hover:opacity-80"
                        style={{
                          borderColor:
                            customRegex === p.value ? theme.accent : theme.border,
                          background:
                            customRegex === p.value
                              ? theme.accentSoft
                              : 'transparent',
                          color:
                            customRegex === p.value ? theme.accent : theme.textMuted,
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Import progress list */}
          {tasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium" style={{ color: theme.textMuted }}>
                导入进度
              </p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {tasks.map((task, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-xs"
                    style={{ background: theme.surfaceMuted }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{task.fileName}</p>
                      {task.detail && (
                        <p
                          className="truncate text-[11px]"
                          style={{
                            color:
                              task.status === 'error' ? '#d94848' : theme.textMuted,
                          }}
                        >
                          {task.detail}
                        </p>
                      )}
                    </div>
                    {task.status === 'parsing' && (
                      <Loader2
                        className="h-4 w-4 shrink-0 animate-spin"
                        style={{ color: theme.accent }}
                      />
                    )}
                    {task.status === 'done' && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    )}
                    {task.status === 'error' && (
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2.5 border-t px-5 py-3.5"
          style={{ borderColor: theme.border }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            className="rounded-xl px-4 py-2 text-xs font-medium transition hover:opacity-80 disabled:opacity-40"
            style={{
              background: theme.accent,
              color: '#fff',
            }}
          >
            {tasks.some((t) => t.status === 'done') ? '完成并返回书架' : '关闭'}
          </button>
        </div>
      </div>
    </div>
  );
};
