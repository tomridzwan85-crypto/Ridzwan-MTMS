export interface ApiRequestOptions extends RequestInit {
  token?: string;
}

export class ApiConflictError<T = unknown> extends Error {
  statusCode = 409;
  latestPayload: T;

  constructor(message: string, latestPayload: T) {
    super(message);
    this.name = 'ApiConflictError';
    this.latestPayload = latestPayload;
  }
}

const DEFAULT_BASE_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_API_BASE_URL) ||
  '/api';

export class ApiClient {
  private baseUrl: string;
  private memoryToken = '';
  private onUnauthorized?: () => void;

  constructor(baseUrl = DEFAULT_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  setToken(token: string) {
    this.memoryToken = token;
  }

  getToken(): string {
    return this.memoryToken;
  }

  clearToken() {
    this.memoryToken = '';
  }

  setOnUnauthorized(handler: (() => void) | undefined) {
    this.onUnauthorized = handler;
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    const activeToken = options.token || this.memoryToken;
    if (activeToken) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    const rawText = await res.text().catch(() => '');
    let parsed: Record<string, unknown> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (res.status === 401 && activeToken && path !== '/auth/login') {
      this.onUnauthorized?.();
    }

    if (res.status === 409) {
      throw new ApiConflictError(
        (parsed?.error as string) || 'Konflik semakan pelayan (409).',
        parsed,
      );
    }

    if (!res.ok) {
      const msg =
        (parsed?.error as string) ||
        rawText ||
        res.statusText ||
        `Ralat API (${res.status})`;
      throw new Error(msg);
    }

    return (parsed ?? {}) as T;
  }

  get<T>(path: string, token?: string): Promise<T> {
    return this.request<T>(path, { method: 'GET', token });
  }

  post<T>(path: string, body: unknown, token?: string): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
      token,
    });
  }

  put<T>(path: string, body: unknown, token?: string): Promise<T> {
    return this.request<T>(path, {
      method: 'PUT',
      body: JSON.stringify(body),
      token,
    });
  }
}

export const apiClient = new ApiClient();
