'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ALL_ERP_TABS, ErpTabOption } from '../../config/tabs';
import { ChevronDown, Check, Search, X, Shield } from 'lucide-react';

interface TabAccessSelectorProps {
  selectedTabs: string[];
  onChange: (tabs: string[]) => void;
  lang: string;
  disabled?: boolean;
}

export function TabAccessSelector({
  selectedTabs,
  onChange,
  lang,
  disabled = false,
}: TabAccessSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredTabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_ERP_TABS;
    return ALL_ERP_TABS.filter(
      (t) =>
        t.labelEn.toLowerCase().includes(q) ||
        t.labelHi.toLowerCase().includes(q) ||
        t.groupEn.toLowerCase().includes(q) ||
        t.href.toLowerCase().includes(q)
    );
  }, [search]);

  const groupedTabs = useMemo(() => {
    const map = new Map<string, { title: string; items: ErpTabOption[] }>();
    for (const tab of filteredTabs) {
      const key = tab.groupEn;
      if (!map.has(key)) {
        map.set(key, {
          title: lang === 'hi' ? `${tab.groupHi} (${tab.division})` : `${tab.groupEn} (${tab.division})`,
          items: [],
        });
      }
      map.get(key)!.items.push(tab);
    }
    return Array.from(map.values());
  }, [filteredTabs, lang]);

  const toggleTab = (href: string) => {
    if (selectedTabs.includes(href)) {
      onChange(selectedTabs.filter((t) => t !== href));
    } else {
      onChange([...selectedTabs, href]);
    }
  };

  if (disabled) {
    return (
      <div className="p-3.5 rounded-lg border border-border bg-page/60 text-xs text-text-muted flex items-center gap-2">
        <Shield className="w-4 h-4 text-brand shrink-0" />
        <span>
          {lang === 'hi'
            ? 'OWNER रोल को सभी टैब्स का पूर्ण एक्सेस स्वतः प्राप्त होता है।'
            : 'OWNER role automatically has full access to all ERP tabs.'}
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-2.5 relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-brand" />
          <span>
            {lang === 'hi'
              ? 'टैब / मॉड्यूल एक्सेस चुनें (ड्रॉपडाउन से)'
              : 'Allowed ERP Tabs (Custom Access Dropdown)'}
          </span>
        </label>
        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => onChange(ALL_ERP_TABS.map((t) => t.href))}
            className="text-brand hover:underline font-medium cursor-pointer"
          >
            {lang === 'hi' ? 'सभी चुनें' : 'Select All'}
          </button>
          <span className="text-text-muted">·</span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-text-muted hover:text-text-primary hover:underline font-medium cursor-pointer"
          >
            {lang === 'hi' ? 'रीसेट (रोल अनुसार)' : 'Reset (Role Default)'}
          </button>
        </div>
      </div>

      {/* Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[40px] px-3 py-2 bg-surface border border-border rounded-lg text-left text-sm flex items-center justify-between gap-2 hover:border-brand focus:outline-none focus:border-brand transition-colors cursor-pointer"
      >
        <span className={selectedTabs.length > 0 ? 'text-text-primary font-medium' : 'text-text-muted'}>
          {selectedTabs.length > 0
            ? lang === 'hi'
              ? `${selectedTabs.length} टैब चुने गए — लॉगिन पर केवल यही टैब दिखेंगे`
              : `${selectedTabs.length} tab(s) selected — staff will only see these tabs`
            : lang === 'hi'
            ? 'डिफ़ॉल्ट (रोल अनुसार सभी टैब) — कस्टम टैब चुनने के लिए क्लिक करें...'
            : 'Default (Based on Role) — Click to pick specific tabs...'}
        </span>
        <ChevronDown className={`w-4 h-4 text-text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Panel */}
      {open && (
        <div className="z-30 w-full bg-surface border border-border rounded-xl shadow-lg overflow-hidden">
          <div className="p-2.5 border-b border-border bg-page/50 flex items-center gap-2">
            <Search className="w-4 h-4 text-text-muted shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'hi' ? 'टैब खोजें (जैसे Production, Challan)...' : 'Search tabs (e.g. Production, Challan)...'}
              className="w-full bg-transparent text-xs text-text-primary focus:outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="text-text-muted hover:text-text-primary">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto p-2 space-y-3">
            {groupedTabs.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted bg-page/60 rounded">
                  {group.title}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                  {group.items.map((tab) => {
                    const checked = selectedTabs.includes(tab.href);
                    return (
                      <button
                        key={tab.href}
                        type="button"
                        onClick={() => toggleTab(tab.href)}
                        className={`px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer border ${
                          checked
                            ? 'bg-brand/10 border-brand/40 text-brand font-semibold'
                            : 'bg-surface border-transparent hover:bg-page text-text-primary'
                        }`}
                      >
                        <span className="truncate">
                          {lang === 'hi' ? tab.labelHi : tab.labelEn}
                        </span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-brand border-brand text-white'
                              : 'border-border bg-surface'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Pills */}
      {selectedTabs.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {selectedTabs.map((href) => {
            const tab = ALL_ERP_TABS.find((t) => t.href === href);
            return (
              <span
                key={href}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-brand/10 text-brand border border-brand/20"
              >
                <span>{tab ? (lang === 'hi' ? tab.labelHi : tab.labelEn) : href}</span>
                <button
                  type="button"
                  onClick={() => toggleTab(href)}
                  className="hover:text-danger cursor-pointer"
                  title="Remove"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
