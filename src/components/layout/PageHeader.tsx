'use client';

import React, { useState } from 'react';
import { Info, X, HelpCircle } from 'lucide-react';
import { Breadcrumbs } from './Breadcrumbs';
import { useLanguage } from '../../context/LanguageContext';
import { Button } from '../ui/Button';

export interface PageHeaderProps {
  title?: string;
  titleHi?: string;
  titleEn?: string;
  subtitle?: string;
  subtitleHi?: string;
  subtitleEn?: string;
  description?: string;
  badge?: React.ReactNode;
  actionButton?: React.ReactNode;
  actions?: React.ReactNode;
  rules?: React.ReactNode | string[];
  rulesContent?: React.ReactNode | string[];
  rulesTitle?: string;
  breadcrumbItems?: { label: string; href?: string }[];
  breadcrumbs?: { label: string; href?: string }[];
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  titleHi,
  titleEn,
  subtitle,
  subtitleHi,
  subtitleEn,
  description,
  badge,
  actionButton,
  actions,
  rules,
  rulesContent,
  rulesTitle,
  breadcrumbItems,
  breadcrumbs,
}) => {
  const { lang, t } = useLanguage();
  const [rulesOpen, setRulesOpen] = useState(false);
  const activeRules = rules || rulesContent;

  const resolvedTitle =
    lang === 'hi'
      ? titleHi || (title ? t(title) : '') || titleEn
      : titleEn || (title ? t(title) : '') || titleHi;

  const resolvedSubtitle =
    lang === 'hi'
      ? subtitleHi || (description ? t(description) : '') || (subtitle ? t(subtitle) : '') || subtitleEn
      : subtitleEn || (description ? t(description) : '') || (subtitle ? t(subtitle) : '') || subtitleHi;

  const resolvedActions = actionButton || actions;
  const resolvedBreadcrumbs = breadcrumbItems || breadcrumbs;

  return (
    <div className="mb-4 sm:mb-6 space-y-2">
      {/* 1. Breadcrumbs (small, muted) */}
      <div className="print:hidden">
        <Breadcrumbs items={resolvedBreadcrumbs} />
      </div>

      {/* 2. Title Row: Title + ℹ Rules + Description (Left) | Action Button (Right) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-0.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight leading-tight">
              {resolvedTitle}
            </h1>

            {badge}

            {/* Small "ℹ Rules" text link next to title */}
            {activeRules && (
              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand-hover hover:underline cursor-pointer ml-1 select-none print:hidden py-0.5"
                title={t('common.rules')}
              >
                <Info className="w-3.5 h-3.5" />
                <span>ℹ {t('common.rules')}</span>
              </button>
            )}
          </div>

          {resolvedSubtitle && (
            <p className="text-xs sm:text-sm text-text-secondary mt-1 font-normal line-clamp-2 sm:line-clamp-1">
              {resolvedSubtitle}
            </p>
          )}
        </div>

        {resolvedActions && (
          <div className="flex items-center gap-2 flex-wrap shrink-0 w-full sm:w-auto justify-start sm:justify-end print:hidden">
            {resolvedActions}
          </div>
        )}
      </div>

      {/* Rules Popover / Modal */}
      {rulesOpen && activeRules && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 print:hidden">
          <div className="relative w-full max-w-lg bg-surface border-t sm:border border-border rounded-t-2xl sm:rounded-xl shadow-modal p-5 sm:p-6 max-h-[85vh] flex flex-col animate-drawer-up sm:animate-none">
            <div className="sm:hidden w-10 h-1 rounded-full bg-border mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4 shrink-0">
              <div className="flex items-center gap-2 text-brand">
                <HelpCircle className="w-5 h-5 stroke-[1.75]" />
                <h3 className="text-base font-semibold text-text-primary">
                  {rulesTitle || `${resolvedTitle} — ${t('common.rules')}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRulesOpen(false)}
                className="p-1 text-text-muted hover:text-text-primary rounded cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[1.75]" />
              </button>
            </div>

            <div className="text-sm text-text-secondary space-y-2.5 leading-relaxed overflow-y-auto pr-1 flex-1">
              {Array.isArray(activeRules) ? (
                <ul className="list-disc list-inside space-y-2">
                  {activeRules.map((rule, idx) => (
                    <li key={idx} className="text-sm">
                      {rule}
                    </li>
                  ))}
                </ul>
              ) : (
                activeRules
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-border flex justify-end shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRulesOpen(false)}
                className="w-full sm:w-auto"
              >
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PageHeader;
