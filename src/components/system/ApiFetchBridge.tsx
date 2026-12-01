'use client';

import { useEffect } from 'react';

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
      const trimmed = (text || '').trim();
      if (!trimmed) {
        return {
          success: res.ok,
          message: res.ok ? 'Success' : `Server returned empty response (HTTP ${res.status})`,
        };
      }
      if (
        trimmed.startsWith('<!DOCTYPE') ||
        trimmed.startsWith('<html') ||
        trimmed.includes('<body')
      ) {
        throw new Error(
          `Server returned HTML instead of JSON (HTTP ${res.status}: ${res.statusText || 'Error'}). The server may be restarting.`
        );
      }
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new Error(`Failed to parse server JSON (HTTP ${res.status}): ${trimmed.slice(0, 100)}`);
      }
    };

    return res;
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Safety patch on native Response.prototype.json to guarantee no "Unexpected end of JSON input" can crash UI
    const originalProtoJson = Response.prototype.json;
    Response.prototype.json = async function () {
      try {
        const text = await this.text();
        const trimmed = (text || '').trim();
        if (!trimmed) {
          return {
            success: this.ok,
            message: this.ok ? 'Success' : `Server returned empty response (HTTP ${this.status})`,
          };
        }
        if (
          trimmed.startsWith('<!DOCTYPE') ||
          trimmed.startsWith('<html') ||
          trimmed.includes('<body')
        ) {
          throw new Error(
            `Server returned HTML instead of JSON (HTTP ${this.status}: ${this.statusText || 'Error'}). Server may be restarting.`
          );
        }
        return JSON.parse(trimmed);
      } catch (err: any) {
        if (
          err.message?.includes('Unexpected end of JSON input') ||
          err.message?.includes('JSON.parse')
        ) {
          return {
            success: this.ok,
            message: this.ok ? 'Success' : `Invalid JSON response from server (HTTP ${this.status})`,
          };
        }
        throw err;
      }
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
            const msg = ok ? parsed?.message : parsed?.error || parsed?.message;
            return { ok, msg };
          }
          return { ok: res.ok };
        } catch {
          return { ok: res.ok };
        }
      };

      // 2. Targeted Cache Invalidation & Auto Toast Feedback on Mutations (POST, PUT, PATCH, DELETE)
      if (isApiRoute && method !== 'GET') {
        invalidateApiCache();
        const isSilentMutation =
          resolvedUrl.includes('/api/production-yield/simulate') ||
          resolvedUrl.includes('/api/auth/refresh') ||
          resolvedUrl.includes('/api/auth/me');

        try {
          const response = makeSafeResponse(await nativeFetch(resolvedUrl, init));
          const settledAt = Date.now();
          const { ok, msg } = await extractApiMessage(response);

          if (!ok) {
            if (!(response.status === 401 && resolvedUrl.includes('/api/auth/me'))) {
              notifyAutoToastIfNeeded(
                'error',
                msg || `Request failed (HTTP ${response.status})`,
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

      if (!isApiRoute || isAuthRoute || isExportRoute || method !== 'GET' || shouldBypassCache) {
        return nativeFetch(resolvedUrl, init);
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
        return makeSafeResponse(
          new Response(cached.bodyText, {
            status: cached.status,
            statusText: cached.statusText,
            headers: new Headers(cached.headers),
          }),
          cached.bodyText
        );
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
          return makeSafeResponse(
            new Response(entry.bodyText, {
              status: entry.status,
              statusText: entry.statusText,
              headers: new Headers(entry.headers),
            }),
            entry.bodyText
          );
        }
      }

      const flightPromise = (async (): Promise<CacheEntry | null> => {
        try {
          const response = await nativeFetch(resolvedUrl, init);
          const bodyText = await response.text().catch(() => '');
          const trimmed = bodyText.trim();
          const contentType = response.headers.get('content-type') || '';
          const entry: CacheEntry = {
            bodyText,
            status: response.status,
            statusText: response.statusText,
            headers: Array.from(response.headers.entries()),
            timestamp: Date.now(),
          };
          if (
            response.ok &&
            trimmed &&
            (contentType.includes('application/json') ||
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
          const safeRes = makeSafeResponse(
            new Response(cachedOrFresh.bodyText, {
              status: cachedOrFresh.status,
              statusText: cachedOrFresh.statusText,
              headers: new Headers(cachedOrFresh.headers),
            }),
            cachedOrFresh.bodyText
          );
          if (safeRes.status >= 500 && !resolvedUrl.includes('/api/health')) {
            const settledAt = Date.now();
            const { msg } = await extractApiMessage(safeRes);
            notifyAutoToastIfNeeded(
              'error',
              msg || `Server error (HTTP ${safeRes.status})`,
              settledAt
            );
          }
          return safeRes;
        }
      } finally {
        inFlightRequests.delete(cacheKey);
      }

      try {
        const res = makeSafeResponse(await nativeFetch(resolvedUrl, init));
        if (res.status >= 500 && !resolvedUrl.includes('/api/health')) {
          const settledAt = Date.now();
          const { msg } = await extractApiMessage(res);
          notifyAutoToastIfNeeded(
            'error',
            msg || `Server error (HTTP ${res.status})`,
            settledAt
          );
        }
        return res;
      } catch (err: any) {
        if (err?.name !== 'AbortError' && !resolvedUrl.includes('/api/health')) {
          const settledAt = Date.now();
          notifyAutoToastIfNeeded(
            'error',
            err?.message || 'Network error.',
            settledAt
          );
        }
        throw err;
      }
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
    };
  }, []);

  return null;
}

export default ApiFetchBridge;
