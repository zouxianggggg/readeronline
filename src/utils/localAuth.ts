export interface LocalAuthSession {
  username: string;
  loggedInAt: number;
  remember: boolean;
}

export interface CredentialHashRecord {
  salt: string;
  iterations: number;
  hash: string;
}

/**
 * Default PBKDF2-SHA256 salted credential hash (150,000 iterations).
 * No plaintext password is stored anywhere in the repository.
 * Can also be overridden via GitHub Actions Secrets (VITE_AUTH_SALT / VITE_AUTH_HASH).
 */
const DEFAULT_CREDENTIAL: CredentialHashRecord = {
  salt:
    (import.meta.env.VITE_AUTH_SALT as string | undefined) ||
    'bb760f315423950d551f71f7770fe468',
  iterations: 150000,
  hash:
    (import.meta.env.VITE_AUTH_HASH as string | undefined) ||
    '7bdcf883efcae542e7f6549322ed4510a9b99fdd6bdf94e6a17875223de9cb32',
};

const SESSION_LOCAL_KEY = 'moyun-local-auth-v1';
const SESSION_TEMP_KEY = 'moyun-local-auth-session-v1';
const CUSTOM_CRED_KEY = 'moyun-custom-cred-v1';
const LOCKOUT_KEY = 'moyun-login-lockout-v1';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const buf = new ArrayBuffer(clean.length / 2);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function deriveCredentialHash(
  username: string,
  password: string,
  saltHex: string,
  iterations = 150000
): Promise<string> {
  const payload = `${username.trim().toLowerCase()}:${password}`;
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(payload),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function generateNewCredentialRecord(
  username: string,
  password: string
): Promise<CredentialHashRecord> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const iterations = 150000;
  const hash = await deriveCredentialHash(username, password, salt, iterations);
  return { salt, iterations, hash };
}

export function getActiveCredentialRecord(): CredentialHashRecord {
  try {
    const raw = localStorage.getItem(CUSTOM_CRED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CredentialHashRecord;
      if (parsed?.salt && parsed?.hash && parsed?.iterations) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_CREDENTIAL;
}

export function saveDeviceCustomCredential(record: CredentialHashRecord): void {
  try {
    localStorage.setItem(CUSTOM_CRED_KEY, JSON.stringify(record));
  } catch {
    // ignore
  }
}

export function resetDeviceCustomCredential(): void {
  try {
    localStorage.removeItem(CUSTOM_CRED_KEY);
  } catch {
    // ignore
  }
}

export function hasDeviceCustomCredential(): boolean {
  try {
    return Boolean(localStorage.getItem(CUSTOM_CRED_KEY));
  } catch {
    return false;
  }
}

/* ---------------- Lockout / Rate Limit ---------------- */

interface LockoutState {
  failedCount: number;
  lockedUntil: number;
}

function loadLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LockoutState;
      return {
        failedCount: Number(parsed.failedCount) || 0,
        lockedUntil: Number(parsed.lockedUntil) || 0,
      };
    }
  } catch {
    // ignore
  }
  return { failedCount: 0, lockedUntil: 0 };
}

function saveLockoutState(state: LockoutState): void {
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getLockoutRemainingSeconds(): number {
  const state = loadLockoutState();
  const rem = state.lockedUntil - Date.now();
  return rem > 0 ? Math.ceil(rem / 1000) : 0;
}

/* ---------------- Session Persistence ---------------- */

export function loadLocalSession(): LocalAuthSession | null {
  try {
    const raw =
      localStorage.getItem(SESSION_LOCAL_KEY) ||
      sessionStorage.getItem(SESSION_TEMP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalAuthSession;
    if (!parsed?.username || !parsed?.loggedInAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalSession(session: LocalAuthSession): void {
  clearLocalSession();
  const raw = JSON.stringify(session);
  try {
    if (session.remember) {
      localStorage.setItem(SESSION_LOCAL_KEY, raw);
    } else {
      sessionStorage.setItem(SESSION_TEMP_KEY, raw);
    }
  } catch {
    // ignore
  }
}

export function clearLocalSession(): void {
  try {
    localStorage.removeItem(SESSION_LOCAL_KEY);
    sessionStorage.removeItem(SESSION_TEMP_KEY);
  } catch {
    // ignore
  }
}

/* ---------------- Login Verification ---------------- */

export type LoginResult =
  | { ok: true; session: LocalAuthSession }
  | { ok: false; message: string; lockedSeconds?: number };

export async function verifyLocalLogin(
  username: string,
  password: string,
  remember: boolean
): Promise<LoginResult> {
  const lockedSec = getLockoutRemainingSeconds();
  if (lockedSec > 0) {
    return {
      ok: false,
      message: `尝试次数过多，请 ${lockedSec} 秒后再试。`,
      lockedSeconds: lockedSec,
    };
  }

  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    return { ok: false, message: '请输入账号和密码。' };
  }

  const record = getActiveCredentialRecord();
  const computed = await deriveCredentialHash(
    cleanUser,
    password,
    record.salt,
    record.iterations
  );

  if (!timingSafeEqualHex(computed, record.hash)) {
    const prev = loadLockoutState();
    const nextFailed = prev.failedCount + 1;
    if (nextFailed >= MAX_FAILED_ATTEMPTS) {
      saveLockoutState({
        failedCount: 0,
        lockedUntil: Date.now() + LOCKOUT_DURATION_MS,
      });
      return {
        ok: false,
        message: '账号或密码连续错误 5 次，已临时锁定 30 秒。',
        lockedSeconds: 30,
      };
    }
    saveLockoutState({ failedCount: nextFailed, lockedUntil: 0 });
    return {
      ok: false,
      message: `账号或密码错误（还可尝试 ${MAX_FAILED_ATTEMPTS - nextFailed} 次）。`,
    };
  }

  // Success -> clear lockout & persist session
  saveLockoutState({ failedCount: 0, lockedUntil: 0 });
  const session: LocalAuthSession = {
    username: cleanUser,
    loggedInAt: Date.now(),
    remember,
  };
  saveLocalSession(session);
  return { ok: true, session };
}
