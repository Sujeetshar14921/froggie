import type { AuthSessionTokens, AuthUser, ServerLoginRateLimitStatus } from '@/features/auth/types';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';

const SESSION_STORAGE_KEY = STORAGE_KEYS.authSession;
const LEGACY_SESSION_KEY = STORAGE_KEYS.legacyAuthSession;
const PENDING_EXPORT_KEY = STORAGE_KEYS.pendingExport;

export interface StoredAuthBundle {
  user: AuthUser;
  session: AuthSessionTokens;
  rememberMe: boolean;
}

export class ApiHttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly rateLimit?: ServerLoginRateLimitStatus;
  public readonly retryAfterSeconds?: number;

  constructor(params: {
    status: number;
    code?: string;
    message: string;
    rateLimit?: ServerLoginRateLimitStatus;
    retryAfterSeconds?: number;
  }) {
    super(params.message);
    this.status = params.status;
    this.code = params.code ?? 'API_ERROR';
    this.rateLimit = params.rateLimit;
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

let unauthorizedHandler: (() => void) | null = null;
let refreshPromise: Promise<StoredAuthBundle | null> | null = null;

export function registerUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export function getApiBaseUrl(): string {
  const raw = (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.trim() ?? '';
  return raw ? raw.replace(/\/+$/, '') : '';
}

export function buildApiUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = getApiBaseUrl();
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

function parseStoredBundle(raw: string | null): StoredAuthBundle | null {
  if (!raw || raw === 'signed_out') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAuthBundle>;
    if (
      parsed?.user &&
      typeof parsed.user.id === 'string' &&
      typeof parsed.user.email === 'string' &&
      parsed.session &&
      typeof parsed.session.accessToken === 'string' &&
      parsed.session.accessToken.length > 10
    ) {
      return {
        user: {
          id: parsed.user.id,
          name: parsed.user.name || parsed.user.email.split('@')[0] || 'User',
          email: parsed.user.email,
          ...(typeof parsed.user.avatarUrl === 'string' && parsed.user.avatarUrl.trim()
            ? { avatarUrl: parsed.user.avatarUrl.trim() }
            : {}),
          provider: parsed.user.provider === 'google' ? 'google' : 'email',
          role: parsed.user.role,
          ...(parsed.user.profile && typeof parsed.user.profile === 'object'
            ? { profile: parsed.user.profile }
            : {}),
          preferences: parsed.user.preferences,
        },
        session: parsed.session,
        rememberMe: Boolean(parsed.rememberMe),
      };
    }
  } catch {
    // Ignore corrupted session entry
  }
  return null;
}

export function readStoredAuthBundle(): StoredAuthBundle | null {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
    const sessionHit = parseStoredBundle(sessionStorage.getItem(SESSION_STORAGE_KEY));
    if (sessionHit) return sessionHit;
    const localHit = parseStoredBundle(localStorage.getItem(SESSION_STORAGE_KEY));
    if (localHit) return localHit;
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function writeStoredAuthBundle(bundle: StoredAuthBundle): void {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
    const serialized = JSON.stringify(bundle);
    if (bundle.rememberMe) {
      localStorage.setItem(SESSION_STORAGE_KEY, serialized);
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function clearStoredAuthBundle(): void {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function savePendingExportRedirect(payload: { format: string; returnTo: string }): void {
  try {
    sessionStorage.setItem(PENDING_EXPORT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage error
  }
}

export function consumePendingExportRedirect(): { format: string; returnTo: string } | null {
  try {
    const raw = sessionStorage.getItem(PENDING_EXPORT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_EXPORT_KEY);
    const parsed = JSON.parse(raw) as { format?: string; returnTo?: string };
    if (parsed?.format && parsed?.returnTo) {
      return { format: parsed.format, returnTo: parsed.returnTo };
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

async function refreshStoredSession(): Promise<StoredAuthBundle | null> {
  if (refreshPromise) return refreshPromise;

  const current = readStoredAuthBundle();
  if (!current?.session.refreshToken) {
    return null;
  }

  refreshPromise = (async () => {
    try {
      const res = await fetch(buildApiUrl('/api/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: current.session.refreshToken }),
      });
      if (!res.ok) {
        clearStoredAuthBundle();
        unauthorizedHandler?.();
        return null;
      }
      const data = (await res.json()) as { user: AuthUser; session: AuthSessionTokens };
      const updated: StoredAuthBundle = {
        user: data.user,
        session: data.session,
        rememberMe: current.rememberMe,
      };
      writeStoredAuthBundle(updated);
      return updated;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function getValidAccessToken(): Promise<string | null> {
  const bundle = readStoredAuthBundle();
  if (!bundle) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (bundle.session.expiresAt && bundle.session.expiresAt - nowSec <= 45) {
    const refreshed = await refreshStoredSession();
    return refreshed?.session.accessToken ?? bundle.session.accessToken;
  }
  return bundle.session.accessToken;
}

async function parseErrorResponse(res: Response): Promise<ApiHttpError> {
  const retryHeader = res.headers.get('Retry-After');
  const retryAfterSeconds = retryHeader ? Number(retryHeader) : undefined;
  try {
    const json = (await res.json()) as {
      error?: string;
      message?: string;
      rateLimit?: ServerLoginRateLimitStatus;
      retryAfterSeconds?: number;
    };
    return new ApiHttpError({
      status: res.status,
      code: json.error,
      message: json.message || `Request failed with HTTP ${res.status}.`,
      rateLimit: json.rateLimit,
      retryAfterSeconds: json.retryAfterSeconds ?? retryAfterSeconds,
    });
  } catch {
    const text = await res.text().catch(() => '');
    return new ApiHttpError({
      status: res.status,
      message: text || `Request failed with HTTP ${res.status}.`,
      retryAfterSeconds,
    });
  }
}

export async function apiFetchJson<T>(
  pathOrUrl: string,
  options?: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    auth?: boolean;
    headers?: Record<string, string>;
  },
): Promise<T> {
  const requiresAuth = options?.auth ?? true;
  const url = buildApiUrl(pathOrUrl);

  const execute = async (token: string | null) => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options?.headers ?? {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, {
      method: options?.method ?? 'GET',
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let token = requiresAuth ? await getValidAccessToken() : readStoredAuthBundle()?.session.accessToken ?? null;
  let res = await execute(token);

  if (res.status === 401 && requiresAuth && readStoredAuthBundle()?.session.refreshToken) {
    const refreshed = await refreshStoredSession();
    if (refreshed) {
      token = refreshed.session.accessToken;
      res = await execute(token);
    }
  }

  if (!res.ok) {
    const apiErr = await parseErrorResponse(res);
    if (res.status === 401 && requiresAuth) {
      clearStoredAuthBundle();
      unauthorizedHandler?.();
    }
    throw apiErr;
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function apiFetchArrayBuffer(
  pathOrUrl: string,
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  const url = buildApiUrl(pathOrUrl);
  const execute = async (token: string | null) =>
    fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal,
    });

  let token = await getValidAccessToken();
  let res = await execute(token);

  if (res.status === 401 && readStoredAuthBundle()?.session.refreshToken) {
    const refreshed = await refreshStoredSession();
    if (refreshed) {
      token = refreshed.session.accessToken;
      res = await execute(token);
    }
  }

  if (!res.ok) {
    const apiErr = await parseErrorResponse(res);
    if (res.status === 401) {
      clearStoredAuthBundle();
      unauthorizedHandler?.();
    }
    throw apiErr;
  }

  return res.arrayBuffer();
}

export async function apiUploadFormData<T>(pathOrUrl: string, formData: FormData): Promise<T> {
  const url = buildApiUrl(pathOrUrl);
  const execute = async (token: string | null) =>
    fetch(url, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: formData,
    });

  const token = await getValidAccessToken();
  let res = await execute(token);

  if (res.status === 401 && readStoredAuthBundle()?.session.refreshToken) {
    const refreshed = await refreshStoredSession();
    if (refreshed) {
      res = await execute(refreshed.session.accessToken);
    }
  }

  if (!res.ok) {
    const apiErr = await parseErrorResponse(res);
    if (res.status === 401) {
      clearStoredAuthBundle();
      unauthorizedHandler?.();
    }
    throw apiErr;
  }

  return (await res.json()) as T;
}
