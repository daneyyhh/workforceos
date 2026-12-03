import type { PaginationMeta } from '@workforceos/shared';

const BASE = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta;
  message?: string;
  timestamp: string;
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, params?: QueryParams): string {
  const url = `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
  if (!params) return url;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `${url}?${qs}` : url;
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Request failed with status ${response.status}`;
  let code = `HTTP_${response.status}`;
  let details: unknown;
  try {
    const body = (await response.json()) as {
      error?: { code?: string; message?: string; details?: unknown };
      message?: string | string[];
    };
    if (body?.error?.message) {
      message = body.error.message;
      code = body.error.code ?? code;
      details = body.error.details;
    } else if (Array.isArray(body?.message)) {
      message = body.message.join(', ');
      details = body.message;
    } else if (typeof body?.message === 'string') {
      message = body.message;
    }
  } catch {
    // Non-JSON error body
  }
  return new ApiError(response.status, message, code, details);
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(buildUrl('/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  params?: QueryParams,
  retry = true,
): Promise<ApiEnvelope<T>> {
  const headers = new Headers(init.headers);
  const isFormData = init.body instanceof FormData;
  if (!isFormData && init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');

  const response = await fetch(buildUrl(path, params), {
    ...init,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  if (response.status === 401 && retry && (!path.startsWith('/auth/') || path === '/auth/logout')) {
    const refreshed = await refreshSession();
    if (refreshed) return request<T>(path, init, params, false);
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return { success: true, data: undefined as T, timestamp: new Date().toISOString() };
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return {
      success: true,
      data: (await response.text()) as unknown as T,
      timestamp: new Date().toISOString(),
    };
  }

  const envelope = (await response.json()) as ApiEnvelope<T> | T;
  if (envelope && typeof envelope === 'object' && 'success' in envelope) {
    return envelope as ApiEnvelope<T>;
  }
  return { success: true, data: envelope as T, timestamp: new Date().toISOString() };
}

export const api = {
  url: buildUrl,

  async get<T>(path: string, params?: QueryParams): Promise<ApiEnvelope<T>> {
    return request<T>(path, { method: 'GET' }, params);
  },

  async post<T>(path: string, body?: unknown): Promise<T> {
    const envelope = await request<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return envelope.data;
  },

  async patch<T>(path: string, body?: unknown): Promise<T> {
    const envelope = await request<T>(path, {
      method: 'PATCH',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return envelope.data;
  },

  async put<T>(path: string, body?: unknown): Promise<T> {
    const envelope = await request<T>(path, {
      method: 'PUT',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return envelope.data;
  },

  async delete<T>(path: string): Promise<T> {
    const envelope = await request<T>(path, { method: 'DELETE' });
    return envelope.data;
  },

  async upload<T>(path: string, formData: FormData): Promise<T> {
    const envelope = await request<T>(path, { method: 'POST', body: formData });
    return envelope.data;
  },

  async blob(path: string, params?: QueryParams): Promise<Blob> {
    const response = await fetch(buildUrl(path, params), {
      credentials: 'include',
      cache: 'no-store',
    });
    if (!response.ok) throw await parseError(response);
    return response.blob();
  },
};

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403 && error.message.startsWith('Request failed')) {
      return 'You do not have permission to perform this action.';
    }
    if (error.status === 404 && error.message.startsWith('Request failed')) {
      return 'The requested record could not be found.';
    }
    if (error.status >= 500) {
      return 'Something went wrong on our server. Please try again.';
    }
    return error.message;
  }
  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return 'Network connection failed. Please check your connection and try again.';
  }
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
