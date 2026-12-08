'use client';

import { useEffect } from 'react';
import { invalidateApiCache as invalidateLibApiCache } from '../../lib/apiCache';

interface CacheEntry {
  bodyText: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  timestamp: number;
}

const memoryResponseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<CacheEntry | null>>();
const CACHE_TTL_MS = 30 * 1000; // 30 seconds SWR freshness window

/**
 * Invalidate cache key or pattern (called after mutations like POST/PUT/DELETE)
 */
export function invalidateApiCache(pattern?: string) {
  invalidateLibApiCache(pattern);
  if (!pattern) {
    memoryResponseCache.clear();
    return;
  }
  memoryResponseCache.forEach((_, key) => {
    if (key.includes(pattern)) {
      memoryResponseCache.delete(key);
    }
  });
}

/**
 * Transparent High-Speed API & SWR In-Memory Cache Bridge
 * 1. Rewrites legacy port 5000 URLs to same-origin /api/...
 * 2. Caches GET responses in memory to deliver 0ms tab switching
 * 3. Revalidates in the background silently (Stale-While-Revalidate)
 * 4. Selectively clears stale cache on mutating requests (POST, PUT, DELETE)
 * 5. Pre-warms critical master data in background for instant navigation
 */
export function ApiFetchBridge() {
  const friendlyStatusMessage = (status: number): string => {
    if (status === 409) return 'This record already exists.';
    if (status === 404) return 'Requested record was not found.';
    if (status === 401) return 'Session expired. Please sign in again.';
    if (status === 403) return 'You do not have permission for this action.';
    if (status === 502 || status === 503 || status === 504 || status === 429) {
      return 'Server is momentarily busy. Please wait a second and retry.';
    }
    if (status >= 500) {
      return 'Server error occurred while processing your request. Please try again.';
    }
    return 'Unable to connect to the server. Please try again.';
  };

  const isHtmlPayload = (trimmed: string): boolean =>
    trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || trimmed.includes('<body');

  const parseSafeJsonText = (rawText: string, ok: boolean, status: number): any => {
    const trimmed = (rawText || '').trim();
    if (!trimmed) {
      return {
        success: ok,
        message: ok ? '' : friendlyStatusMessage(status),
      };
    }
    if (isHtmlPayload(trimmed)) {
      return {
        success: false,
        message: friendlyStatusMessage(status >= 400 ? status : 503),
      };
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      return {
        success: ok,
        message: ok ? '' : 'Received an incomplete response from the server. Please retry.',
      };
    }
  };

  const buildSafeCachedResponse = (entry: CacheEntry): Response => {
    const isNullBodyStatus = entry.status === 204 || entry.status === 205 || entry.status === 304;
    return makeSafeResponse(
      new Response(isNullBodyStatus ? null : entry.bodyText, {
        status: entry.status,
        statusText: entry.statusText,
        headers: new Headers(entry.headers),
      }),
      entry.bodyText
    );
  };

  // Helper to attach safe body readers to Response instances
  const makeSafeResponse = (res: Response, initialBodyText?: string): Response => {
    const origText = res.text.bind(res);
    let textPromise: Promise<string> | null =
      initialBodyText !== undefined ? Promise.resolve(initialBodyText) : null;

    res.text = () => {
      if (!textPromise) {
        textPromise = origText().catch(() => '');
      }
      return textPromise;
    };

    res.json = async () => {
      const text = await res.text();
      return parseSafeJsonText(text, res.ok, res.status);
    };

    return res;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Safety patch on native Response.prototype.json to guarantee no "Unexpected end of JSON input" or raw HTML crash
    const originalProtoJson = Response.prototype.json;
    Response.prototype.json = async function () {
      const text = await this.text().catch(() => '');
      return parseSafeJsonText(text, this.ok, this.status);
    };

    (window as any).__invalidateApiCache = invalidateApiCache;
    const nativeFetch = window.fetch.bind(window);

    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      let resolvedUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : (input as Request).url;
      const method = (init?.method || 'GET').toUpperCase();

      // 1. URL Normalization: Rewrite legacy port 5000 URLs to same-origin Next.js /api
      try {
        const parsedUrl = new URL(resolvedUrl, window.location.origin);
        const isLegacyLocalApi =
          (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1') &&
          parsedUrl.port === '5000';

        if (isLegacyLocalApi) {
          resolvedUrl = `${parsedUrl.pathname}${parsedUrl.search}`;
        }
      } catch {
        // Retain native behavior for unconventional URLs
      }

      const isApiRoute = resolvedUrl.startsWith('/api/') || resolvedUrl.includes('/api/');
      const isAuthRoute = resolvedUrl.includes('/api/auth');
      const isExportRoute = resolvedUrl.includes('/export') || resolvedUrl.includes('/excel');

      const notifyAutoToastIfNeeded = (
        type: 'success' | 'error',
        msg: string,
        settledAt: number
      ) => {
        if (typeof window === 'undefined' || !msg) return;
        setTimeout(() => {
          const lastManual = (window as any).__lastManualToastTime || 0;
          if (lastManual >= settledAt - 60) return;
          (window as any).__toastAuto?.(type, msg);
        }, 120);
      };

      const extractApiMessage = async (res: Response): Promise<{ ok: boolean; msg?: string }> => {
        try {
          const text = (await res.text()).trim();
          if (!text) return { ok: res.ok };
          if (text.startsWith('{')) {
            const parsed = JSON.parse(text);
            const ok = res.ok && parsed?.success !== false;
            const msg = ok ? parsed?.message : parsed?.message || parsed?.error;
            return { ok, msg };
          }
          return { ok: res.ok };
        } catch {
          return { ok: res.ok };
        }
      };

      // 2. Targeted Cache Invalidation & Auto Toast Feedback on Mutations (POST, PUT, PATCH, DELETE)
      if (isApiRoute && method !== 'GET') {
        if (resolvedUrl.includes('/api/upload')) {
          return nativeFetch(resolvedUrl, init);
        }
        const isReadOnlySimulation = resolvedUrl.includes('/api/production-yield/simulate');
        if (!isReadOnlySimulation) {
          invalidateApiCache();
        }
        const isSilentMutation =
          isReadOnlySimulation ||
          resolvedUrl.includes('/api/auth/refresh') ||
          resolvedUrl.includes('/api/auth/me') ||
          resolvedUrl.includes('/api/upload');

        try {
          const response = makeSafeResponse(await nativeFetch(resolvedUrl, init));
          const settledAt = Date.now();
          const { ok, msg } = await extractApiMessage(response);

          if (!ok) {
            if (!(response.status === 401 && resolvedUrl.includes('/api/auth/me'))) {
              notifyAutoToastIfNeeded(
                'error',
                msg || friendlyStatusMessage(response.status),
                settledAt
              );
            }
          } else if (!isSilentMutation) {
            const defaultSuccess =
              method === 'DELETE'
                ? 'Deleted.'
                : method === 'PUT' || method === 'PATCH'
                ? 'Updated.'
                : 'Saved.';
            notifyAutoToastIfNeeded('success', msg || defaultSuccess, settledAt);
          }

          return response;
        } catch (err: any) {
          const settledAt = Date.now();
          if (err?.name !== 'AbortError') {
            notifyAutoToastIfNeeded(
              'error',
              err?.message || 'Network error.',
              settledAt
            );
          }
          throw err;
        }
      }

      // 3. Skip caching for Auth, File Exports, no-store/no-cache requests, or non-API routes
      const shouldBypassCache =
        init?.cache === 'no-store' ||
        init?.cache === 'no-cache' ||
        resolvedUrl.includes('_t=') ||
        (init?.headers && (
          (init.headers as any)['Cache-Control']?.includes('no-cache') ||
          (init.headers as any)['cache-control']?.includes('no-cache')
        ));

      const fetchGetWithRetry = async (url: string, reqInit?: RequestInit): Promise<CacheEntry | null> => {
        const delays = [450, 1000];
        let lastEntry: CacheEntry | null = null;
        for (let attempt = 0; attempt <= delays.length; attempt++) {
          if (reqInit?.signal?.aborted) break;
          try {
            const response = await nativeFetch(url, reqInit);
            const bodyText = await response.text().catch(() => '');
            const trimmed = bodyText.trim();
            const entry: CacheEntry = {
              bodyText,
              status: response.status,
              statusText: response.statusText,
              headers: Array.from(response.headers.entries()),
              timestamp: Date.now(),
            };
            lastEntry = entry;

            const isTransient = response.status === 502 || response.status === 503 || response.status === 504 || response.status === 429;
            const isEmptyOk = response.status === 200 && !trimmed;
            const isHtml = Boolean(trimmed && isHtmlPayload(trimmed));

            if ((isTransient || isEmptyOk || isHtml) && attempt < delays.length) {
              await new Promise((r) => setTimeout(r, delays[attempt]));
              continue;
            }
            return entry;
          } catch {
            if (reqInit?.signal?.aborted || attempt >= delays.length) {
              return lastEntry;
            }
            await new Promise((r) => setTimeout(r, delays[attempt]));
          }
        }
        return lastEntry;
      };

      if (!isApiRoute || isAuthRoute || isExportRoute || method !== 'GET' || shouldBypassCache) {
        if (isApiRoute && !isAuthRoute && !isExportRoute && method === 'GET') {
          const entry = await fetchGetWithRetry(resolvedUrl, init);
          if (entry) return buildSafeCachedResponse(entry);
        }
        return makeSafeResponse(await nativeFetch(resolvedUrl, init));
      }

      // 4. SWR In-Memory Caching for GET Requests
      const cacheKey = `GET:${resolvedUrl}`;
      const cached = memoryResponseCache.get(cacheKey);

      if (cached && cached.bodyText && cached.bodyText.trim().length > 0) {
        const isStale = Date.now() - cached.timestamp > CACHE_TTL_MS;

        // Trigger background revalidation if stale
        if (isStale) {
          nativeFetch(resolvedUrl, init)
            .then(async (freshRes) => {
              if (freshRes.ok) {
                const freshText = await freshRes.clone().text();
                const trimmed = freshText.trim();
                if (trimmed && (trimmed.startsWith('{') || trimmed.startsWith('['))) {
                  memoryResponseCache.set(cacheKey, {
                    bodyText: trimmed,
                    status: freshRes.status,
                    statusText: freshRes.statusText,
                    headers: Array.from(freshRes.headers.entries()),
                    timestamp: Date.now(),
                  });
                }
              }
            })
            .catch(() => {
              // Silently ignore background refresh errors
            });
        }

        // Return instant response from memory (0ms!)
        return buildSafeCachedResponse(cached);
      }

      // If cached body was empty, purge it
      if (cached) {
        memoryResponseCache.delete(cacheKey);
      }

      // 5. Cache Miss: Deduplicate concurrent identical GETs & store in cache
      const existingFlight = inFlightRequests.get(cacheKey);
      if (existingFlight) {
        const entry = await existingFlight;
        if (entry) {
          return buildSafeCachedResponse(entry);
        }
      }

      const flightPromise = (async (): Promise<CacheEntry | null> => {
        try {
          const entry = await fetchGetWithRetry(resolvedUrl, init);
          if (!entry) return null;
          const trimmed = entry.bodyText.trim();
          const ctHeader = entry.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] || '';
          if (
            entry.status >= 200 &&
            entry.status < 300 &&
            trimmed &&
            !isHtmlPayload(trimmed) &&
            (ctHeader.includes('application/json') ||
              trimmed.startsWith('{') ||
              trimmed.startsWith('['))
          ) {
            memoryResponseCache.set(cacheKey, { ...entry, bodyText: trimmed });
          }
          return entry;
        } catch {
          return null;
        }
      })();

      inFlightRequests.set(cacheKey, flightPromise);
      try {
        const cachedOrFresh = await flightPromise;
        if (cachedOrFresh) {
          return buildSafeCachedResponse(cachedOrFresh);
        }
      } finally {
        inFlightRequests.delete(cacheKey);
      }

      return makeSafeResponse(await nativeFetch(resolvedUrl, init));
    }) as typeof window.fetch;

    // Background warm-up of frequent master endpoints (after 300ms delay)
    const warmupTimer = setTimeout(() => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('moldins_token') : null;
      if (token) {
        const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
        const warmEndpoints = [
          '/api/factory-dashboard/stats',
          '/api/products',
          '/api/raw-materials',
          '/api/sites',
        ];
        warmEndpoints.forEach((ep) => {
          window.fetch(ep, { credentials: 'include', headers }).catch(() => {});
        });
      }
    }, 300);

    return () => {
      clearTimeout(warmupTimer);
      window.fetch = nativeFetch;
      Response.prototype.json = originalProtoJson;
    };
  }, []);

  return null;
}

export default ApiFetchBridge;
