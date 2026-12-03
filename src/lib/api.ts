'use client';

/**
 * Moldins ERP Central API Client
 * Features:
 * - Reads res.text() first to prevent "Unexpected end of JSON input"
 * - Safe JSON parsing for valid JSON only
 * - Handles empty body, HTML error pages (e.g. 502/504 Bad Gateway), and non-JSON responses
 * - Built-in 20-second request timeout using AbortController
 * - Automatic exponential-backoff retry (up to 2 retries) on 5xx errors, network failures, or empty responses
 * - Automatic Authorization header attachment from localStorage
 * - Structured error throwing with user-friendly messages
 */

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: any;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  skipAuth?: boolean;
  skipToast?: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  [key: string]: any;
}

const DEFAULT_TIMEOUT_MS = 20000; // 20s timeout
const DEFAULT_RETRIES = 2; // Retry up to 2 times (3 attempts total)
const DEFAULT_RETRY_DELAY_MS = 500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem('moldins_token') || localStorage.getItem('token');
  } catch {
    return null;
  }
}

/**
 * Safely parse a response body text
 */
function parseResponseBody(text: string, status: number): ApiResponse {
  const trimmed = text.trim();

  // 1. Handle empty response body
  if (!trimmed) {
    if (status >= 200 && status < 300) {
      return { success: true, message: 'Success' };
    }
    let emptyMsg = `Request failed (HTTP ${status}). Please try again.`;
    if (status === 409) emptyMsg = 'This record already exists (duplicate entry).';
    else if (status === 404) emptyMsg = 'Record not found.';
    else if (status === 401) emptyMsg = 'Session expired. Please sign in again.';
    else if (status === 403) emptyMsg = 'You do not have permission for this action.';
    else if (status === 502 || status === 503 || status === 504) {
      emptyMsg = 'Server is restarting or temporarily busy. Please retry.';
    }
    return {
      success: false,
      message: emptyMsg,
    };
  }

  // 2. Handle HTML responses (e.g. Nginx 502/504 Bad Gateway / Express crash page)
  if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.includes('<body')) {
    let cleanMsg = `Server returned an HTML page instead of JSON (HTTP ${status})`;
    if (status === 502) cleanMsg = '502 Bad Gateway: Backend server is temporarily unreachable or restarting.';
    else if (status === 504) cleanMsg = '504 Gateway Timeout: Server took too long to respond.';
    else if (status === 503) cleanMsg = '503 Service Unavailable: Server is currently overloaded.';
    return {
      success: false,
      message: cleanMsg,
      error: cleanMsg,
    };
  }

  // 3. Safely parse JSON
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed;
    }
    return { success: status >= 200 && status < 300, data: parsed };
  } catch {
    return {
      success: false,
      message: `Invalid JSON response received from server (HTTP ${status})`,
      error: trimmed.slice(0, 150),
    };
  }
}

/**
 * Execute HTTP request with AbortController timeout and retry logic
 */
export async function apiRequest<T = any>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponse<T>> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = DEFAULT_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    skipAuth = false,
    body,
    headers: customHeaders = {},
    ...customInit
  } = options;

  // Resolve URL: keep relative /api for Next.js proxy rewrite or use full URL if specified
  const url = endpoint;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  // Build headers
  const headers: Record<string, string> = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  // Merge custom headers
  if (customHeaders) {
    if (customHeaders instanceof Headers) {
      customHeaders.forEach((val, key) => {
        headers[key] = val;
      });
    } else if (Array.isArray(customHeaders)) {
      customHeaders.forEach(([key, val]) => {
        headers[key] = val;
      });
    } else {
      Object.assign(headers, customHeaders);
    }
  }

  const method = (customInit.method || 'GET').toUpperCase();
  const serializedBody =
    body !== undefined
      ? isFormData
        ? body
        : typeof body === 'string'
        ? body
        : JSON.stringify(body)
      : undefined;

  let lastError: Error | null = null;
  const maxAttempts = 1 + Math.max(0, retries);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...customInit,
        method,
        headers,
        body: serializedBody,
        credentials: customInit.credentials || 'include',
        signal: controller.signal,
      });

      clearTimeout(timeoutTimer);

      // Read response text first (never call res.json() directly)
      const rawText = await response.text();
      const parsed = parseResponseBody(rawText, response.status);

      // Check for server-side error statuses (5xx or empty body failures)
      const is5xx = response.status >= 500;
      const isEmptyFailure = !rawText.trim() && !response.ok;

      if ((is5xx || isEmptyFailure) && attempt < maxAttempts) {
        console.warn(
          `[API] Attempt ${attempt}/${maxAttempts} for ${method} ${url} returned ${response.status}. Retrying in ${retryDelayMs * attempt}ms...`
        );
        await sleep(retryDelayMs * attempt);
        continue;
      }

      if (!response.ok) {
        const errorMsg =
          parsed.message ||
          parsed.error ||
          `Request failed with status ${response.status} (${response.statusText || 'Error'})`;
        const err: any = new Error(errorMsg);
        err.status = response.status;
        err.response = parsed;
        throw err;
      }

      return parsed as ApiResponse<T>;
    } catch (err: any) {
      clearTimeout(timeoutTimer);

      const isAbort = err.name === 'AbortError' || err.message?.includes('aborted');
      const isNetworkError =
        err.message?.includes('Failed to fetch') ||
        err.message?.includes('NetworkError') ||
        err.message?.includes('Load failed') ||
        isAbort;

      if (isAbort) {
        err = new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds. Please retry.`);
        err.isTimeout = true;
      }

      lastError = err;

      // Retry network errors if attempts remain
      if (isNetworkError && attempt < maxAttempts) {
        console.warn(
          `[API] Attempt ${attempt}/${maxAttempts} failed for ${method} ${url}: ${err.message}. Retrying...`
        );
        await sleep(retryDelayMs * attempt);
        continue;
      }

      // If non-retryable or final attempt, notify via global toast and throw
      if (typeof window !== 'undefined' && !options.skipToast) {
        (window as any).__toast?.error(
          err.message || 'Server request failed.',
          'Server Error'
        );
      }
      throw err;
    }
  }

  if (typeof window !== 'undefined' && !options.skipToast) {
    (window as any).__toast?.error(
      lastError?.message || 'Connection failed.',
      'Connection Error'
    );
  }
  throw lastError || new Error('Request failed after maximum retry attempts');
}

/**
 * Central API object with convenient shortcut methods
 */
export const api = {
  fetch: apiRequest,

  get: <T = any>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),

  post: <T = any>(endpoint: string, body?: any, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'POST', body }),

  put: <T = any>(endpoint: string, body?: any, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PUT', body }),

  patch: <T = any>(endpoint: string, body?: any, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PATCH', body }),

  delete: <T = any>(endpoint: string, options?: Omit<ApiRequestOptions, 'method'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};

export default api;
