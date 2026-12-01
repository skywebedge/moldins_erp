'use client';

import React from 'react';

export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-3 w-40 rounded bg-border/60" />
          <div className="h-7 w-64 rounded bg-border" />
          <div className="h-3.5 w-80 max-w-full rounded bg-border/60" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-lg bg-border/60" />
          <div className="h-9 w-32 rounded-lg bg-border" />
        </div>
      </div>

      {/* KPI Cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="p-4 rounded-xl bg-surface border border-border space-y-2.5">
            <div className="h-3 w-24 rounded bg-border/70" />
            <div className="h-7 w-28 rounded bg-border" />
            <div className="h-2.5 w-32 rounded bg-border/50" />
          </div>
        ))}
      </div>

      {/* Table / Content Card skeleton */}
      <div className="rounded-xl bg-surface border border-border overflow-hidden">
        <div className="p-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="h-5 w-44 rounded bg-border/70" />
          <div className="h-9 w-56 rounded-lg bg-border/60" />
        </div>
        <div className="p-4 space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-10 rounded-lg bg-border/40" />
          ))}
        </div>
      </div>
    </div>
  );
}
