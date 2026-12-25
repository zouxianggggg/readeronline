import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  CloudDownload,
  CloudUpload,
  Download,
  Flame,
  Loader2,
  NotebookPen,
  Plus,
  Sparkles,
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
import {
  loadSyncConfig,
  pullBackupFromGitHubRepo,
  pushBackupToGitHubRepo,
  saveSyncConfig,
  type GitHubAuthSession,
  type GitHubSyncConfig,
} from '../utils/githubAuth';
import { generateId } from '../utils/parsers';

interface StatsModalProps {
  open: boolean;
  onClose: () => void;
  books: Book[];
  theme: ReaderThemeConfig;
  authSession: GitHubAuthSession;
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
  authSession,
  onDataChanged,
}) => {
  const [tab, setTab] = useState<'stats' | 'backup' | 'rules'>('stats');
  const [stats, setStats] = useState<DailyReadingStat[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [rules, setRules] = useState<ReplacementRule[]>([]);
  const [statusMessage, setStatusMessage] = useState('');
  const [syncConfig, setSyncConfig] = useState<GitHubSyncConfig>(() => loadSyncConfig());
  const [syncBusy, setSyncBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  // New rule inputs
  const [ruleName, setRuleName] = useState('');
  const [rulePattern, setRulePattern] = useState('');
  const [ruleReplacement, setRuleReplacement] = useState('');
  const [ruleIsRegex, setRuleIsRegex] = useState(false);

  const loadData = async () => {
    const [st, hl, rl] = await Promise.all([
      getAllStats(),
      getAllHighlights(),
      getAllReplacementRules(),
    ]);
    setStats(st);
    setHighlights(hl);
    setRules(rl);
  };

  useEffect(() => {
    if (open) {
      void loadData();
      setStatusMessage('');
    }
  }, [open]);

  if (!open) return null;

  const todayKey = getTodayKey();
  const todaySeconds = stats.find((s) => s.date === todayKey)?.seconds || 0;
  const totalSeconds = stats.reduce((sum, s) => sum + s.seconds, 0);
  const streak = computeStreak(stats);
  const finishedCount = books.filter((b) => b.finished).length;

  // Build last 7 days chart
  const last7Days: { label: string; date: string; minutes: number }[] = [];
  const statMap = new Map(stats.map((s) => [s.date, s]));
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const label = i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`;
    const mins = Math.round((statMap.get(key)?.seconds || 0) / 60);
    last7Days.push({ label, date: key, minutes: mins });
  }
  const maxMins = Math.max(10, ...last7Days.map((d) => d.minutes));

  const handleExportBackup = async () => {
    const payload = await exportMetadataBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moyun-reader-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('已导出阅读进度、书签、划线笔记、阅读统计与排版设置备份。');
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      const res = await importMetadataBackup(payload);
      await onDataChanged();
      await loadData();
      setStatusMessage(`恢复成功！共同步 ${res.restoredItems} 条书签/笔记/进度记录。`);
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
      `# 墨韵阅读 · 读书笔记合集`,
      `> 导出时间：${new Date().toLocaleString('zh-CN')}`,
      '',
    ];

    for (const [bookId, list] of grouped.entries()) {
      const book = bookMap.get(bookId);
      mdLines.push(`## 《${book?.title || '未知书籍'}》${book ? ` — ${book.author}` : ''}`);
      mdLines.push('');
      for (const h of list) {
        mdLines.push(`### ${h.chapterTitle}`);
        mdLines.push(`> ${h.text}`);
        if (h.note) {
          mdLines.push('');
          mdLines.push(`**想法批注**：${h.note}`);
        }
        mdLines.push('');
      }
    }

    const blob = new Blob([mdLines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `moyun-notes-${todayKey}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`已导出共 ${highlights.length} 条划线与批注为 Markdown 文档。`);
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
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-fade-up w-full max-w-2xl overflow-hidden rounded-2xl border shadow-2xl"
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
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" style={{ color: theme.accent }} />
            <h2 className="text-base font-semibold">阅读统计 · 净化规则 · 数据备份</h2>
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
          className="flex gap-1 border-b px-5 pt-2"
          style={{ borderColor: theme.border }}
        >
          {[
            { id: 'stats', label: '阅读仪表盘' },
            { id: 'rules', label: `内容净化 (${rules.length})` },
            { id: 'backup', label: '备份与导出' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className="border-b-2 px-3.5 py-2.5 text-xs font-medium transition"
              style={{
                borderColor: tab === t.id ? theme.accent : 'transparent',
                color: tab === t.id ? theme.accent : theme.textMuted,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          {tab === 'stats' && (
            <div className="space-y-5">
              {/* Summary metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div
                  className="rounded-xl p-3.5"
                  style={{ background: theme.surfaceMuted }}
                >
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                    <Clock className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                    今日阅读
                  </div>
                  <p className="mt-1.5 text-lg font-semibold">
                    {formatDuration(todaySeconds)}
                  </p>
                </div>
                <div
                  className="rounded-xl p-3.5"
                  style={{ background: theme.surfaceMuted }}
                >
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                    <Flame className="h-3.5 w-3.5 text-amber-500" />
                    连续阅读
                  </div>
                  <p className="mt-1.5 text-lg font-semibold">{streak} 天</p>
                </div>
                <div
                  className="rounded-xl p-3.5"
                  style={{ background: theme.surfaceMuted }}
                >
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                    <BookOpen className="h-3.5 w-3.5 text-emerald-500" />
                    藏书 / 读完
                  </div>
                  <p className="mt-1.5 text-lg font-semibold">
                    {books.length} / {finishedCount}
                  </p>
                </div>
                <div
                  className="rounded-xl p-3.5"
                  style={{ background: theme.surfaceMuted }}
                >
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                    <NotebookPen className="h-3.5 w-3.5 text-sky-500" />
                    划线与笔记
                  </div>
                  <p className="mt-1.5 text-lg font-semibold">{highlights.length} 条</p>
                </div>
              </div>

              {/* 7-day chart */}
              <div
                className="rounded-2xl border p-4"
                style={{ borderColor: theme.border }}
              >
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-xs font-semibold">近 7 天阅读时长（分钟）</p>
                  <span className="text-[11px]" style={{ color: theme.textMuted }}>
                    累计总计：{formatDuration(totalSeconds)}
                  </span>
                </div>
                <div className="flex h-36 items-end justify-between gap-2 pt-4">
                  {last7Days.map((day) => {
                    const pct = Math.max(6, Math.round((day.minutes / maxMins) * 100));
                    return (
                      <div
                        key={day.date}
                        className="flex flex-1 flex-col items-center gap-1.5"
                      >
                        <span
                          className="text-[10px]"
                          style={{ color: theme.textMuted }}
                        >
                          {day.minutes > 0 ? `${day.minutes}m` : ''}
                        </span>
                        <div className="flex h-24 w-full max-w-[36px] items-end rounded-lg bg-black/5 p-0.5 dark:bg-white/5">
                          <div
                            className="w-full rounded-md transition-all duration-500"
                            style={{
                              height: `${day.minutes > 0 ? pct : 6}%`,
                              background:
                                day.minutes > 0 ? theme.accent : theme.border,
                              opacity: day.minutes > 0 ? 0.9 : 0.45,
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
            <div className="space-y-4">
              <div
                className="rounded-xl p-3 text-xs leading-relaxed"
                style={{ background: theme.surfaceMuted, color: theme.textMuted }}
              >
                <div className="mb-1 flex items-center gap-1.5 font-medium" style={{ color: theme.text }}>
                  <Sparkles className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                  全局正文净化替换（参考开源阅读 Legado）
                </div>
                自动屏蔽 TXT 小说中的盗版广告、网址水印、多余符号，或统一替换人名/错别字。实时生效，不破坏原始文件。
              </div>

              <form onSubmit={handleAddRule} className="space-y-2.5 rounded-xl border p-3.5 text-xs" style={{ borderColor: theme.border }}>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="规则名称（如：去广告水印）"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    className="rounded-lg border px-3 py-2 outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                  <input
                    type="text"
                    placeholder="要替换的内容 / 正则表达式 *"
                    value={rulePattern}
                    onChange={(e) => setRulePattern(e.target.value)}
                    required
                    className="rounded-lg border px-3 py-2 font-mono outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="替换为（留空表示直接删除）"
                    value={ruleReplacement}
                    onChange={(e) => setRuleReplacement(e.target.value)}
                    className="min-w-[180px] flex-1 rounded-lg border px-3 py-2 outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                  <label className="flex cursor-pointer items-center gap-1.5 px-1">
                    <input
                      type="checkbox"
                      checked={ruleIsRegex}
                      onChange={(e) => setRuleIsRegex(e.target.checked)}
                    />
                    <span>正则模式</span>
                  </label>
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-lg px-3.5 py-2 font-medium text-white hover:opacity-90"
                    style={{ background: theme.accent }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加规则
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {rules.length === 0 ? (
                  <p className="py-6 text-center text-xs" style={{ color: theme.textMuted }}>
                    暂无净化规则。例如可添加正则 <code className="rounded px-1 py-0.5" style={{ background: theme.surfaceMuted }}>https?://\S+</code> 一键去除正文网址。
                  </p>
                ) : (
                  rules.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs"
                      style={{ borderColor: theme.border }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{r.name}</span>
                          {r.isRegex && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px]"
                              style={{ background: theme.accentSoft, color: theme.accent }}
                            >
                              正则
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[11px]" style={{ color: theme.textMuted }}>
                          {r.pattern} → {r.replacement || '（删除）'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={r.enabled}
                          onChange={async (e) => {
                            await saveReplacementRule({ ...r, enabled: e.target.checked });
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
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-500/10"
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
              {/* Optional GitHub Private Repo Sync */}
              <div
                className="rounded-2xl border p-4"
                style={{ borderColor: theme.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">GitHub 私有仓库跨设备云同步（可选）</h3>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                    style={{ background: theme.accentSoft, color: theme.accent }}
                  >
                    @{authSession.login}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed" style={{ color: theme.textMuted }}>
                  可将阅读进度、书签、划线笔记、阅读统计与排版设置同步到你自己的<strong>私有 GitHub 仓库</strong>（不含小说本体）。需为当前登录 Token 授予目标仓库的 <code>Contents: Read and write</code> 权限。
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={syncConfig.repo}
                    onChange={(e) => {
                      const next = { ...syncConfig, repo: e.target.value };
                      setSyncConfig(next);
                      saveSyncConfig(next);
                    }}
                    placeholder="owner/private-repo"
                    className="rounded-xl border px-3 py-2 font-mono text-xs outline-none sm:col-span-2"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                  <input
                    type="text"
                    value={syncConfig.filePath}
                    onChange={(e) => {
                      const next = { ...syncConfig, filePath: e.target.value };
                      setSyncConfig(next);
                      saveSyncConfig(next);
                    }}
                    placeholder="moyun-backup.json"
                    className="rounded-xl border px-3 py-2 font-mono text-xs outline-none"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    disabled={syncBusy}
                    onClick={async () => {
                      setSyncBusy(true);
                      setStatusMessage('');
                      const payload = await exportMetadataBackup();
                      const res = await pushBackupToGitHubRepo(
                        authSession.token,
                        syncConfig.repo,
                        syncConfig.filePath,
                        JSON.stringify(payload, null, 2)
                      );
                      setSyncBusy(false);
                      if (res.ok) {
                        const next = { ...syncConfig, lastSyncedAt: Date.now() };
                        setSyncConfig(next);
                        saveSyncConfig(next);
                        setStatusMessage(`已成功上传同步到私有仓库 ${syncConfig.repo}/${syncConfig.filePath}。`);
                      } else {
                        setStatusMessage(res.message);
                      }
                    }}
                    className="flex items-center gap-1.5 rounded-xl px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-50"
                    style={{ background: theme.accent }}
                  >
                    {syncBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CloudUpload className="h-4 w-4" />
                    )}
                    上传至私有仓库
                  </button>

                  <button
                    disabled={syncBusy}
                    onClick={async () => {
                      setSyncBusy(true);
                      setStatusMessage('');
                      const res = await pullBackupFromGitHubRepo(
                        authSession.token,
                        syncConfig.repo,
                        syncConfig.filePath
                      );
                      if (!res.ok) {
                        setSyncBusy(false);
                        setStatusMessage(res.message);
                        return;
                      }
                      try {
                        const parsed = JSON.parse(res.content) as BackupPayload;
                        const imported = await importMetadataBackup(parsed);
                        await onDataChanged();
                        await loadData();
                        setStatusMessage(
                          `已从私有仓库拉取并恢复 ${imported.restoredItems} 条进度/书签/笔记记录。`
                        );
                      } catch {
                        setStatusMessage('云端备份文件 JSON 格式无效。');
                      }
                      setSyncBusy(false);
                    }}
                    className="flex items-center gap-1.5 rounded-xl border px-4 py-2 font-medium hover:opacity-80 disabled:opacity-50"
                    style={{ borderColor: theme.border, background: theme.surfaceMuted }}
                  >
                    <CloudDownload className="h-4 w-4" />
                    从私有仓库拉取恢复
                  </button>

                  {syncConfig.lastSyncedAt && (
                    <span className="text-[11px]" style={{ color: theme.textMuted }}>
                      上次同步：{new Date(syncConfig.lastSyncedAt).toLocaleString('zh-CN')}
                    </span>
                  )}
                </div>
              </div>

              <div
                className="rounded-2xl border p-4"
                style={{ borderColor: theme.border }}
              >
                <h3 className="text-sm font-semibold">本地 JSON 备份与恢复</h3>
                <p className="mt-1 leading-relaxed" style={{ color: theme.textMuted }}>
                  备份包含所有书籍的阅读进度、书签、划线批注、每日阅读统计、净化规则与阅读器排版偏好设置（不含原始小说大文件，轻巧便携）。
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button
                    onClick={handleExportBackup}
                    className="flex items-center gap-1.5 rounded-xl px-4 py-2 font-medium text-white hover:opacity-90"
                    style={{ background: theme.accent }}
                  >
                    <Download className="h-4 w-4" />
                    导出备份 (.json)
                  </button>
                  <button
                    onClick={() => restoreInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-xl border px-4 py-2 font-medium hover:opacity-80"
                    style={{ borderColor: theme.border, background: theme.surfaceMuted }}
                  >
                    <Upload className="h-4 w-4" />
                    从备份恢复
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

              <div
                className="rounded-2xl border p-4"
                style={{ borderColor: theme.border }}
              >
                <h3 className="text-sm font-semibold">导出全书库读书笔记</h3>
                <p className="mt-1 leading-relaxed" style={{ color: theme.textMuted }}>
                  将您在所有书籍中的精选划线与想法批注导出为整洁的 Markdown 文档，方便同步至 Notion / Obsidian 等笔记软件。
                </p>
                <button
                  onClick={handleExportAllNotesMarkdown}
                  className="mt-3.5 flex items-center gap-1.5 rounded-xl border px-4 py-2 font-medium hover:opacity-80"
                  style={{
                    borderColor: theme.accent,
                    color: theme.accent,
                    background: theme.accentSoft,
                  }}
                >
                  <NotebookPen className="h-4 w-4" />
                  导出 Markdown 读书笔记（{highlights.length} 条）
                </button>
              </div>

              {statusMessage && (
                <div
                  className="rounded-xl px-3.5 py-2.5 text-xs"
                  style={{ background: theme.accentSoft, color: theme.accent }}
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
