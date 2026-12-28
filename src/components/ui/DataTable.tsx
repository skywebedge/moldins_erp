'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { EmptyState } from './EmptyState';
import { SearchInput } from './SearchInput';
import { Button } from './Button';
import { useLanguage } from '../../context/LanguageContext';

export interface Column<T> {
  id?: string;
  headerHi?: string;
  headerEn?: string;
  header?: string;
  accessorKey?: keyof T;
  cell?: (item: T) => React.ReactNode;
  accessor?: (item: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  exportValue?: (item: T) => string | number;
  className?: string;
  sortable?: boolean;
  sticky?: 'right' | 'left';
  excludeFromPdf?: boolean;
}

export interface ServerPaginationConfig {
  page: number;
  limit?: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  onSearchChange?: (query: string) => void;
}

export interface DataTableProps<T> {
  titleHi?: string;
  titleEn?: string;
  columns: Column<T>[];
  data: T[];
  excelFileName?: string;
  exportFileName?: string;
  searchPlaceholder?: string;
  searchKeys?: string[];
  actionButton?: React.ReactNode;
  isLoading?: boolean;
  loading?: boolean;
  emptyMessage?: React.ReactNode;
  emptyAction?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyDesc?: string;
  className?: string;
  showSearch?: boolean;
  onExportExcel?: () => void | Promise<void>;
  error?: string | null;
  onRetry?: () => void;
  defaultPageSize?: number;
  serverPagination?: ServerPaginationConfig;
  renderSummaryFooter?: (ctx: {
    pageData: T[];
    cumulativeData: T[];
    filteredData: T[];
    currentPage: number;
    pageSize: number;
    totalPages: number;
    search: string;
  }) => React.ReactNode;
}

export function DataTable<T extends Record<string, any>>({
  titleHi,
  titleEn,
  columns,
  data = [],
  excelFileName = 'Moldins_ERP_Report',
  exportFileName,
  searchPlaceholder,
  searchKeys,
  actionButton,
  isLoading = false,
  loading = false,
  emptyMessage,
  emptyAction,
  emptyTitle,
  emptyDescription,
  emptyDesc,
  className = '',
  showSearch = true,
  onExportExcel,
  error = null,
  onRetry,
  defaultPageSize = 20,
  serverPagination,
  renderSummaryFooter,
}: DataTableProps<T>) {
  const { lang, t } = useLanguage();
  const actualFileName = exportFileName || excelFileName;
  const isTableLoading = isLoading || loading;

  const [search, setSearch] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [sortColumnKey, setSortColumnKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Filter data based on search across all table fields and formatted column values
  const filteredData = useMemo(() => {
    const safeData = Array.isArray(data) ? data : [];
    if (!search.trim()) return safeData;
    const q = search.trim().toLowerCase();

    const valuesForSearch = (item: T) => {
      const vals: any[] = [];

      const extractDeep = (obj: any, depth = 0) => {
        if (obj === null || obj === undefined || depth > 5) return;
        if (typeof obj === 'string' || typeof obj === 'number' || typeof obj === 'boolean') {
          vals.push(obj);
          return;
        }
        if (obj instanceof Date) {
          vals.push(obj.toISOString());
          vals.push(obj.toLocaleDateString('en-GB'));
          vals.push(obj.toLocaleDateString('en-IN'));
          return;
        }
        if (Array.isArray(obj)) {
          obj.forEach((elem) => extractDeep(elem, depth + 1));
          return;
        }
        if (typeof obj === 'object') {
          Object.values(obj).forEach((val) => extractDeep(val, depth + 1));
        }
      };

      if (searchKeys?.length) {
        searchKeys.forEach((key) => {
          if (key.includes('.')) {
            const nestedVal = key.split('.').reduce((acc, part) => acc?.[part], item as any);
            extractDeep(nestedVal);
          } else {
            extractDeep(item[key]);
          }
        });
      } else {
        extractDeep(item);
      }

      // Also include computed exportValues and accessorKey values from all columns
      // (This enables instant search by formatted date e.g. "15/11", units "kWh", currency, combined mould name/category, etc.)
      columns.forEach((col) => {
        if (col.id === 'actions' || col.id === 'action') return;
        if (col.exportValue) {
          try {
            extractDeep(col.exportValue(item));
          } catch {}
        }
        if (col.accessorKey && item[col.accessorKey] !== undefined) {
          extractDeep(item[col.accessorKey]);
        }
      });

      return vals;
    };

    return safeData.filter((item) =>
      valuesForSearch(item).some((val) =>
        val !== null && val !== undefined && String(val).toLowerCase().includes(q)
      )
    );
  }, [data, search, searchKeys, columns]);

  // Sort data
  const sortedData = useMemo(() => {
    if (!sortColumnKey) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aVal = a[sortColumnKey];
      const bVal = b[sortColumnKey];

      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      const compare = typeof aVal === 'number' && typeof bVal === 'number'
        ? aVal - bVal
        : String(aVal).localeCompare(String(bVal));

      return sortDirection === 'asc' ? compare : -compare;
    });
  }, [filteredData, sortColumnKey, sortDirection]);

  // Pagination calculation (supports both server-side and client-side modes)
  const effectivePage = serverPagination ? serverPagination.page : currentPage;
  const effectiveLimit = serverPagination?.limit || pageSize;
  const totalItems = serverPagination ? serverPagination.total : sortedData.length;
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.ceil(totalItems / effectiveLimit) || 1;
  const startIndex = (effectivePage - 1) * effectiveLimit;
  const paginatedData = serverPagination
    ? sortedData
    : sortedData.slice(startIndex, startIndex + effectiveLimit);
  const cumulativeData = serverPagination
    ? sortedData
    : sortedData.slice(0, startIndex + effectiveLimit);

  useEffect(() => {
    if (!serverPagination && currentPage > totalPages) setCurrentPage(totalPages);
  }, [serverPagination, currentPage, totalPages]);

  const handleSort = (key: string) => {
    if (sortColumnKey === key) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortColumnKey(null);
        setSortDirection('asc');
      }
    } else {
      setSortColumnKey(key);
      setSortDirection('asc');
    }
  };

  const buildExportTable = (forPdf = false) => {
    const exportCols = columns
      .filter((col) => col.id !== 'actions' && col.id !== 'action' && (!forPdf || !col.excludeFromPdf))
      .map((col) => ({
        col,
        header: lang === 'hi'
          ? (col.headerHi || (col.header ? t(col.header) : '') || col.headerEn || '')
          : (col.headerEn || (col.header ? t(col.header) : '') || col.headerHi || ''),
        key: String(col.accessorKey || col.id || col.headerEn || col.header),
      }));

    const rows = sortedData.map((item) => {
      const rowData: Record<string, any> = {};
      exportCols.forEach(({ col, key }) => {
        let cellVal: any = '';
        if (col.exportValue) {
          try {
            cellVal = col.exportValue(item);
          } catch {
            cellVal = '';
          }
        } else if (col.accessorKey && item[col.accessorKey] !== undefined) {
          cellVal = item[col.accessorKey];
        } else if (col.id && item[col.id] !== undefined) {
          cellVal = item[col.id];
        } else if (key && item[key] !== undefined) {
          cellVal = item[key];
        }

        if ((cellVal === '' || cellVal === undefined || cellVal === null) && (col.accessor || col.cell)) {
          try {
            const fn = col.accessor || col.cell;
            const rendered = fn ? fn(item) : null;
            if (typeof rendered === 'string' || typeof rendered === 'number') {
              cellVal = rendered;
            } else if (React.isValidElement(rendered)) {
              const extractText = (node: any): string => {
                if (!node) return '';
                if (typeof node === 'string' || typeof node === 'number') return String(node);
                if (Array.isArray(node)) return node.map(extractText).filter(Boolean).join(' ');
                if (React.isValidElement(node) && (node as any).props) {
                  return extractText((node as any).props.children);
                }
                return '';
              };
              const text = extractText(rendered).trim();
              if (text) cellVal = text;
            }
          } catch {}
        }

        if (cellVal !== null && cellVal !== undefined && typeof cellVal === 'object') {
          if (Array.isArray(cellVal)) {
            cellVal = cellVal
              .map((el) => {
                if (el && typeof el === 'object') {
                  return el.name || el.title || el.product?.name || JSON.stringify(el);
                }
                return String(el);
              })
              .join(', ');
          } else if (cellVal instanceof Date) {
            cellVal = cellVal.toLocaleDateString('en-GB');
          } else if (cellVal.name || cellVal.title) {
            cellVal = cellVal.name || cellVal.title;
          } else {
            cellVal = Object.values(cellVal)
              .filter((v) => typeof v === 'string' || typeof v === 'number')
              .join(' - ');
          }
        }

        rowData[key] = cellVal ?? '';
      });
      return rowData;
    });

    return { exportCols, rows };
  };

  // Dynamic import of exceljs only on demand
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      setExportError(null);
      if (onExportExcel) {
        await onExportExcel();
        return;
      }
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Moldins ERP';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet('Data');
      const { exportCols, rows } = buildExportTable(true);

      worksheet.columns = exportCols.map((c) => ({
        header: c.header,
        key: c.key,
        width: 22,
      }));

      worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '1E40AF' },
      };

      rows.forEach((rowData) => {
        worksheet.addRow(rowData);
      });

      // Format cells & borders for clean professional Excel sheet
      worksheet.eachRow((row, rowNumber) => {
        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'E2E8F0' } },
            left: { style: 'thin', color: { argb: 'E2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'E2E8F0' } },
            right: { style: 'thin', color: { argb: 'E2E8F0' } },
          };
          if (rowNumber > 1) {
            cell.alignment = { vertical: 'middle' };
          }
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${actualFileName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Excel export error:', error);
      setExportError(t('table.exportFailed'));
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = () => {
    try {
      setExportError(null);
      const { exportCols, rows } = buildExportTable(true);
      const esc = (s: any) =>
        String(s ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      const docTitle = primaryTitle || actualFileName.replace(/_/g, ' ');
      const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(docTitle)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; font-size: 11px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1e40af; padding-bottom: 8px; margin-bottom: 12px; }
    .hdr h1 { margin: 0; font-size: 16px; color: #1e3a8a; }
    .hdr .meta { font-size: 10px; color: #475569; text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #1e40af; color: #ffffff; text-align: left; padding: 6px 8px; font-size: 10px; border: 1px solid #1e40af; }
    td { padding: 5px 8px; border: 1px solid #cbd5e1; vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>Moldins ERP — ${esc(docTitle)}</h1>
    </div>
    <div class="meta">
      <div>Generated: ${new Date().toLocaleString('en-IN')}</div>
      <div>Records: ${rows.length}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>${exportCols.map((c) => `<th>${esc(c.header)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${rows.map((r) => `<tr>${exportCols.map((c) => `<td>${esc(r[c.key])}</td>`).join('')}</tr>`).join('')}
    </tbody>
  </table>
</body>
</html>`;

      const win = window.open('', '_blank', 'width=1100,height=750');
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 250);
      } else {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();
          setTimeout(() => {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
            setTimeout(() => document.body.removeChild(iframe), 1000);
          }, 250);
        }
      }
    } catch (error) {
      console.error('PDF export error:', error);
      setExportError(t('table.exportFailed'));
    }
  };

  const primaryTitle = lang === 'hi' ? (titleHi || (titleEn ? t(titleEn) : '')) : (titleEn || (titleHi ? t(titleHi) : ''));
  const effectivePlaceholder = searchPlaceholder || t('common.searchPlaceholder');

  return (
    <div
      className={`bg-surface rounded-xl border border-border overflow-hidden transition-colors shadow-xs ${className}`}
    >
      {/* Table Header Bar & Top Filters */}
      <div className="p-3 bg-surface border-b border-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {primaryTitle && (
            <h3 className="font-semibold text-sm text-text-primary leading-tight">
              {primaryTitle}
            </h3>
          )}
          <span className="text-xs text-text-muted font-normal">
            {totalItems} {t('table.totalRecords')}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap print:hidden">
          {/* Debounced 300ms Search Input */}
          {showSearch && (
            <SearchInput
              value={search}
              debounceMs={300}
              onChange={(val) => {
                setSearch(val);
                if (serverPagination?.onSearchChange) {
                  serverPagination.onSearchChange(val);
                } else {
                  setCurrentPage(1);
                }
              }}
              placeholder={effectivePlaceholder}
              className="w-full sm:w-64"
            />
          )}

          {/* Excel & PDF Export Buttons in Top Right */}
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportExcel}
            disabled={isExporting || totalItems === 0}
            leftIcon={
              isExporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5" />
              )
            }
            title={t('common.exportExcel')}
          >
            <span>{isExporting ? t('common.exporting') : t('common.exportExcel')}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportPdf}
            disabled={totalItems === 0}
            leftIcon={<FileText className="w-3.5 h-3.5" />}
            title={lang === 'hi' ? 'PDF डाउनलोड / प्रिंट करें' : 'Export / Print PDF'}
          >
            <span>PDF</span>
          </Button>

          {/* Action Button (e.g. Add Item) */}
          {actionButton}
        </div>
      </div>

      {exportError && (
        <div className="mx-3 mt-3 rounded border border-danger/30 bg-danger-bg px-3 py-2 text-xs font-medium text-danger">
          {exportError}
        </div>
      )}

      {/* MOBILE CARD LIST (<768px): Zero horizontal page scroll on 360px+ viewports */}
      <div className="md:hidden print:hidden divide-y divide-border">
        {isTableLoading && paginatedData.length === 0 ? (
          <div className="p-3 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={`m-skel-${i}`} className="p-3.5 rounded-xl border border-border bg-page/40 space-y-2">
                <div className="h-4 w-1/2 rounded animate-skeleton" />
                <div className="h-3 w-3/4 rounded animate-skeleton" />
                <div className="h-3 w-1/3 rounded animate-skeleton" />
              </div>
            ))}
          </div>
        ) : error && paginatedData.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <div className="p-3 bg-danger-subtle rounded-full text-danger border border-danger/20 inline-flex">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <p className="font-semibold text-sm text-text-primary">
              {lang === 'hi' ? 'डेटा लोड करने में समस्या' : 'Failed to Load Data'}
            </p>
            <p className="text-xs text-text-muted">{error}</p>
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry} leftIcon={<RotateCcw className="w-3.5 h-3.5" />}>
                {lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
              </Button>
            )}
          </div>
        ) : paginatedData.length > 0 ? (
          <div className="p-2.5 space-y-2.5 bg-page/30">
            {paginatedData.map((item, rowIdx) => {
              const actionCols = columns.filter((c) => c.id === 'actions' || c.id === 'action' || c.sticky === 'right');
              const dataCols = columns.filter((c) => c.id !== 'actions' && c.id !== 'action' && c.sticky !== 'right');
              return (
                <div
                  key={`m-card-${rowIdx}`}
                  className="bg-surface rounded-xl border border-border p-3.5 space-y-2.5 shadow-xs"
                >
                  <div className="grid grid-cols-1 gap-2">
                    {dataCols.map((col, colIdx) => {
                      const colTitle = lang === 'hi'
                        ? (col.headerHi || (col.header ? t(col.header) : '') || col.headerEn)
                        : (col.headerEn || (col.header ? t(col.header) : '') || col.headerHi);
                      const cellContent = col.cell
                        ? col.cell(item)
                        : col.accessor
                        ? col.accessor(item)
                        : col.accessorKey
                        ? typeof item[col.accessorKey] === 'object' && item[col.accessorKey] !== null
                          ? item[col.accessorKey].name || item[col.accessorKey].title || item[col.accessorKey].nameHindi || ''
                          : String(item[col.accessorKey] ?? '')
                        : '';
                      if (colIdx === 0) {
                        return (
                          <div key={colIdx} className="pb-1.5 border-b border-border/60 flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 text-sm font-semibold text-text-primary break-words">
                              {cellContent}
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div key={colIdx} className="flex items-start justify-between gap-3 text-xs">
                          <span className="text-text-muted font-medium shrink-0">{colTitle}:</span>
                          <div className="text-right text-text-primary font-medium min-w-0 break-words">
                            {cellContent}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {actionCols.length > 0 && (
                    <div className="pt-2 border-t border-border/70 flex items-center justify-end gap-2 flex-wrap">
                      {actionCols.map((col, idx) => (
                        <div key={idx}>{col.cell ? col.cell(item) : col.accessor ? col.accessor(item) : null}</div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : emptyMessage ? (
          <div className="p-6 text-center text-text-secondary">{emptyMessage}</div>
        ) : (
          <EmptyState
            isFiltered={Boolean(search.trim())}
            title={emptyTitle}
            description={emptyDescription || emptyDesc}
            action={emptyAction}
            className="border-none rounded-none"
          />
        )}
      </div>

      {/* DESKTOP TABLE (>=768px + Print): Sticky header, zebra rows, contained horizontal scroll */}
      <div className="hidden md:block print:block overflow-x-auto max-w-full">
        <table className="w-full text-left border-collapse table-auto">
          <thead>
            <tr className="bg-page border-b border-border text-text-secondary text-xs uppercase tracking-wide font-semibold">
              {columns.map((col, idx) => {
                const colKey = String(col.accessorKey || col.id || idx);
                const isSorted = sortColumnKey === colKey;
                const colTitle = lang === 'hi'
                  ? (col.headerHi || (col.header ? t(col.header) : '') || col.headerEn)
                  : (col.headerEn || (col.header ? t(col.header) : '') || col.headerHi);

                const isActionsCol = col.id === 'actions' || col.id === 'action' || col.sticky === 'right';

                return (
                  <th
                    key={idx}
                    onClick={() => col.accessorKey && handleSort(String(col.accessorKey))}
                    className={`h-[44px] px-3.5 whitespace-nowrap select-none sticky top-0 bg-page z-10 ${
                      isActionsCol
                        ? 'sticky right-0 z-20 shadow-[-1px_0_0_0_var(--border)] print:hidden'
                        : ''
                    } ${
                      col.accessorKey ? 'cursor-pointer hover:text-text-primary' : ''
                    } ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                  >
                    <div
                      className={`inline-flex items-center gap-1.5 ${
                        col.align === 'right'
                          ? 'justify-end'
                          : col.align === 'center'
                          ? 'justify-center'
                          : 'justify-start'
                      }`}
                    >
                      <span>{colTitle}</span>
                      {col.accessorKey && (
                        <span className="text-text-muted">
                          {isSorted ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp className="w-3 h-3 text-brand" />
                            ) : (
                              <ArrowDown className="w-3 h-3 text-brand" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-30 hover:opacity-100" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm text-text-primary">
            {isTableLoading && paginatedData.length === 0 ? (
              Array.from({ length: 5 }).map((_, rIdx) => (
                <tr key={`skel-${rIdx}`} className="h-[44px]">
                  {columns.map((_, cIdx) => (
                    <td key={`skel-c-${cIdx}`} className="px-3.5">
                      <div className="h-4 rounded animate-skeleton" />
                    </td>
                  ))}
                </tr>
              ))
            ) : paginatedData.length > 0 ? (
              paginatedData.map((item, rowIdx) => (
                <tr
                  key={rowIdx}
                  className="h-[46px] even:bg-page/40 hover:bg-brand-subtle/50 transition-colors duration-150"
                >
                  {columns.map((col, colIdx) => {
                    const isActionsCol = col.id === 'actions' || col.id === 'action' || col.sticky === 'right';
                    const cellContent = col.cell
                      ? col.cell(item)
                      : col.accessor
                      ? col.accessor(item)
                      : col.accessorKey
                      ? typeof item[col.accessorKey] === 'object' && item[col.accessorKey] !== null
                        ? item[col.accessorKey].name || item[col.accessorKey].title || item[col.accessorKey].nameHindi || ''
                        : String(item[col.accessorKey] ?? '')
                      : '';

                    return (
                      <td
                        key={colIdx}
                        className={`px-3.5 text-text-primary text-sm whitespace-nowrap ${
                          isActionsCol
                            ? 'sticky right-0 bg-surface z-10 shadow-[-1px_0_0_0_var(--border)] print:hidden'
                            : ''
                        } ${
                          col.align === 'right'
                            ? 'text-right tabular-nums'
                            : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                        } ${col.className || ''}`}
                      >
                        {cellContent}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : error && paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center">
                  <div className="flex flex-col items-center justify-center gap-3 max-w-md mx-auto">
                    <div className="p-3 bg-danger-subtle rounded-full text-danger border border-danger/20">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-sm text-text-primary">
                        {lang === 'hi' ? 'डेटा लोड करने में समस्या' : 'Failed to Load Data'}
                      </p>
                      <p className="text-xs text-text-muted leading-relaxed">
                        {error}
                      </p>
                    </div>
                    {onRetry && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={onRetry}
                        leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                        className="mt-2"
                      >
                        {lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              <tr>
                <td colSpan={columns.length} className="p-0 border-none">
                  {emptyMessage ? (
                    <div className="p-6 text-center text-text-secondary">{emptyMessage}</div>
                  ) : (
                    <EmptyState
                      isFiltered={Boolean(search.trim())}
                      title={emptyTitle}
                      description={emptyDescription || emptyDesc}
                      action={emptyAction}
                      className="border-none rounded-none"
                    />
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Optional Progressive / Page Summary Footer */}
      {renderSummaryFooter && sortedData.length > 0 && (
        <div className="px-4 py-2.5 bg-page/70 border-t border-border">
          {renderSummaryFooter({
            pageData: paginatedData,
            cumulativeData,
            filteredData: sortedData,
            currentPage: effectivePage,
            pageSize: effectiveLimit,
            totalPages,
            search,
          })}
        </div>
      )}

      {/* Pagination Footer: Rows per page & Navigation at Bottom Right */}
      <div className="p-3 bg-surface border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary print:hidden">
        <div className="text-center sm:text-left">
          <span>
            {t('table.page')} {effectivePage} {t('table.of')} {totalPages} ({totalItems} {t('table.records')})
          </span>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto flex-wrap">
          {/* Rows per page selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-text-muted">{t('table.rowsPerPage')}:</span>
            <select
              value={effectiveLimit}
              onChange={(e) => {
                const nextLimit = Number(e.target.value);
                if (serverPagination?.onLimitChange) {
                  serverPagination.onLimitChange(nextLimit);
                } else {
                  setPageSize(nextLimit);
                  setCurrentPage(1);
                }
              }}
              className="min-h-[36px] px-2 text-xs bg-surface text-text-primary border border-border rounded focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          {/* Prev / Next buttons */}
          <div className="flex items-center gap-1">
            <Button
              variant="secondary"
              size="sm"
              disabled={effectivePage <= 1}
              onClick={() => {
                const prev = Math.max(1, effectivePage - 1);
                if (serverPagination) serverPagination.onPageChange(prev);
                else setCurrentPage(prev);
              }}
              leftIcon={<ChevronLeft className="w-3.5 h-3.5" />}
            >
              <span>{t('table.prev')}</span>
            </Button>
            <span className="px-2 py-1 text-xs tabular-nums text-text-primary font-medium">
              {effectivePage} / {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={effectivePage >= totalPages}
              onClick={() => {
                const next = Math.min(totalPages, effectivePage + 1);
                if (serverPagination) serverPagination.onPageChange(next);
                else setCurrentPage(next);
              }}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              <span>{t('table.next')}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DataTable;
