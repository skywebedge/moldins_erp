'use client';

import { api } from '../../../lib/api';
import { fetchWithCache, invalidateApiCache } from '../../../lib/apiCache';

export { api, fetchWithCache, invalidateApiCache };

export const SITE_PAGE_SIZE = 20;

export function getAuthHeaders(): Record<string, string> {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
      : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function buildSiteQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== 'ALL') {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

/**
 * Invalidate all Site module cached GET responses after any mutation.
 */
export function invalidateSiteCaches() {
  invalidateApiCache('/api/sites');
  invalidateApiCache('/api/site-');
  invalidateApiCache('/api/measurements');
  invalidateApiCache('/api/contractors');
  invalidateApiCache('/api/vehicles');
}
