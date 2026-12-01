'use client';

import { api } from './api';

/**
 * In-Memory Stale-While-Revalidate (SWR) API Cache
 * Enables instant 0ms tab transitions without showing empty spinners
 * when switching between already-visited ERP tabs.
 * Backed by central `api` client for safe parsing, timeout, and retry.
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

const memoryCache = new Map<string, CacheEntry<any>>();

// Default master/dropdown cache TTL is 5 minutes (300,000 ms) as per ERP performance standards
const DEFAULT_MASTER_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_GENERAL_CACHE_TTL_MS = 60 * 1000;

export async function fetchWithCache<T>(
  url: string,
  options?: RequestInit & { ttlMs?: number },
  onBackgroundUpdate?: (data: T) => void
): Promise<T> {
  const cacheKey = `${options?.method || 'GET'}:${url}`;
  const cached = memoryCache.get(cacheKey);

  // Determine TTL: explicitly passed, or 5 mins for master endpoints, or 60s for general
  const isMasterData =
    url.includes('/api/parties') ||
    url.includes('/api/products') ||
    url.includes('/api/raw-materials') ||
    url.includes('/api/recipes') ||
    url.includes('/api/sites') ||
    url.includes('/api/vehicles') ||
    url.includes('/api/contractors');

  const effectiveTtl =
    options?.ttlMs ?? (isMasterData ? DEFAULT_MASTER_CACHE_TTL_MS : DEFAULT_GENERAL_CACHE_TTL_MS);

  if (cached) {
    const isStale = Date.now() - cached.timestamp > cached.ttl;

    if (isStale) {
      // Revalidate in background using safe API helper
      api
        .fetch<T>(url, options as any)
        .then((fresh) => {
          if (fresh && (fresh.success === undefined || fresh.success)) {
            memoryCache.set(cacheKey, {
              data: fresh as unknown as T,
              timestamp: Date.now(),
              ttl: effectiveTtl,
            });
            if (onBackgroundUpdate) onBackgroundUpdate(fresh as unknown as T);
          }
        })
        .catch(() => {
          // Keep using cached data silently if background refresh fails
        });
    }

    // Return cached data immediately (0ms transition!)
    return cached.data;
  }

  // First time: fetch from network using safe central API helper
  const data = await api.fetch<T>(url, options as any);

  if (data && (data.success === undefined || data.success)) {
    memoryCache.set(cacheKey, {
      data: data as unknown as T,
      timestamp: Date.now(),
      ttl: effectiveTtl,
    });
  }

  return data as unknown as T;
}

/**
 * Invalidate cache key or pattern (called after mutations like POST/PUT/DELETE)
 */
export function invalidateApiCache(pattern?: string) {
  if (!pattern) {
    memoryCache.clear();
    return;
  }
  memoryCache.forEach((_, key) => {
    if (key.includes(pattern)) {
      memoryCache.delete(key);
    }
  });
}
