import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { ReaderThemeConfig } from '../types';
import {
  ALLOWED_GITHUB_OWNER,
  saveStoredSession,
  verifyGitHubToken,
  type GitHubAuthSession,
} from '../utils/githubAuth';

interface AuthGateProps {
  theme: ReaderThemeConfig;
  onAuthenticated: (session: GitHubAuthSession) => void;
  onToggleDarkMode: () => void;
}

const CREATE_TOKEN_URL =
  'https://github.com/settings/personal-access-tokens/new?name=MoYun-Reader&description=MoYun+Reader+Private+Access';

export const AuthGate: React.FC<AuthGateProps> = ({
  theme,
  onAuthenticated,
  onToggleDarkMode,
}) => {
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [remember, setRemember] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVerifying(true);

    const res = await verifyGitHubToken(token, remember);
    setVerifying(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    saveStoredSession(res.session);
    onAuthenticated(res.session);
  };

  return (
    <div
      className="relative flex min-h-screen w-full flex-col items-center justify-center px-4 py-10 transition-colors duration-300"
      style={{ background: theme.bg, color: theme.text }}
    >
      {/* Top-right theme switch */}
      <button
        onClick={onToggleDarkMode}
        title={theme.isDark ? '切换日间护眼' : '切换夜间模式'}
        className="fixed top-4 right-4 flex h-9 w-9 items-center justify-center rounded-xl border transition hover:opacity-80"
        style={{
          background: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        {theme.isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div
        className="animate-fade-up w-full max-w-md overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
        }}
      >
        {/* Top literary header */}
        <div
          className="border-b px-6 pt-7 pb-6 text-center"
          style={{ borderColor: theme.border }}
        >
          <div
            className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md"
            style={{ background: theme.accent, color: '#fff' }}
          >
            <BookOpen className="h-7 w-7" />
          </div>
          <h1
            className="text-xl font-bold tracking-wide"
            style={{
              fontFamily: '"Songti SC", "Noto Serif SC", Georgia, serif',
            }}
          >
            墨韵阅读 · 私人书房
          </h1>
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
            style={{ background: theme.accentSoft, color: theme.accent }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>仅限 GitHub 账号 @{ALLOWED_GITHUB_OWNER} 访问</span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="gh-pat-input"
              className="mb-1.5 flex items-center justify-between text-xs font-medium"
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" style={{ color: theme.accent }} />
                GitHub Personal Access Token
              </span>
              <a
                href={CREATE_TOKEN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] hover:underline"
                style={{ color: theme.accent }}
              >
                去 GitHub 创建
                <ExternalLink className="h-3 w-3" />
              </a>
            </label>

            <div className="relative">
              <input
                id="gh-pat-input"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="github_pat_... 或 ghp_..."
                autoComplete="current-password"
                spellCheck={false}
                required
                className="w-full rounded-xl border py-2.5 pr-10 pl-3.5 font-mono text-xs outline-none transition focus:ring-2"
                style={{
                  background: theme.surfaceMuted,
                  borderColor: error ? '#e11d48' : theme.border,
                  color: theme.text,
                }}
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 hover:opacity-75"
                style={{ color: theme.textMuted }}
                aria-label={showToken ? '隐藏 Token' : '显示 Token'}
              >
                {showToken ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs select-none" style={{ color: theme.textMuted }}>
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="rounded accent-amber-700"
            />
            <span>在此设备记住登录状态（开启后支持断网离线阅读）</span>
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-500">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={verifying || !token.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            style={{ background: theme.accent }}
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在通过 GitHub 验证身份...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                验证身份并进入书房
              </>
            )}
          </button>

          {/* Compact Help Accordion */}
          <div
            className="rounded-xl border text-xs"
            style={{ borderColor: theme.border, background: theme.surfaceMuted }}
          >
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 font-medium"
              style={{ color: theme.textMuted }}
            >
              <span>如何获取最安全的只读 Token？（30 秒完成）</span>
              <span>{showGuide ? '收起' : '展开'}</span>
            </button>

            {showGuide && (
              <ol
                className="list-decimal space-y-1.5 border-t px-7 py-3 text-[11px] leading-relaxed"
                style={{ borderColor: theme.border, color: theme.textMuted }}
              >
                <li>
                  点击上方{' '}
                  <a
                    href={CREATE_TOKEN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                    style={{ color: theme.accent }}
                  >
                    去 GitHub 创建
                  </a>
                  （创建 Fine-grained personal access token）。
                </li>
                <li>
                  <strong>仅用于登录验证时，保持默认「Public repositories (read-only)」、无需勾选任何额外权限</strong>，拉到最底部点击 <em>Generate token</em> 即可。
                </li>
                <li>
                  （可选）如果以后想在「统计与备份」里启用<strong>私有仓库跨设备同步</strong>，再额外给你的私有数据仓库勾选 <em>Contents: Read and write</em> 权限。
                </li>
                <li>
                  Token 仅保存在您本机浏览器用于向 <code className="rounded px-1" style={{ background: theme.surface }}>api.github.com</code> 验证身份，不会发往任何第三方服务器。
                </li>
              </ol>
            )}
          </div>
        </form>
      </div>

      <p
        className="mt-5 max-w-md text-center text-[11px] leading-relaxed"
        style={{ color: theme.textMuted }}
      >
        隐私说明：您上传的小说与笔记完全存储在本地浏览器，不会上传至 GitHub 服务器。
      </p>
    </div>
  );
};
