'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Check, RefreshCw } from 'lucide-react';
import { UserRole } from '../../config/permissions';
import { useLanguage } from '../../context/LanguageContext';

interface SiteOption {
  id: string;
  name: string;
  workOrderNo?: string | null;
  status?: string;
}

interface SiteAccessSelectorProps {
  role: UserRole;
  selectedSiteIds: string[];
  onChange: (siteIds: string[]) => void;
}

/**
 * Lets the Owner pick which construction sites a Site Manager / Site Supervisor can access.
 */
export function SiteAccessSelector({ role, selectedSiteIds, onChange }: SiteAccessSelectorProps) {
  const { lang } = useLanguage();
  const [sites, setSites] = useState<SiteOption[]>([]);
  const [loading, setLoading] = useState(false);

  const showSelector = role === 'SITE_SUPERVISOR' || role === 'SITE_MANAGER';

  useEffect(() => {
    if (!showSelector) return;
    let cancelled = false;
    const loadSites = async () => {
      setLoading(true);
      try {
        const token =
          typeof window !== 'undefined'
            ? localStorage.getItem('moldins_token') || localStorage.getItem('token')
            : null;
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const res = await fetch('/api/sites?limit=200', { headers, credentials: 'include' });
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && json?.success) {
          setSites(Array.isArray(json.data) ? json.data : []);
        }
      } catch {
        // Keep empty list gracefully if offline
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadSites();
    return () => {
      cancelled = true;
    };
  }, [showSelector]);

  if (!showSelector) return null;

  const toggleSite = (siteId: string) => {
    if (selectedSiteIds.includes(siteId)) {
      onChange(selectedSiteIds.filter((id) => id !== siteId));
    } else {
      onChange([...selectedSiteIds, siteId]);
    }
  };

  return (
    <div className="p-4 rounded-xl border border-border bg-page/50 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-brand" />
          <div>
            <div className="text-xs font-bold text-text-primary">
              {lang === 'hi'
                ? 'साइट एक्सेस चुनें (Assigned Sites)'
                : 'Assign Construction Sites (Site Access)'}
            </div>
            <p className="text-[11px] text-text-muted">
              {role === 'SITE_SUPERVISOR'
                ? lang === 'hi'
                  ? 'साइट सुपरवाइजर केवल चुनी हुई साइट्स ही देख और संपादित कर पाएंगे'
                  : 'Site Supervisor will only access the selected construction sites'
                : lang === 'hi'
                ? 'खाली छोड़ने पर सभी साइट्स का एक्सेस मिलेगा, या विशिष्ट साइट्स चुनें'
                : 'Leave empty for all sites, or restrict to specific sites'}
            </p>
          </div>
        </div>
        {selectedSiteIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-semibold text-brand hover:underline cursor-pointer shrink-0"
          >
            {lang === 'hi' ? 'सब हटाएं' : 'Clear'}
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-text-muted py-2">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand" />
          <span>{lang === 'hi' ? 'साइट्स लोड हो रही हैं...' : 'Loading sites...'}</span>
        </div>
      ) : sites.length === 0 ? (
        <div className="text-xs text-text-muted py-2">
          {lang === 'hi'
            ? 'कोई सक्रिय साइट उपलब्ध नहीं है'
            : 'No construction sites found yet'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
          {sites.map((s) => {
            const checked = selectedSiteIds.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggleSite(s.id)}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                  checked
                    ? 'bg-brand/10 border-brand text-text-primary font-semibold'
                    : 'bg-surface border-border text-text-secondary hover:border-brand/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{s.name}</div>
                  {s.workOrderNo && (
                    <div className="text-[10px] font-mono text-text-muted truncate">{s.workOrderNo}</div>
                  )}
                </div>
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    checked ? 'bg-brand border-brand text-white' : 'border-border bg-page'
                  }`}
                >
                  {checked && <Check className="w-3 h-3" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
