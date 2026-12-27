import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  NotebookPen,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Book,
  DailyReadingStat,
  Highlight,
  ReaderThemeConfig,
  ReplacementRule,
} from '../types';
import {
  deleteReplacementRule,
  exportMetadataBackup,
  getAllHighlights,
  getAllReplacementRules,
  getAllStats,
  getTodayKey,
  importMetadataBackup,
  saveReplacementRule,
  type BackupPayload,
} from '../utils/storage';
import { generateId } from '../utils/parsers';

interface StatsModalProps {
  open: boolean;
  onClose: () => void;
  books: Book[];
  theme: ReaderThemeConfig;
  onDataChanged: () => Promise<void>;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} 秒`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
}

function computeStreak(stats: DailyReadingStat[]): number {
  const activeDates = new Set(
    stats.filter((s) => s.seconds >= 30).map((s) => s.date)
  );
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (activeDates.has(key)) {
      streak++;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  open,
  onClose,
  books,
  theme,
  onDataChanged,
}) => {
  const [tab, setTab] = useState<'stats' | 'rules' | 'backup'>('stats');
  const [stats, setStats] = useState<DailyReadingStat[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [rules, setRules] = useState<ReplacementRule[]>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const [ruleName, setRuleName] = useState('');
  const [rulePattern, setRulePattern] = useState('');
  const [ruleReplacement, setRuleReplacement] = useState('');
  const [ruleIsRegex, setRuleIsRegex] = useState(false);

  const loadData = async () => {
    const [localSt, localHl, localRl] = await Promise.all([
      getAllStats(),
      getAllHighlights(),
      getAllReplacementRules(),
    ]);
    setStats(localSt.sort((a, b) => a.date.localeCompare(b.date)));
    setHighlights(localHl);
    setRules(localRl);
  };

  useEffect(() => {
    if (open) {
      void loadData();
      setStatusMessage('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const todayKey = getTodayKey();
  const todaySeconds = stats.find((s) => s.date === todayKey)?.seconds || 0;
  const totalSeconds = stats.reduce((sum, s) => sum + s.seconds, 0);
  const streak = computeStreak(stats);
  const finishedCount = books.filter((b) => b.finished).length;

  const last7Days: { label: string; date: string; minutes: number }[] = [];
  const statMap = new Map(stats.map((s) => [s.date, s]));
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    const label = i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`;
    const mins = Math.round((statMap.get(key)?.seconds || 0) / 60);
    last7Days.push({ label, date: key, minutes: mins });
  }
  const maxMins = Math.max(10, ...last7Days.map((d) => d.minutes));

  const primaryBtnStyle = {
    background: theme.isDark ? '#F5F5F7' : '#1D1D1F',
    color: theme.isDark ? '#1D1D1F' : '#FFFFFF',
  };

  const handleExportBackup = async () => {
    const payload = await exportMetadataBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moyun-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('已导出阅读进度、书签、笔记与设置备份文件。');
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      const res = await importMetadataBackup(payload);
      await onDataChanged();
      await loadData();
      setStatusMessage(`已恢复 ${res.restoredItems} 条阅读记录。`);
    } catch {
      setStatusMessage('备份文件格式无效，请检查后重试。');
    }
  };

  const handleExportAllNotesMarkdown = () => {
    if (highlights.length === 0) {
      setStatusMessage('当前还没有任何划线或读书笔记。');
      return;
    }
    const bookMap = new Map(books.map((b) => [b.id, b]));
    const grouped = new Map<string, Highlight[]>();
    for (const h of highlights) {
      const arr = grouped.get(h.bookId) || [];
      arr.push(h);
      grouped.set(h.bookId, arr);
    }

    const mdLines: string[] = [
      `# 墨韵书房 · 读书笔记合集`,
      `> 导出时间：${new Date().toLocaleString('zh-CN')}`,
      '',
    ];

    for (const [bookId, list] of grouped.entries()) {
      const book = bookMap.get(bookId);
      mdLines.push(
        `## 《${book?.title || '未知书籍'}》${book ? ` — ${book.author}` : ''}`
      );
      mdLines.push('');
      for (const h of list) {
        mdLines.push(`### ${h.chapterTitle}`);
        mdLines.push(`> ${h.text}`);
        if (h.note) {
          mdLines.push('');
          mdLines.push(`**批注**：${h.note}`);
        }
        mdLines.push('');
      }
    }

    const blob = new Blob([mdLines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moyun-notes-${todayKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`已导出共 ${highlights.length} 条划线与批注。`);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    const newRule: ReplacementRule = {
      id: generateId('rule'),
      name: ruleName.trim() || `规则：${rulePattern.slice(0, 12)}`,
      pattern: rulePattern,
      replacement: ruleReplacement,
      isRegex: ruleIsRegex,
      enabled: true,
    };
    await saveReplacementRule(newRule);
    setRuleName('');
    setRulePattern('');
    setRuleReplacement('');
    setRuleIsRegex(false);
    await loadData();
    await onDataChanged();
  };

  return (
    <div
      className="apple-glass animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      onClick={onClose}
    >
      <div
        className={`animate-fade-up w-full max-w-2xl overflow-hidden rounded-[28px] ${
          theme.isDark ? 'editorial-card-dark' : 'editorial-card'
        }`}
        style={{
          background: theme.surface,
          border: `0.5px solid ${theme.border}`,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div>
            <h2
              className="text-lg font-semibold tracking-tight"
              style={{
                fontFamily: '"Noto Serif SC", "Songti SC", Georgia, serif',
              }}
            >
              阅读洞察与工具
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: theme.textMuted }}>
              全部书籍与笔记安全保存在本地浏览器中
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: theme.textMuted }}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Minimal Segmented Tabs */}
        <div className="px-6 pb-4">
          <div
            className="inline-flex rounded-full p-1 text-xs"
            style={{ background: theme.surfaceMuted }}
          >
            {[
              { id: 'stats', label: '阅读统计' },
              { id: 'rules', label: `净化替换 (${rules.length})` },
              { id: 'backup', label: '导出与备份' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className="rounded-full px-4 py-1.5 font-medium transition"
                style={{
                  background: tab === t.id ? theme.surface : 'transparent',
                  color: tab === t.id ? theme.text : theme.textMuted,
                  boxShadow:
                    tab === t.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[68vh] overflow-y-auto px-6 pb-7">
          {tab === 'stats' && (
            <div className="space-y-6">
              {/* Apple Health-style clean metric grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: '今日阅读', value: formatDuration(todaySeconds) },
                  { label: '连续天数', value: `${streak} 天` },
                  { label: '藏书 / 读完', value: `${books.length} / ${finishedCount}` },
                  { label: '划线与批注', value: `${highlights.length} 条` },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-2xl p-4"
                    style={{ background: theme.surfaceMuted }}
                  >
                    <p
                      className="text-[11px]"
                      style={{ color: theme.textMuted }}
                    >
                      {m.label}
                    </p>
                    <p className="tabular-nums mt-2 text-lg font-semibold tracking-tight">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Clean 7-day bar visualization */}
              <div
                className="rounded-2xl p-5"
                style={{ background: theme.surfaceMuted }}
              >
                <div className="mb-5 flex items-baseline justify-between">
                  <p className="text-xs font-medium">近 7 天阅读时长</p>
                  <span
                    className="tabular-nums text-[11px]"
                    style={{ color: theme.textMuted }}
                  >
                    累计 {formatDuration(totalSeconds)}
                  </span>
                </div>
                <div className="flex h-36 items-end justify-between gap-2.5">
                  {last7Days.map((day) => {
                    const pct = Math.max(
                      8,
                      Math.round((day.minutes / maxMins) * 100)
                    );
                    return (
                      <div
                        key={day.date}
                        className="flex flex-1 flex-col items-center gap-2"
                      >
                        <span
                          className="tabular-nums text-[10px]"
                          style={{ color: theme.textMuted }}
                        >
                          {day.minutes > 0 ? `${day.minutes}m` : ''}
                        </span>
                        <div className="flex h-24 w-full max-w-[30px] items-end rounded-full bg-black/[0.04] p-0.5 dark:bg-white/[0.05]">
                          <div
                            className="w-full rounded-full transition-all duration-500"
                            style={{
                              height: `${day.minutes > 0 ? pct : 8}%`,
                              background:
                                day.minutes > 0 ? theme.accent : theme.border,
                            }}
                          />
                        </div>
                        <span
                          className="text-[11px]"
                          style={{ color: theme.textMuted }}
                        >
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-4 text-xs">
              <p className="leading-relaxed" style={{ color: theme.textMuted }}>
                自定义正文净化规则，实时去除盗版广告、网址水印或统一替换错别字，不影响原文件。
              </p>

              <form
                onSubmit={handleAddRule}
                className="space-y-2.5 rounded-2xl p-4"
                style={{ background: theme.surfaceMuted }}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="规则名称（如：去除网址）"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    className="rounded-xl px-3.5 py-2 text-xs outline-none"
                    style={{ background: theme.surface, color: theme.text }}
                  />
                  <input
                    type="text"
                    placeholder="匹配内容或正则 *"
                    value={rulePattern}
                    onChange={(e) => setRulePattern(e.target.value)}
                    required
                    className="rounded-xl px-3.5 py-2 font-mono text-xs outline-none"
                    style={{ background: theme.surface, color: theme.text }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    placeholder="替换为（留空表示删除）"
                    value={ruleReplacement}
                    onChange={(e) => setRuleReplacement(e.target.value)}
                    className="min-w-[180px] flex-1 rounded-xl px-3.5 py-2 text-xs outline-none"
                    style={{ background: theme.surface, color: theme.text }}
                  />
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={ruleIsRegex}
                      onChange={(e) => setRuleIsRegex(e.target.checked)}
                    />
                    <span>正则</span>
                  </label>
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-full px-4 py-2 font-medium transition hover:opacity-90"
                    style={primaryBtnStyle}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {rules.length === 0 ? (
                  <p
                    className="py-8 text-center"
                    style={{ color: theme.textMuted }}
                  >
                    暂无净化规则
                  </p>
                ) : (
                  rules.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
                      style={{ background: theme.surfaceMuted }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{r.name}</p>
                        <p
                          className="mt-0.5 truncate font-mono text-[11px]"
                          style={{ color: theme.textMuted }}
                        >
                          {r.pattern} → {r.replacement || '（删除）'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={r.enabled}
                          onChange={async (e) => {
                            const updated = { ...r, enabled: e.target.checked };
                            await saveReplacementRule(updated);
                            await loadData();
                            await onDataChanged();
                          }}
                        />
                        <button
                          onClick={async () => {
                            await deleteReplacementRule(r.id);
                            await loadData();
                            await onDataChanged();
                          }}
                          className="rounded-full p-1.5 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'backup' && (
            <div className="space-y-4 text-xs">
              <div
                className="rounded-2xl p-5"
                style={{ background: theme.surfaceMuted }}
              >
                <h3 className="text-sm font-semibold">导出全书库读书笔记</h3>
                <p
                  className="mt-1 leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  将你在所有书籍中的划线与想法批注导出为 Markdown 文档，方便整理归档。
                </p>
                <button
                  onClick={handleExportAllNotesMarkdown}
                  className="mt-4 flex items-center gap-1.5 rounded-full px-5 py-2.5 font-medium transition hover:opacity-90"
                  style={primaryBtnStyle}
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  导出 Markdown 笔记（{highlights.length} 条）
                </button>
              </div>

              <div
                className="rounded-2xl p-5"
                style={{ background: theme.surfaceMuted }}
              >
                <h3 className="text-sm font-semibold">本地 JSON 归档与恢复</h3>
                <p
                  className="mt-1 leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  支持随时导出或导入阅读进度、书签、划线笔记、净化规则与排版设置的本地 JSON 备份。
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    onClick={handleExportBackup}
                    className="flex items-center gap-1.5 rounded-full px-4 py-2 font-medium transition hover:opacity-80"
                    style={{ background: theme.surface, color: theme.text }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出备份
                  </button>
                  <button
                    onClick={() => restoreInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-full px-4 py-2 font-medium transition hover:opacity-80"
                    style={{ background: theme.surface, color: theme.text }}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    从文件恢复
                  </button>
                  <input
                    ref={restoreInputRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleRestoreBackup(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {statusMessage && (
                <div
                  className="rounded-2xl px-4 py-3 text-xs"
                  style={{ background: theme.accentSoft, color: theme.text }}
                >
                  {statusMessage}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
