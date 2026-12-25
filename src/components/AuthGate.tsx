import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { ReaderThemeConfig } from '../types';
import {
  getLockoutRemainingSeconds,
  verifyLocalLogin,
  type LocalAuthSession,
} from '../utils/localAuth';

interface AuthGateProps {
  theme: ReaderThemeConfig;
  onAuthenticated: (session: LocalAuthSession) => void;
  onToggleDarkMode: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  theme,
  onAuthenticated,
  onToggleDarkMode,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(() =>
    getLockoutRemainingSeconds()
  );

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = setInterval(() => {
      const rem = getLockoutRemainingSeconds();
      setLockSeconds(rem);
      if (rem <= 0) setError(null);
    }, 1000);
    return () => clearInterval(t);
  }, [lockSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockSeconds > 0) return;
    setError(null);
    setVerifying(true);

    const res = await verifyLocalLogin(username, password, remember);
    setVerifying(false);

    if (!res.ok) {
      setError(res.message);
      if (res.lockedSeconds) setLockSeconds(res.lockedSeconds);
      return;
    }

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
        {theme.isDark ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>

      <div
        className="animate-fade-up w-full max-w-sm overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          background: theme.surface,
          borderColor: theme.border,
        }}
      >
        {/* Brand Header */}
        <div
          className="border-b px-6 pt-8 pb-6 text-center"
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
          <div
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
            style={{ background: theme.accentSoft, color: theme.accent }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>私人访问 · 请验证身份</span>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <label
              htmlFor="moyun-username"
              className="mb-1.5 block text-xs font-medium"
              style={{ color: theme.textMuted }}
            >
              账号
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                style={{ color: theme.textMuted }}
              />
              <input
                id="moyun-username"
                name="username"
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="请输入私人账号"
                required
                className="w-full rounded-xl border py-2.5 pr-3.5 pl-9 text-sm outline-none transition focus:ring-2"
                style={{
                  background: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="moyun-password"
              className="mb-1.5 block text-xs font-medium"
              style={{ color: theme.textMuted }}
            >
              密码
            </label>
            <div className="relative">
              <KeyRound
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                style={{ color: theme.textMuted }}
              />
              <input
                id="moyun-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="请输入访问密码"
                required
                className="w-full rounded-xl border py-2.5 pr-10 pl-9 text-sm outline-none transition focus:ring-2"
                style={{
                  background: theme.surfaceMuted,
                  borderColor: error ? '#e11d48' : theme.border,
                  color: theme.text,
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 hover:opacity-75"
                style={{ color: theme.textMuted }}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <label
            className="flex cursor-pointer items-center gap-2 text-xs select-none"
            style={{ color: theme.textMuted }}
          >
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="rounded accent-amber-700"
            />
            <span>在此设备保持登录（支持离线阅读）</span>
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-500">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="leading-relaxed">{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={verifying || lockSeconds > 0 || !username.trim() || !password}
            className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            style={{ background: theme.accent }}
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在本地加密验证...
              </>
            ) : lockSeconds > 0 ? (
              <>已临时锁定（{lockSeconds}s）</>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                登录进入书房
              </>
            )}
          </button>
        </form>
      </div>

      <p
        className="mt-5 max-w-sm text-center text-[11px] leading-relaxed"
        style={{ color: theme.textMuted }}
      >
        所有小说、进度与鉴权校验均在您设备本地完成，不上传任何服务器。
      </p>
    </div>
  );
};
