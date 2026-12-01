'use client';

import React from 'react';

export function SiteFormSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="max-w-2xl mx-auto space-y-4 animate-pulse">
      <div className="bg-surface rounded-xl border border-border p-5 space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <div className="h-3.5 w-32 rounded bg-border/70" />
            <div className="h-10 w-full rounded-lg bg-border/40" />
          </div>
        ))}
        <div className="pt-2 flex justify-end gap-2">
          <div className="h-10 w-24 rounded-lg bg-border/60" />
          <div className="h-10 w-36 rounded-lg bg-border" />
        </div>
      </div>
    </div>
  );
}

export function SiteDetailSkeleton() {
  return (
    <div className="max-w-3xl mx-auto space-y-4 animate-pulse">
      <div className="bg-surface rounded-xl border border-border p-5 space-y-4">
        <div className="h-6 w-48 rounded bg-border" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 rounded-lg bg-border/40" />
          ))}
        </div>
        <div className="space-y-2 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-border/40" />
          ))}
        </div>
      </div>
    </div>
  );
}
