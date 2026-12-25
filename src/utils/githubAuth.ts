export const ALLOWED_GITHUB_OWNER = 'zouxianggggg';

export interface GitHubAuthSession {
  token: string;
  login: string;
  name: string;
  avatarUrl: string;
  verifiedAt: number;
  remember: boolean;
}

export interface GitHubSyncConfig {
  repo: string; // e.g. "zouxianggggg/reader-sync"
  filePath: string; // default "moyun-backup.json"
  lastSyncedAt?: number;
}

const AUTH_LOCAL_KEY = 'moyun-gh-auth-v1';
const AUTH_SESSION_KEY = 'moyun-gh-auth-session-v1';
const SYNC_CONFIG_KEY = 'moyun-gh-sync-config-v1';

export function loadStoredSession(): GitHubAuthSession | null {
  try {
    const raw =
      localStorage.getItem(AUTH_LOCAL_KEY) ||
      sessionStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitHubAuthSession;
    if (
      !parsed?.token ||
      !parsed?.login ||
      parsed.login.toLowerCase() !== ALLOWED_GITHUB_OWNER.toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: GitHubAuthSession): void {
  clearStoredSession();
  const raw = JSON.stringify(session);
  try {
    if (session.remember) {
      localStorage.setItem(AUTH_LOCAL_KEY, raw);
    } else {
      sessionStorage.setItem(AUTH_SESSION_KEY, raw);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(AUTH_LOCAL_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadSyncConfig(): GitHubSyncConfig {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GitHubSyncConfig;
      if (parsed.repo !== undefined) {
        return {
          repo: parsed.repo,
          filePath: parsed.filePath || 'moyun-backup.json',
          lastSyncedAt: parsed.lastSyncedAt,
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    repo: `${ALLOWED_GITHUB_OWNER}/reader-sync-data`,
    filePath: 'moyun-backup.json',
  };
}

export function saveSyncConfig(config: GitHubSyncConfig): void {
  try {
    localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export type VerifyResult =
  | { ok: true; session: GitHubAuthSession }
  | { ok: false; code: 'INVALID_TOKEN' | 'WRONG_USER' | 'NETWORK_ERROR'; message: string };

export async function verifyGitHubToken(
  rawToken: string,
  remember: boolean
): Promise<VerifyResult> {
  const token = rawToken.trim();
  if (!token) {
    return {
      ok: false,
      code: 'INVALID_TOKEN',
      message: '请输入 GitHub Personal Access Token',
    };
  }

  try {
    const res = await fetch('https://api.github.com/user', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (res.status === 401) {
      return {
        ok: false,
        code: 'INVALID_TOKEN',
        message: 'Token 无效或已过期，请检查后重新输入。',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: `GitHub 验证请求失败（HTTP ${res.status}），请稍后重试。`,
      };
    }

    const data = (await res.json()) as {
      login?: string;
      name?: string;
      avatar_url?: string;
    };

    const login = (data.login || '').trim();
    if (login.toLowerCase() !== ALLOWED_GITHUB_OWNER.toLowerCase()) {
      return {
        ok: false,
        code: 'WRONG_USER',
        message: `访问被拒绝：当前 Token 属于 @${login || '未知用户'}，本站仅限 @${ALLOWED_GITHUB_OWNER} 本人使用。`,
      };
    }

    const session: GitHubAuthSession = {
      token,
      login,
      name: data.name || login,
      avatarUrl: data.avatar_url || '',
      verifiedAt: Date.now(),
      remember,
    };

    return { ok: true, session };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: '无法连接到 api.github.com，请检查网络环境后重试。',
    };
  }
}

/* ---------------- Optional Private Repo Cloud Sync ---------------- */

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function pushBackupToGitHubRepo(
  token: string,
  repo: string,
  filePath: string,
  jsonContent: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  const cleanPath = filePath.trim().replace(/^\/+/, '') || 'moyun-backup.json';
  if (!/^[^/]+\/[^/]+$/.test(cleanRepo)) {
    return { ok: false, message: '仓库格式应为 owner/repo，例如 zouxianggggg/reader-sync-data' };
  }

  const endpoint = `https://api.github.com/repos/${cleanRepo}/contents/${cleanPath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  try {
    // Check existing file sha if present
    let sha: string | undefined;
    const getRes = await fetch(endpoint, { method: 'GET', headers });
    if (getRes.ok) {
      const existing = (await getRes.json()) as { sha?: string };
      sha = existing.sha;
    } else if (getRes.status !== 404) {
      return {
        ok: false,
        message: `无法访问仓库 ${cleanRepo}（HTTP ${getRes.status}）。请确认仓库存在且 Token 拥有该仓库的 Contents 读写权限。`,
      };
    }

    const putRes = await fetch(endpoint, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `sync: update MoYun Reader backup (${new Date().toISOString()})`,
        content: utf8ToBase64(jsonContent),
        ...(sha ? { sha } : {}),
      }),
    });

    if (!putRes.ok) {
      const errData = (await putRes.json().catch(() => ({}))) as { message?: string };
      return {
        ok: false,
        message: `同步上传失败（HTTP ${putRes.status}）：${errData.message || '请确认 Token 具有 Contents: Read and write 权限'}`,
      };
    }

    return { ok: true };
  } catch {
    return { ok: false, message: '网络连接失败，无法同步至 GitHub 私有仓库。' };
  }
}

export async function pullBackupFromGitHubRepo(
  token: string,
  repo: string,
  filePath: string
): Promise<{ ok: true; content: string } | { ok: false; message: string }> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  const cleanPath = filePath.trim().replace(/^\/+/, '') || 'moyun-backup.json';
  if (!/^[^/]+\/[^/]+$/.test(cleanRepo)) {
    return { ok: false, message: '仓库格式应为 owner/repo' };
  }

  const endpoint = `https://api.github.com/repos/${cleanRepo}/contents/${cleanPath}`;
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (res.status === 404) {
      return { ok: false, message: `未在 ${cleanRepo} 中找到 ${cleanPath}，请先执行一次上传同步。` };
    }
    if (!res.ok) {
      return {
        ok: false,
        message: `拉取失败（HTTP ${res.status}），请确认仓库存在且 Token 拥有读取权限。`,
      };
    }

    const data = (await res.json()) as { content?: string };
    if (!data.content) {
      return { ok: false, message: '云端备份文件内容为空。' };
    }

    return { ok: true, content: base64ToUtf8(data.content) };
  } catch {
    return { ok: false, message: '网络连接失败，无法从 GitHub 拉取备份。' };
  }
}
